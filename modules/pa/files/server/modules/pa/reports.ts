// 报告：读知识库 90-日志与报告/ 下的日报、周报、月报（总助、分身写的）；顶上几个数来自进展和产出。
// AI 写完报告用 pa-report-add 登记：检查格式、记下登记时间。工作台不替 AI 写报告，也不改报告原文。
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, all, get, run, logChange, nowIso } from '../../db.ts'
import { canReadKbPath, writeKb } from '../../services/kb.ts'
import { BadRequest, NotFound, type Actor } from '../../services/common.ts'
import { readRel, reportSwitch } from './kb.ts'
import { kindFromName, parseReport, periodOf, reportLine, reportSummary, weekOf, REPORT_KINDS, type Report, type ReportKind } from './report-parse.ts'
import { listSessions, now } from './store.ts'
import { outputStats } from './outputs.ts'
import { places } from './places.ts'
import { DEFAULT_TEMPLATE, DATA, BLOCKS, TEMPLATE_FILE, parseTemplate } from './report-template.ts'
import { periodData } from './week-calc.ts'

/** 报告放哪：档案“位置”里的“报告”，没登记是 90-日志与报告（约定 9.2） */
export const reportDir = () => places()['报告']

/** 报告模板（报告文件夹里的 报告模板.md）：有就用它，没有用默认；写错的地方一起给出来 */
export function reportTemplate() {
  const path = `${reportDir()}/${TEMPLATE_FILE}`
  const abs = join(ROOT, path)
  let md: string | null = null
  let problem: string | null = null
  if (existsSync(abs)) { try { md = readRel(path) } catch (err) { problem = `读不了 ${path}：${(err as Error).message}` } }
  const t = parseTemplate(md ?? DEFAULT_TEMPLATE)
  return { path, exists: md !== null, ...t, problems: [...(problem ? [problem] : []), ...t.problems] }
}

/** 把默认模板写进知识库，让老板改（已经有了不覆盖） */
export function initReportTemplate(actor: Actor) {
  const t = reportTemplate()
  if (t.exists) return { ...t, created: false }
  mkdirSync(join(ROOT, reportDir()), { recursive: true })
  writeKb(t.path, DEFAULT_TEMPLATE)
  logChange(actor, 'pa_report', t.path, '新建', `报告：写进了默认的报告模板（${t.path}），以后在对话里说要加哪节、去掉哪节就改这份`)
  return { ...reportTemplate(), created: true }
}

/** 报告模板的说明：有哪些块、哪些数据（pa-report-template 给 AI 看） */
export const templateHelp = () => ({ blocks: BLOCKS, data: Object.entries(DATA).map(([name, d]) => ({ name, ...d })) })

/** 这一期的数（报告里“来源：工作台”的节、pa-week 用） */
export function weekData(from: string, to: string) {
  const sessions = listSessions({ days: 3650 })
  const outputs = all<{ at: string; kind: string }>("SELECT at, kind FROM pa_outputs WHERE action <> '修改' AND at >= :a AND at < :b", { a: dayStart(from), b: nextDay(to) })
  const usage = all<{ tool: string; day: string; fresh: number; cached: number; output: number }>('SELECT tool, day, fresh, cached, output FROM pa_usage WHERE day >= :from AND day <= :to', { from, to })
  return periodData({ sessions, outputs, usage, from, to, today: localDay(now()) })
}

/** 单独打开本机统计才调用。索引里没有本期记录时，无法判断当期业务量。 */
function indexedPeriod(from: string, to: string) {
  const data = weekData(from, to)
  const observed = (['对话数', '出图', '出文件', 'token'] as const).some((name) => (data.cards[name]?.value ?? 0) > 0)
  return observed ? { data, stats: periodStats(from, to) } : null
}

/** 某一种报告有哪些（按期间从新到旧） */
const mdFiles = (dir: string) => (existsSync(dir) && canReadKbPath(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('.') && !/^readme\.md$/i.test(f) && f !== TEMPLATE_FILE) : [])

/** 某一种报告有哪些（按期间从新到旧）。放在 <报告文件夹>/<日报|周报|月报>/ 里的照读；
 *  报告文件夹登记的是现成的单个文件夹、报告直接放在里面（比如 工作/周报/2026-W48.md）也读（2026-12-01）：按开头的“类型”，没写就按文件名、文件夹名认 */
export function listReports(kind: ReportKind): Report[] {
  const REPORT_DIR = reportDir()
  const nested = mdFiles(join(ROOT, REPORT_DIR, kind))
    .flatMap((f) => { try { return [parseReport(readRel(`${REPORT_DIR}/${kind}/${f}`), `${REPORT_DIR}/${kind}/${f}`)] } catch { return [] } })
  const flat = mdFiles(join(ROOT, REPORT_DIR))
    .flatMap((f) => { try { return [parseReport(readRel(`${REPORT_DIR}/${f}`), `${REPORT_DIR}/${f}`, kindFromName(f, REPORT_DIR))] } catch { return [] } })
    .filter((r) => r.kind === kind && !r.problems.some((p) => p.includes('认不出来')))
  return [...nested, ...flat].sort((a, b) => b.period.localeCompare(a.period))
}

const localDay = (ms: number) => { const d = new Date(ms); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
/** 本地日期的 0 点 → UTC 时间串（对话记录里的时间是 UTC） */
const dayStart = (day: string) => new Date(`${day}T00:00:00`).toISOString()
const nextDay = (day: string) => { const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + 1); return d.toISOString() }

/** 这段时间里：几个对话、做完几件（AI 把一轮做完了的对话）、其中几件还没看、产出几个、用得最多的是哪个 */
export function periodStats(from: string, to: string) {
  const a = dayStart(from)
  const b = nextDay(to)
  const sessions = listSessions({ days: 3650 }).filter((s) => s.last_at >= a && s.last_at < b)
  const done = sessions.filter((s) => s.status === '做完未读' || s.status === '做完了' || s.status === '在等我')
  const by = new Map<string, { name: string; n: number; object: boolean }>()
  for (const s of sessions) {
    const key = s.object?.path ?? `dir:${s.cwd}`
    const cur = by.get(key) ?? { name: s.object?.name ?? s.folder, n: 0, object: !!s.object }
    by.set(key, { ...cur, n: cur.n + 1 })
  }
  const top = [...by.values()].sort((x, y) => y.n - x.n || Number(y.object) - Number(x.object))[0] ?? null
  return { from, to, sessions: sessions.length, done: done.length, unread: sessions.filter((s) => s.status === '做完未读').length, waiting: sessions.filter((s) => s.status === '在等我').length, outputs: outputStats(a, b), top }
}

const shift = (kind: ReportKind, period: string, n: number): string => {
  const p = periodOf(kind, period)!
  if (kind === '日报') return localDay(Date.parse(`${p.from}T12:00:00`) + n * 864e5)
  if (kind === '周报') return weekOf(new Date(Date.parse(`${p.from}T12:00:00Z`) + n * 7 * 864e5).toISOString().slice(0, 10))
  const [y, m] = period.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const currentPeriod = (kind: ReportKind) => { const day = localDay(now()); return kind === '日报' ? day : kind === '周报' ? weekOf(day) : day.slice(0, 7) }

/** 报告页要的全部：这一种报告的清单、选中的这一期（没有这一期的文件也给数）、上一期的数、前后翻页 */
export function reportView(asked: string | undefined, period?: string, localStats = false) {
  const sw = reportSwitch()
  const archives = Object.fromEntries(REPORT_KINDS.map((k) => [k, listReports(k)])) as Record<ReportKind, Report[]>
  const on = REPORT_KINDS.filter((k) => sw[k] || archives[k].length > 0)
  const normalized = ({ daily:'日报', weekly:'周报', monthly:'月报' } as Record<string, ReportKind>)[asked?.trim().toLowerCase() ?? ''] ?? asked
  const requested = REPORT_KINDS.find(k => k === normalized)
  // 开关决定以后是否出报告。已有的存档随时可读。
  const kind = requested && on.includes(requested) ? requested : on.includes('周报') ? '周报' : on[0]
  if (!kind) return { on, kind: null }
  const list = archives[kind]
  const cur = period && periodOf(kind, period) ? period : list[0]?.period && periodOf(kind, list[0].period) ? list[0].period : currentPeriod(kind)
  const range = periodOf(kind, cur)!
  const report = list.find((r) => r.period === cur) ?? null
  const prevP = shift(kind, cur, -1)
  const prevRange = periodOf(kind, prevP)!
  const registered = report ? get<{ registered_at: string }>('SELECT registered_at FROM pa_reports WHERE path = :p', { p: report.path })?.registered_at ?? null : null
  const indexed = localStats ? indexedPeriod(range.from, range.to) : null
  const previous = indexed ? indexedPeriod(prevRange.from, prevRange.to) : null
  return {
    on, kind, period: cur, range, prev: prevP, next: cur >= currentPeriod(kind) ? null : shift(kind, cur, 1),
    counts: Object.fromEntries(on.map((k) => [k, archives[k].length])),
    periods: list.map((r) => r.period),
    report: report ? { ...report, registered_at: registered } : null,
    stats: indexed?.stats ?? null, prev_stats: previous?.stats ?? null,
    // 报告模板：这种报告有哪几节、每节用哪种块（工作台按它显示，不认死标题）；这一期和上一期的数（“来源：工作台”的节画图用）
    template: (() => { const t = reportTemplate(); return { path: t.path, exists: t.exists, sections: t.kinds[kind], problems: t.problems } })(),
    data: indexed?.data ?? null, prev_data: previous?.data ?? null,
  }
}

/** 今日页“总助的话”：开着日报就取最新一份日报，没开就取最新一份周报；摘要取“摘要”或“做了什么”，分身的一句取“分身的一句”或“这周的你” */
export function latestNote(): { report: Report; lines: string[]; twin: string } | null {
  const sw = reportSwitch()
  for (const kind of (['日报', '周报'] as const).filter((k) => sw[k])) {
    const r = listReports(kind)[0]
    if (r) return { report: r, lines: reportSummary(r, 4), twin: reportLine(r, '分身的一句') || reportLine(r, '这周的你') }
  }
  return null
}

/** AI 写好报告后登记：文件要在知识库的报告文件夹（默认 90-日志与报告）/<日报|周报|月报>/ 里，开头字段要齐。登记只记下时间，不改文件 */
export function registerReport(path: string, actor: Actor) {
  const rel = path.replace(/\\/g, '/').replace(/^\.?\//, '')
  const REPORT_DIR = reportDir()
  const esc = REPORT_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // 一般放在 <报告文件夹>/<日报|周报|月报>/ 下；报告文件夹是现成的单个文件夹时，直接放在里面也行
  const m = rel.match(new RegExp(`^${esc}/((日报|周报|月报)/)?[^/]+\\.md$`))
  if (!m) throw new BadRequest(`报告要放在知识库的 ${REPORT_DIR}/日报|周报|月报/ 下（或直接放在 ${REPORT_DIR}/ 里），写从知识库根目录起的路径，比如 ${REPORT_DIR}/周报/2026-W48.md`)
  const abs = join(ROOT, rel)
  if (!existsSync(abs) || !canReadKbPath(abs)) throw new NotFound(`知识库里没有这个文件：${rel}（先把报告写进知识库，再登记）`)
  const r = parseReport(readRel(rel), rel, m[2] ? null : kindFromName(rel.split('/').pop() ?? '', REPORT_DIR))
  if (r.problems.length) throw new BadRequest(`这份报告的格式还不对：${r.problems.join('；')}`)
  if (!r.sections.length) throw new BadRequest('这份报告没有正文小节（用“## 做了什么”这样的二级标题）')
  run('INSERT INTO pa_reports (path, kind, period, by, registered_at) VALUES (:path, :kind, :period, :by, :at) ON CONFLICT(path) DO UPDATE SET kind = :kind, period = :period, by = :by, registered_at = :at',
    { path: rel, kind: r.kind, period: r.period, by: r.by, at: nowIso() })
  logChange(actor, 'pa_report', rel, '登记', `报告：登记了${r.kind} ${r.period}（${r.by || '没写是谁写的'}）`)
  return { path: rel, kind: r.kind, period: r.period, by: r.by, sections: r.sections.map((s) => s.title), to: `/reports?kind=${encodeURIComponent(r.kind)}&period=${encodeURIComponent(r.period)}` }
}

export const registeredReports = () => all<{ path: string; kind: string; period: string; by: string; registered_at: string }>('SELECT * FROM pa_reports ORDER BY registered_at DESC LIMIT 50')
