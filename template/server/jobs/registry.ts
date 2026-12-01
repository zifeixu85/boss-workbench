// 外部执行方报告规则及运行结果。只存登记信息，不执行、不读取微信、不写调度器。
import { z } from 'zod'
import { all, get, run, tx, nowIso, logChange, localDate } from '../db.ts'
import { now } from '../clock.ts'
import { BadRequest, NotFound, type Actor } from '../services/common.ts'
import { moduleHooks } from '../module-hooks.ts'
import { jobList } from './service.ts'
import type { Automation, AutomationRun, AutomationScope } from '../../shared/automations.ts'
const datetime = z.string().datetime({ offset: true }).transform((v) => new Date(v).toISOString())
const sid = z.string().regex(/^(codex|claude):[^\s]+$/).max(180)
const id = z.string().regex(/^[a-z][a-z0-9._-]{1,79}$/)
const scope = z.object({ people: z.array(z.string().max(120)).max(100).default([]), groups: z.array(z.string().max(120)).max(100).default([]), folders: z.array(z.string().max(500)).max(100).default([]), note: z.string().max(1000).default('') }).strict()
const registration = z.object({ id, name: z.string().min(1).max(120), runner: z.string().min(1).max(120), schedule: z.string().min(1).max(300), source: z.string().min(1).max(300), source_id: z.string().nullable().default(null), scope: scope.default({ people: [], groups: [], folders: [], note: '' }), stale_hours: z.number().positive().max(87600).default(48), next_run_at: datetime.nullable().default(null), enabled: z.boolean().default(true) }).strict()
const result = z.object({ run_key: z.string().min(1).max(180), status: z.enum(['成功', '失败', '部分成功']), started_at: datetime, finished_at: datetime, rows_count: z.number().int().nonnegative().nullable().default(null), note: z.string().max(1000).default(''), session_ids: z.array(sid).max(100).default([]), next_run_at: datetime.nullable().default(null) }).strict().refine((v) => Date.parse(v.finished_at) >= Date.parse(v.started_at), '结束时间不能早于开始时间')
type Registered = Omit<z.infer<typeof registration>, 'scope' | 'enabled'> & { scope: string; enabled: number; created_at: string; updated_at: string }
type RunRow = { id: number; external_key: string | null; status: string; started_at: string; finished_at: string | null; rows_count: number | null; note: string | null; session_ids: string | null; next_run_at: string | null }
const parse = <T>(schema: z.ZodType<T>, value: unknown): T => { const v = schema.safeParse(value); if (!v.success) throw new BadRequest(v.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('；')); return v.data }
const jobId = (id: string) => `external:${id}`
export function registerAutomation(value: unknown, actor: Actor = 'Codex') {
  const v = parse(registration, value)
  if (v.source_id && !get('SELECT id FROM data_sources WHERE id = :id', { id: v.source_id })) throw new BadRequest('source_id 没有对应的数据源；先登记来源或不填')
  const at = nowIso()
  tx(() => {
    run(`INSERT INTO automation_registry (id,name,runner,schedule,source_id,source,scope,stale_hours,next_run_at,enabled,created_at,updated_at)
      VALUES (:id,:name,:runner,:schedule,:source_id,:source,:scope,:stale_hours,:next_run_at,:enabled,:at,:at)
      ON CONFLICT(id) DO UPDATE SET name=:name,runner=:runner,schedule=:schedule,source_id=:source_id,source=:source,scope=:scope,stale_hours=:stale_hours,next_run_at=:next_run_at,enabled=:enabled,updated_at=:at`, { ...v, scope: JSON.stringify(v.scope), enabled: v.enabled ? 1 : 0, at })
    logChange(actor, 'automation', v.id, '登记', `自动任务：登记 ${v.name}（只改登记，不影响 ${v.runner} 的执行规则）`)
  })
  return { ...v, execution_changed: false, note: `只更新工作台登记。实际规则到 ${v.runner} 里改。` }
}
export function recordAutomation(id: string, value: unknown, actor: Actor = 'Codex') {
  const task = get<Registered>('SELECT * FROM automation_registry WHERE id=:id', { id })
  if (!task) throw new NotFound('还没登记这个自动任务')
  const v = parse(result, value)
  const job = jobId(id)
  const old = get<RunRow>('SELECT * FROM job_runs WHERE job_id=:job AND external_key=:key', { job, key: v.run_key })
  if (old) return { id, run_key: v.run_key, duplicate: true }
  tx(() => {
    run(`INSERT INTO job_runs (job_id,day,trigger,status,started_at,finished_at,note,external_key,rows_count,session_ids,next_run_at)
      VALUES (:job,:day,'执行方回报',:status,:started_at,:finished_at,:note,:run_key,:rows_count,:session_ids,:next_run_at)`, { ...v, job, day: localDate(new Date(v.started_at)), session_ids: JSON.stringify([...new Set(v.session_ids)]) })
    logChange(actor, 'automation', id, '运行回报', `自动任务：${task.name} ${v.status}；${v.rows_count === null ? '条数未提供' : `${v.rows_count} 条`}`)
  })
  return { id, run_key: v.run_key, duplicate: false }
}
const emptyScope = (): AutomationScope => ({ people: [], groups: [], folders: [], note: '' })
const convert = (r: RunRow): AutomationRun => ({ key: r.external_key || String(r.id), status: r.status, started_at: r.started_at, finished_at: r.finished_at, rows_count: r.rows_count, note: r.note, session_ids: JSON.parse(r.session_ids || '[]') as string[] })
function health(runs: AutomationRun[], enabled: boolean, hours: number, at: Date, next: string | null) {
  let failures = 0
  for (const r of runs) { if (r.status === '失败' || r.status === '部分成功' || r.status === '超时') failures++; else break }
  const last = runs[0] ?? null
  const stale = !!last && at.getTime() - Date.parse(last.finished_at || last.started_at) > hours * 3600000
  const overdue = !!next && Date.parse(next) < at.getTime()
  const state = !enabled ? '登记为停用' : !last ? '还没跑过' : failures > 1 ? `连续失败 ${failures} 次` : failures ? '最近失败' : stale ? '很久没跑' : overdue ? '已过登记时间' : last.status === '成功' ? '最近成功' : last.status
  return { last, failures, status: state, alert: enabled && (failures > 0 || stale || overdue) }
}
const usage = (runs: AutomationRun[]) => {
  const ids = [...new Set(runs.flatMap((r) => r.session_ids))]
  if (!ids.length) return null
  for (const h of moduleHooks()) { const u = h.hooks.sessionTokenUsage?.(ids); if (u) return { ...u, note: '关联对话累计，包含同一对话里的其他工作；同一对话多次回报只计一次。' + u.note } }
  return null
}
export async function automationList(at: Date = now()): Promise<Automation[]> {
  const rows = all<Registered>('SELECT * FROM automation_registry ORDER BY name')
  const external: Automation[] = rows.map((r) => {
    const history = all<RunRow>('SELECT * FROM job_runs WHERE job_id=:id ORDER BY started_at DESC, id DESC', { id: jobId(r.id) })
    const runs = history.map(convert)
    const next = history[0] && Date.parse(history[0].finished_at || history[0].started_at) >= Date.parse(r.updated_at) ? history[0].next_run_at : r.next_run_at
    return { id: r.id, name: r.name, runner: r.runner, schedule: r.schedule, source: r.source, source_id: r.source_id, scope: JSON.parse(r.scope) as AutomationScope, enabled: !!r.enabled, kind: 'external', next_run_at: next,
      next_note: next ? '执行方登记的计划，不保证已启动' : '执行方尚未提供', edit_note: `这里只改登记，不影响执行；到 ${r.runner} 里改实际规则。`, ...health(runs, !!r.enabled, r.stale_hours, at, next), token_usage: usage(runs), runs: runs.slice(0, 20) }
  })
  const builtin: Automation[] = (await jobList(at)).map((j) => {
    const runs = all<RunRow>('SELECT * FROM job_runs WHERE job_id=:id ORDER BY started_at DESC, id DESC', { id: j.id }).map(convert)
    const next = new Date(at); const [h, m] = j.at.split(':').map(Number); next.setHours(h, m, 0, 0); if (next <= at) next.setDate(next.getDate() + 1)
    const enabled = !j.off && j.module_on
    return { id: j.id, name: j.name, runner: '工作台内置调度', schedule: `每天 ${j.at}（本机时区）`, source: j.module || '工作台', source_id: null, scope: { ...emptyScope(), note: '范围由模块规则定义；本页没有执行权限' }, enabled, kind: 'builtin', next_run_at: enabled ? next.toISOString() : null, next_note: '下一个每日计划；补跑/重试另按原调度规则，需工作台开启', edit_note: '本页只展示。job-set 会修改工作台内置任务的实际执行规则。', ...health(runs, enabled, 48, at, null), runs: runs.slice(0, 20), token_usage: usage(runs) }
  })
  const sources = all<{ id: string; name: string; method: string; schedule: string; owner: string | null; status: string; next_run_at: string | null; inbox_dir: string | null; note: string | null }>('SELECT * FROM data_sources').filter((s) => !rows.some((r) => r.source_id === s.id))
  const imported: Automation[] = sources.map((s) => {
    const runs = all<{ id: string; status: string; started_at: string; finished_at: string | null; rows_ok: number | null; message: string | null }>('SELECT * FROM import_runs WHERE source_id=:id ORDER BY started_at DESC', { id: s.id }).map((r) => ({ key: r.id, status: r.status, started_at: r.started_at, finished_at: r.finished_at, rows_count: r.rows_ok, note: r.message, session_ids: [] }))
    const enabled = s.status !== '停用'
    return { id: `source:${s.id}`, name: s.name, runner: s.owner || '来源登记未写执行方', schedule: s.schedule, source: s.method, source_id: s.id, scope: { ...emptyScope(), folders: s.inbox_dir ? [s.inbox_dir] : [], note: s.note || '' }, enabled, kind: 'source', next_run_at: s.next_run_at, next_note: '来源登记的计划；不表示定时器正在运行', edit_note: '复用数据源、导入规则和导入历史；改登记不改变外部执行方。', ...health(runs, enabled, 48, at, s.next_run_at), runs: runs.slice(0, 20), token_usage: null }
  })
  return [...external, ...builtin, ...imported].sort((a, b) => Number(b.alert) - Number(a.alert) || b.failures - a.failures || a.name.localeCompare(b.name, 'zh'))
}
