// 大客户管理模块自己的业务：负责人、在等谁、标成大客户，以及“按人看”（哪几家卡在谁手上）。
// 客户、往来、答应的事、商机、应收款这些表和写入规则在核心里（联系人也用），这里只管模块多出来的两列和汇总。
import { all, get, logChange, nowIso, run, tx } from '../../db.ts'
import { BadRequest, daysBetween, today, type Actor } from '../../services/common.ts'
import { findClient } from '../../services/clients.ts'
import { identity } from '../../services/identity.ts'

const PARKED = ['暂停', '流失']
export const THEM = '对方'

type KeyRow = {
  id: string; name: string; label: string | null; stage: string; contact_name: string | null
  owner: string | null; waiting_on: string | null; next_follow: string | null; next_step: string | null; last_contact: string | null
}
export type StuckTodo = { id: string; title: string; due: string | null; owner: string | null; left: number | null }
export type StuckClient = {
  id: string; name: string; label: string | null; stage: string; contact_name: string | null
  /** 负责人（没写就是老板） */
  owner: string
  /** 在等谁：空 = 该负责人动 */
  waiting_on: string | null
  next_follow: string | null; next_step: string | null
  /** 约好的日子过了几天（没过是 0 或负数；没约是 null） */
  overdue: number | null
  /** 最近一条往来 */
  last: { date: string; summary: string } | null
  /** 没兑现、有日期的承诺里最近到期的一件 */
  promise: { text: string; due: string; left: number } | null
  /** 这家没做完的待办 */
  todos: StuckTodo[]
}
export type StuckGroup = { who: string; kind: '我' | '团队' | '对方'; clients: StuckClient[] }

function edit(clientId: string, entity: string, oldValue: string | null, newValue: string | null, reason: string, actor: Actor) {
  run(`INSERT INTO crm_edits (client_id, entity, entity_id, old_value, new_value, reason, actor, at)
       VALUES (:cid, :entity, :cid, :old, :new, :reason, :actor, :at)`, { cid: clientId, entity, old: oldValue, new: newValue, reason, actor, at: nowIso() })
}
const reasonOf = (input: { reason?: unknown }) => {
  const r = String(input.reason ?? '').trim()
  if (r.length < 2) throw new BadRequest('写一句原因（至少两个字），会留在这家的改动记录里')
  return r.slice(0, 200)
}
const nameOf = (v: unknown, what: string) => {
  const s = String(v ?? '').trim()
  if (s.length > 20) throw new BadRequest(`${what}写名字就行，最多 20 个字`)
  return s
}
const rowOf = (id: string) => get<{ owner: string | null; waiting_on: string | null; key_account: number }>('SELECT owner, waiting_on, key_account FROM clients WHERE id = :id', { id })!

/** 这家的负责人、在等谁、是不是大客户 */
export function whoOf(idOrName: string) {
  const c = findClient(idOrName)
  const r = rowOf(c.id)
  return { id: c.id, name: c.name, owner: r.owner, waiting_on: r.waiting_on, key_account: r.key_account === 1, boss: identity().owner }
}

/** 改负责人：空或老板的称呼 = 老板自己 */
export function setOwner(idOrName: string, input: { owner?: unknown; reason?: unknown }, actor: Actor) {
  const c = findClient(idOrName)
  const reason = reasonOf(input)
  const boss = identity().owner
  const raw = nameOf(input.owner, '负责人')
  const next = !raw || raw === boss || raw === '我' ? null : raw
  const old = rowOf(c.id).owner
  if ((old ?? null) === next) throw new BadRequest(`${c.name}的负责人已经是${next ?? boss}了`)
  return tx(() => {
    run('UPDATE clients SET owner = :v, updated_at = :at WHERE id = :id', { v: next, at: nowIso(), id: c.id })
    edit(c.id, '负责人', old ?? boss, next ?? boss, reason, actor)
    logChange(actor, 'client', c.id, '修改', `${c.name}：负责人 ${old ?? boss} → ${next ?? boss}（${reason}）`)
    return { id: c.id, name: c.name, owner: next ?? boss }
  })
}

/** 标“在等谁”：对方 / 团队里某人 / 空（none、不等了 = 该负责人动） */
export function setWaiting(idOrName: string, input: { waiting_on?: unknown; reason?: unknown }, actor: Actor) {
  const c = findClient(idOrName)
  const reason = reasonOf(input)
  const raw = nameOf(input.waiting_on, '在等谁')
  const next = !raw || ['none', '不等了', '无'].includes(raw) ? null : ['客户', '他们', THEM].includes(raw) ? THEM : raw
  const old = rowOf(c.id).waiting_on
  if ((old ?? null) === next) throw new BadRequest(`${c.name}${next ? `已经标着在等${next}了` : '本来就没在等谁'}`)
  return tx(() => {
    run('UPDATE clients SET waiting_on = :v, updated_at = :at WHERE id = :id', { v: next, at: nowIso(), id: c.id })
    edit(c.id, '在等谁', old ?? '没在等', next ?? '没在等', reason, actor)
    logChange(actor, 'client', c.id, '修改', `${c.name}：在等 ${old ?? '（没在等）'} → ${next ?? '（没在等，该我们动）'}（${reason}）`)
    return { id: c.id, name: c.name, waiting_on: next }
  })
}

/** 把一位联系人标成大客户，或者取消（只是一个标记，资料和往来都不动） */
export function setKey(idOrName: string, input: { on?: unknown; reason?: unknown }, actor: Actor) {
  const c = findClient(idOrName)
  const reason = reasonOf(input)
  const said = String(input.on)
  const on = input.on === true || input.on === 1 || ['on', '1', 'true', '是'].includes(said)
  if (!on && !(input.on === false || input.on === 0 || ['off', '0', 'false', '否'].includes(said))) throw new BadRequest(`写 on（标成大客户）或 off（取消），不认“${said}”`)
  const old = rowOf(c.id).key_account === 1
  if (old === on) throw new BadRequest(`${c.name}${on ? '已经是大客户了' : '本来就不是大客户'}`)
  return tx(() => {
    run('UPDATE clients SET key_account = :v, updated_at = :at WHERE id = :id', { v: on ? 1 : 0, at: nowIso(), id: c.id })
    edit(c.id, '大客户', old ? '是' : '否', on ? '是' : '否', reason, actor)
    logChange(actor, 'client', c.id, '修改', `${c.name}：${on ? '标成大客户' : '不再算大客户'}（${reason}）`)
    return { id: c.id, name: c.name, key_account: on }
  })
}

/** 按人看：在跟的大客户，每家现在该谁动。在等对方的归“等对方”；在等团队里某人的归那个人；没在等的归负责人 */
export function stuck(t = today()): { day: string; boss: string; groups: StuckGroup[]; total: number } {
  const boss = identity().owner
  const rows = all<KeyRow>(`SELECT id, name, label, stage, contact_name, owner, waiting_on, next_follow, next_step, last_contact FROM clients
    WHERE kind = '客户' AND key_account = 1 AND stage NOT IN (${PARKED.map((s) => `'${s}'`).join(',')}) ORDER BY COALESCE(next_follow, '9999'), name`)
  const last = new Map<string, { date: string; summary: string }>()
  for (const i of all<{ client_id: string; date: string; summary: string }>('SELECT client_id, date, summary FROM interactions ORDER BY date DESC, created_at DESC')) if (!last.has(i.client_id)) last.set(i.client_id, { date: i.date, summary: i.summary })
  const promise = new Map<string, { text: string; due: string; left: number }>()
  for (const p of all<{ client_id: string; text: string; due: string }>("SELECT client_id, text, due FROM client_promises WHERE status = '待兑现' AND due IS NOT NULL AND due != '' ORDER BY due")) if (!promise.has(p.client_id)) promise.set(p.client_id, { text: p.text, due: p.due, left: daysBetween(t, p.due) })
  const todos = new Map<string, StuckTodo[]>()
  for (const x of all<{ id: string; client_id: string; title: string; due: string | null; owner: string | null }>("SELECT id, client_id, title, due, owner FROM todos WHERE client_id IS NOT NULL AND status NOT IN ('完成', '取消') ORDER BY COALESCE(due, '9999')")) {
    todos.set(x.client_id, [...(todos.get(x.client_id) ?? []), { id: x.id, title: x.title, due: x.due, owner: x.owner, left: x.due ? daysBetween(t, x.due) : null }])
  }
  const groups = new Map<string, StuckGroup>()
  const put = (who: string, kind: StuckGroup['kind'], c: StuckClient) => groups.set(who, { who, kind, clients: [...(groups.get(who)?.clients ?? []), c] })
  for (const r of rows) {
    const owner = r.owner || boss
    const c: StuckClient = {
      id: r.id, name: r.name, label: r.label, stage: r.stage, contact_name: r.contact_name, owner, waiting_on: r.waiting_on,
      next_follow: r.next_follow, next_step: r.next_step, overdue: r.next_follow ? daysBetween(r.next_follow, t) : null,
      last: last.get(r.id) ?? null, promise: promise.get(r.id) ?? null, todos: todos.get(r.id) ?? [],
    }
    if (r.waiting_on === THEM) put('等对方', '对方', c)
    else { const who = r.waiting_on || owner; put(who, who === boss ? '我' : '团队', c) }
  }
  const order = { 我: 0, 团队: 1, 对方: 2 } as const
  return { day: t, boss, total: rows.length, groups: [...groups.values()].sort((a, b) => order[a.kind] - order[b.kind] || b.clients.length - a.clients.length) }
}

/** 一段给人看的文字（命令行、今日概况共用） */
export function stuckLines(s = stuck()): string[] {
  const line = (c: StuckClient) => {
    const bits = [c.next_step ? `下一步：${c.next_step}` : null, c.next_follow ? `${c.next_follow}${(c.overdue ?? 0) > 0 ? `（过了 ${c.overdue} 天）` : ''}` : '没约日子',
      c.promise ? `答应的“${c.promise.text.slice(0, 20)}”${c.promise.left < 0 ? `过了 ${-c.promise.left} 天` : c.promise.left === 0 ? '今天到期' : `${c.promise.left} 天后到期`}` : null,
      c.last ? `上次 ${c.last.date}：${c.last.summary.slice(0, 40)}` : null].filter(Boolean)
    return `${c.name}（${c.stage}）${bits.join('；')}`
  }
  return s.groups.flatMap((g) => [`${g.kind === '对方' ? '在等对方回的' : `该${g.who}动的`}（${g.clients.length} 家）`, ...g.clients.map((c) => `  - ${line(c)}`)])
}
