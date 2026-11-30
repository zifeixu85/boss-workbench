import { join } from 'node:path'
import { canReadKbPath } from './kb.ts'
import { all, ROOT } from '../db.ts'
import { moduleHooks } from '../module-hooks.ts'
import { isOn } from './modules.ts'
import { BadRequest, NotFound } from './common.ts'
import { getProject } from './projects.ts'
import { clientDetail } from './clients.ts'
import { objectMapping, readObjectParts } from './kb-objects.ts'
import { objectFiles } from '../../scripts/kb-check.mjs'
import { splitFrontmatter } from '../../shared/frontmatter.ts'
import type { DetailCore, DetailItem, KnowledgeObject, ObjectRef, ObjectTimeline, UnifiedObject } from '../../shared/object-detail.ts'

const str = (v: unknown) => v == null ? '' : String(v)
const key = (s: string) => s.replace(/^\.\//, '').replace(/\.md$/i, '').replace(/\/README$/i, '').replace(/\/$/, '').normalize('NFC')
const typeOf = (kind: string) => kind === 'project' ? '项目' : '客户'

/** 不装个人助理也读得到已登记的知识库正文；所有读取走现有权限检查。 */
export function knowledgeObjects(): KnowledgeObject[] {
  const out: KnowledgeObject[] = []
  for (const cls of objectMapping().classes) {
    if (!canReadKbPath(join(ROOT, cls.folder))) continue
    for (const path of objectFiles(ROOT, cls.folder, cls.patterns, cls.type)) {
      try { out.push(readKnowledge(path, cls.type)) } catch { /* 不越过读取权限；单个坏文件不影响其他对象 */ }
    }
  }
  return out
}

function coreRow(kind: 'project' | 'client', id: string) {
  const table = kind === 'project' ? 'projects' : 'clients'
  const rows = all<Record<string, unknown>>(`SELECT * FROM ${table} WHERE id = :id OR name = :id`, { id })
  const exact = rows.find((r) => r.id === id)
  if (exact) return exact
  if (rows.length > 1) throw new BadRequest('有几个同名对象，请用编号打开')
  if (!rows[0]) throw new NotFound('找不到这个对象')
  return rows[0]
}
const item = (r: Record<string, unknown>, date: string): DetailItem => ({ id: str(r.id), title: str(r.title ?? r.text), status: str(r.status), date: str(r[date]), note: str(r.note) })

export function unifiedObject(ref: ObjectRef): UnifiedObject {
  if (ref.kind && !['project', 'client'].includes(ref.kind)) throw new BadRequest('不认识这类对象')
  if (!ref.path && (!ref.kind || !ref.id)) throw new BadRequest('请写对象编号或知识库路径')
  let row = ref.kind && ref.id ? coreRow(ref.kind, ref.id) : null
  let kind = ref.kind
  const warnings: string[] = []
  let objects: KnowledgeObject[] = []
  try { objects = knowledgeObjects() } catch { warnings.push('知识库档案暂时读不到，先显示工作台里的记录。') }
  let knowledge: KnowledgeObject | null = null
  if (ref.path) knowledge = objects.find((o) => key(o.path) === key(ref.path!)) ?? null
  if (row) {
    const path = str(row.kb_path)
    const hits = path ? objects.filter((o) => key(o.path) === key(path)) : objects.filter((o) => o.type === typeOf(kind!) && o.name === row!.name)
    if (hits.length === 1) knowledge = hits[0]
    else if (hits.length > 1) warnings.push('知识库有几份同名档案，暂不合并；请在工作台记录里指定知识库文件。')
    if (path && !knowledge) {
      try { knowledge = readKnowledge(path, typeOf(kind!)) } catch { warnings.push('关联的知识库文件暂时读不到。') }
    }
  } else if (knowledge) {
    const candidates = (['project', 'client'] as const).flatMap((k) => all<Record<string, unknown>>(`SELECT * FROM ${k === 'project' ? 'projects' : 'clients'}`).map((r) => ({ k, r })))
    const pathHits = candidates.filter(({ r }) => r.kb_path && key(str(r.kb_path)) === key(knowledge!.path))
    const hits = pathHits.length ? pathHits : candidates.filter(({ k, r }) => !r.kb_path && typeOf(k) === knowledge!.type && r.name === knowledge!.name)
    if (hits.length === 1) { row = hits[0].r; kind = hits[0].k }
    else if (hits.length > 1) warnings.push('工作台有几条记录指向这份档案，暂不合并；请先核对重复记录。')
  }
  if (!row && !knowledge) throw new NotFound('知识库里没有这个对象（可能改名、挪走或没有读取权限）')
  if (knowledge) for (const m of moduleHooks().filter((m) => isOn(m.module))) {
    try { knowledge = m.hooks.objectKnowledge?.(knowledge.path) ?? knowledge } catch { warnings.push(`${m.name}的对话和文件暂时读不到，知识库正文仍可看。`) }
  }
  const core: DetailCore | null = row && kind ? {
    kind, id: str(row.id), name: str(row.name), status: str(row.stage), updated: str(row.updated_at), next: str(row.next_step),
    owner: str(row.owner ?? row.contact_name), due: str(row.due), goal: str(row.goal ?? row.note), waiting: str(row.waiting_on), risk: str(row.risk),
    lastContact: str(row.last_contact), nextFollow: str(row.next_follow), budget: row.budget == null ? null : Number(row.budget), contract: row.contract == null ? null : Number(row.contract), clientId: kind === 'client' ? str(row.id) : row.client_id ? str(row.client_id) : null,
  } : null
  const data = core ? (core.kind === 'project' ? getProject(core.id) : clientDetail(core.id)) : null
  const cid = core?.clientId
  // 答应的事目前属于客户，没有项目字段：项目页明确标为“关联客户”，不伪称只属于此项目。
  const promises = cid ? all<Record<string, unknown>>('SELECT * FROM client_promises WHERE client_id = :cid ORDER BY due', { cid }) : []
  const interactions = core?.kind === 'client' ? all<Record<string, unknown>>('SELECT * FROM interactions WHERE client_id = :cid', { cid: core.id }) : []
  const timeline: ObjectTimeline[] = [...(knowledge?.timeline ?? []), ...interactions.map((r) => ({ id: `db:${r.id}`, at: str(r.date), text: str(r.summary), source: `工作台 · ${str(r.channel)}`, basePath: str(r.source_file) || knowledge?.path }))].sort((a, b) => b.at.localeCompare(a.at))
  return {
    name: knowledge?.name ?? core!.name, type: knowledge?.type ?? typeOf(core!.kind), core, knowledge, warnings,
    todos: (data?.todos ?? []).map((r) => item(r, 'due')), events: (data?.events ?? []).map((r) => item(r, 'start')),
    milestones: data && 'milestones' in data ? data.milestones.map((r) => item(r, 'date')) : [], promises: promises.map((r) => item(r, 'due')),
    receivables: (data?.receivables ?? []) as UnifiedObject['receivables'], timeline,
  }
}

function readKnowledge(path: string, type: string): KnowledgeObject {
  const read = readObjectParts(path)
  const { meta } = splitFrontmatter(read.text)
  const fields = Object.fromEntries(meta.map((m) => [m.key, (m.list.length ? m.list.join('、') : m.value).replace(/^["']|["']$/g, '')]))
  const next = (read.parts.下一步 ?? '').split('\n').map((s) => s.trim().replace(/^[-*]\s+/, '')).filter(Boolean).map((s) => ({ text: s.replace(/^\[[ xX]\]\s*/, ''), done: /^\[[xX]\]/.test(s) }))
  const timeline = (read.parts.往来记录 ?? '').split('\n').filter((s) => s.trim()).map((s, i) => {
    const match = s.replace(/^[-*#]+\s*/, '').match(/^(\d{4}-\d{2}-\d{2})\s*[｜|]\s*([^｜|]*)[｜|]\s*(.*)$/)
    return { id: `kb:${i}`, at: match?.[1] ?? '', text: match?.[3] ?? s, source: match?.[2] || '知识库', basePath: read.logPath ?? path }
  })
  const file = path.split('/').pop()?.replace(/\.md$/i, '') ?? ''
  return { path, name: fields.名称 || (file.toLowerCase() === 'readme' ? path.split('/').at(-2)! : file), type, status: fields.状态 ?? '', updated: fields.更新 ?? '', fields,
    now: read.parts.现在 ?? '', next, timeline, files: [{ name: '知识库原文', path }, ...(read.logPath ? [{ name: '往来原文', path: read.logPath }] : []), ...(read.parts.来源 ? [{ name: read.parts.来源 }] : [])], warnings: read.problems }
}
