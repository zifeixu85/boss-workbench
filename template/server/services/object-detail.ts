import { detailProfileText, detailExtensions, layoutFor, detailSections } from './object-layout.ts'
import { join } from 'node:path'
import { canReadKbPath } from './kb.ts'
import { all, ROOT } from '../db.ts'
import { kbSourceFile } from '../../shared/kb-links.ts'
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

/** 列表也看知识库里的真实往来；AI 工作对话不当作联系过客户，不回写数据库。 */
export function clientContactSummaries(rows: { id: string; name: string; kb_path: string | null; last_contact: string | null; last_summary: string | null }[]): Map<string, { last_contact: string | null; last_summary: string | null }> {
  let objects: KnowledgeObject[] = [], profileText = ''
  try { objects = knowledgeObjects(); profileText = detailProfileText() } catch { return new Map() }
  const extensions = detailExtensions()
  return new Map(rows.map((r) => {
    const hits = r.kb_path ? objects.filter((o) => key(o.path) === key(r.kb_path!))
      : rows.filter((c) => c.name === r.name && !c.kb_path).length === 1
        ? objects.filter((o) => o.name === r.name && layoutFor(o.type, profileText, extensions).base === 'client') : []
    let k = hits.length === 1 ? hits[0] : null
    if (!k && r.kb_path && !hits.length) try { k = readKnowledge(r.kb_path, '客户') } catch { /* 无权或缺文件，照旧显示工作台记录 */ }
    // 和详情页“上次联系”同一个口径：只算有具体日期的真实往来，AI 工作对话不算
    const latest = k?.timeline.filter((t) => contactLike(t)).sort((a, b) => b.at.localeCompare(a.at))[0]
    return [r.id, latest && (!r.last_contact || latest.at > r.last_contact)
      ? { last_contact: latest.at, last_summary: latest.text }
      : { last_contact: r.last_contact, last_summary: r.last_summary || k?.timeline[0]?.text || null }]
  }))
}

/** 算不算“联系过”：有具体日期、不是 AI 工作对话（列表和详情共用） */
const contactLike = (t: ObjectTimeline) => !!t.at && !t.source.startsWith('AI ·') && /^\d{4}-\d{2}-\d{2}$/.test(t.at)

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
  let profileText = ''
  try { profileText = detailProfileText() } catch { warnings.push('详情配置暂时读不到，采用默认页签。') }
  const extensions = detailExtensions()
  const baseOf = (type: string) => layoutFor(type, profileText, extensions).base
  let objects: KnowledgeObject[] = []
  try { objects = knowledgeObjects() } catch { warnings.push('知识库档案暂时读不到，先显示工作台里的记录。') }
  let knowledge: KnowledgeObject | null = null
  if (ref.path) knowledge = objects.find((o) => key(o.path) === key(ref.path!)) ?? null
  const candidates = (['project', 'client'] as const).flatMap((k) => all<Record<string, unknown>>(`SELECT * FROM ${k === 'project' ? 'projects' : 'clients'}`).map((r) => ({ k, r })))
  // 显式关联的文件即使不在“我关注的”目录里，两个入口也要一致；不读取任意未关联路径。
  if (ref.path && !knowledge) {
    const linked = candidates.filter(({ r }) => r.kb_path && key(str(r.kb_path)) === key(ref.path!))
    if (linked.length === 1) try { knowledge = readKnowledge(str(linked[0].r.kb_path), typeOf(linked[0].k)) } catch { /* 保留没有权限 / 文件不存在的空状态 */ }
  }
  // 模块的列表列得出来（按“我关注的”登记认到的）、核心对照表却没认出来的对象：照模块的读法打开，列表和详情口径一致。
  // 多半是“我关注的”表头或类型名不是标准写法，对照表整张没读进来；模块自己过读取权限，这里不读任何没登记的路径。
  if (ref.path && !knowledge) for (const m of moduleHooks().filter((m) => isOn(m.module))) {
    try { knowledge = m.hooks.objectKnowledge?.(ref.path) ?? null } catch { /* 模块读不了就照旧走“没有这个对象” */ }
    if (knowledge) { warnings.push('知识库登记的“我关注的”表有不标准的写法，这一类在对照表里没认出来，先照列表的读法显示。对 AI 说“检查一下我的知识库”可以对齐。'); break }
  }
  if (row) {
    const path = str(row.kb_path)
    const uniqueName = candidates.filter(({ k, r }) => k === kind && !r.kb_path && r.name === row!.name).length === 1
    const hits = path ? objects.filter((o) => key(o.path) === key(path)) : uniqueName ? objects.filter((o) => baseOf(o.type) === kind && o.name === row!.name) : []
    if (!path && !uniqueName) warnings.push('工作台有几条同名记录，暂不合并；请在记录里指定知识库文件。')
    if (hits.length === 1) knowledge = hits[0]
    else if (hits.length > 1) warnings.push('知识库有几份同名档案，暂不合并；请在工作台记录里指定知识库文件。')
    if (path && !knowledge) {
      try { knowledge = readKnowledge(path, typeOf(kind!)) } catch { warnings.push('关联的知识库文件暂时读不到。') }
    }
  } else if (knowledge) {
    const pathHits = candidates.filter(({ r }) => r.kb_path && key(str(r.kb_path)) === key(knowledge!.path))
    const hits = pathHits.length ? pathHits : candidates.filter(({ k, r }) => !r.kb_path && baseOf(knowledge!.type) === k && r.name === knowledge!.name)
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
  const data = core ? (core.kind === 'project' ? getProject(core.id, true) : clientDetail(core.id, true)) : null
  const milestones = data && 'milestones' in data ? data.milestones.map((r) => item(r, 'date')) : core?.kind === 'client'
    ? all<Record<string, unknown>>('SELECT m.*, p.name AS project_name FROM project_milestones m JOIN projects p ON p.id = m.project_id WHERE p.client_id = :cid ORDER BY m.date, m.sort', { cid: core.id }).map((r) => ({ ...item(r, 'date'), note: `所属项目：${str(r.project_name)}` })) : []
  const risks = data && 'project' in data ? data.project.risks.map((r) => r.text) : core?.risk ? [core.risk] : []
  const cid = core?.clientId
  // 答应的事目前属于客户，没有项目字段：项目页明确标为“关联客户”，不伪称只属于此项目。
  const promises = cid ? all<Record<string, unknown>>(`SELECT p.*, COALESCE(p.said_date, i.date, substr(p.created_at, 1, 10)) AS said_on, i.channel AS said_channel
    FROM client_promises p LEFT JOIN interactions i ON i.id = p.interaction_id WHERE p.client_id = :cid ORDER BY p.due`, { cid }) : []
  const interactions = core?.kind === 'client' ? all<Record<string, unknown>>('SELECT * FROM interactions WHERE client_id = :cid', { cid: core.id }) : []
  const timeline: ObjectTimeline[] = [...(knowledge?.timeline ?? []), ...interactions.map((r) => ({ id: `db:${r.id}`, at: str(r.date), text: str(r.summary), source: `工作台 · ${str(r.channel)}`, basePath: str(r.source_file) || knowledge?.path }))].sort((a, b) => b.at.localeCompare(a.at))
  const lastContact = knowledge?.timeline.filter(contactLike).map((t) => t.at).sort().at(-1)
  if (core?.kind === 'client' && lastContact && lastContact > core.lastContact) core.lastContact = lastContact
  const type = knowledge?.type ?? typeOf(core!.kind)
  const layout = layoutFor(type, profileText, detailExtensions({ kind, id: core?.id, path: knowledge?.path }))
  let sections: Record<string, string> = {}
  if (knowledge) try { sections = detailSections(knowledge.path, type, knowledge.fields, profileText, layout) } catch { warnings.push('扩展小节暂时读不到。') }
  return {
    layout, sections, risks,
    name: knowledge?.name ?? core!.name, type: knowledge?.type ?? typeOf(core!.kind), core, knowledge, warnings,
    todos: (data?.todos ?? []).map((r) => item(r, 'due')), events: (data?.events ?? []).map((r) => ({ ...item(r, 'start'), allDay: !!r.all_day })),
    milestones, promises: promises.map((r) => item(r, 'due')),
    receivables: (data?.receivables ?? []) as UnifiedObject['receivables'], timeline,
  }
}

function readKnowledge(path: string, type: string): KnowledgeObject {
  const read = readObjectParts(path)
  const { meta } = splitFrontmatter(read.text)
  const fields = Object.fromEntries(meta.map((m) => [m.key, (m.list.length ? m.list.join('、') : m.value).replace(/^["']|["']$/g, '')]))
  const next = (read.parts.下一步 ?? '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^[-*+]\s+\[([ xX])\]\s*(.*)$/)
    return { text: m ? m[2] : s.replace(/^[-*+]\s+/, ''), done: !!m && m[1] !== ' ', checkbox: !!m }
  })
  const timeline: ObjectTimeline[] = []
  for (const [i, raw] of (read.parts.往来记录 ?? '').split('\n').entries()) {
    const s = raw.trim()
    if (!s) continue
    const match = s.replace(/^[-*#]+\s*/, '').match(/^(\d{4}-\d{2}-\d{2})\s*[｜|]\s*([^｜|]*)[｜|]\s*(.*)$/)
    const heading = read.logPath ? s.match(/^(?:#{1,6}\s+|[-*]\s+)(\d{4}-\d{2}-\d{2})\b(.*)$/) : null
    if (match || heading) timeline.push({ id: `kb:${i}`, at: match?.[1] ?? heading![1], text: match?.[3] ?? heading![2].trim(), source: match?.[2] || '知识库', basePath: read.logPath ?? path })
    else if (read.logPath && /^#\s/.test(s)) continue
    else if (read.logPath && timeline.length) timeline.at(-1)!.text += `\n${raw}`
    else timeline.push({ id: `kb:${i}`, at: '', text: raw, source: '知识库', basePath: read.logPath ?? path })
  }
  const file = path.split('/').pop()?.replace(/\.md$/i, '') ?? ''
  const source = meta.find((m) => m.key === '来源')
  const sources = [...(source?.list.length ? source.list : source?.value ? [source.value.replace(/^["']|["']$/g, '')] : []), ...(read.parts.来源 ?? '').split('\n')]
  return { path, name: fields.名称 || (file.toLowerCase() === 'readme' ? path.split('/').at(-2)! : file), type, status: fields.状态 ?? '', updated: fields.更新 ?? '', fields,
    sectionNames: read.sectionNames, now: read.parts.现在 ?? '', next, timeline, files: [{ name: '知识库原文', path }, ...(read.logPath ? [{ name: '往来原文', path: read.logPath }] : []), ...sources.filter(Boolean).map((s) => kbSourceFile(s, path))], warnings: read.problems }
}
