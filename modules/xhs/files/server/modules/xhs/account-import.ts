// 小红书账号整体每天的数（2026-12-08，A梦给了四张真表）：创作服务平台“账号概览”里导出的观看、互动、涨粉、发布四张 Excel，
// 每张一页“账号总体××数据”（合计和环比）+ 几页“××趋势”（日期 | 数值，一天一行）。只读趋势页，合计由每天的数算。
// 近 7 日、近 30 日都行，重叠的日子以最后导入的为准。写进 xhs_account_daily（一天一项一行），按批次记原样，能撤销。
// 这几张表里没有每篇笔记的数：数据页“账号整体”用它，自然 / 投流、单篇的数仍然要“笔记数据”表。归属：小红书内容模块。
import { all, get, run, tx, uid, logChange } from '../../db.ts'
import { BadRequest } from '../../services/common.ts'
import { writeRows } from '../data/batches.ts'
import { md, stamp } from '../data/time.ts'
import type { ImportTarget } from '../data/targets.ts'
import type { Sheet } from './xlsx.ts'

export const ACCOUNT_SOURCE = 'src_xhs_account'
const TABLE = 'xhs_account_daily'

/** 四种表：认“账号总体××数据”这一页 */
export const KINDS = [
  { key: '观看', sheet: '账号总体观看数据' },
  { key: '互动', sheet: '账号总体互动数据' },
  { key: '涨粉', sheet: '账号总体涨粉数据' },
  { key: '发布', sheet: '账号总体发布数据' },
] as const

/** 趋势页 → 指标。unit：count 次数、pct 百分数、sec 秒 */
export const METRICS: { id: string; sheet: string; label: string; kind: string; unit: 'count' | 'pct' | 'sec' }[] = [
  { id: 'impressions', sheet: '曝光趋势', label: '曝光', kind: '观看', unit: 'count' },
  { id: 'views', sheet: '观看趋势', label: '观看', kind: '观看', unit: 'count' },
  { id: 'cover_ctr', sheet: '封面点击率趋势', label: '封面点击率', kind: '观看', unit: 'pct' },
  { id: 'avg_watch', sheet: '平均观看时长趋势', label: '平均观看时长', kind: '观看', unit: 'sec' },
  { id: 'watch_total', sheet: '观看总时长趋势', label: '观看总时长', kind: '观看', unit: 'sec' },
  { id: 'completion', sheet: '视频完播率趋势', label: '视频完播率', kind: '观看', unit: 'pct' },
  { id: 'likes', sheet: '点赞趋势', label: '点赞', kind: '互动', unit: 'count' },
  { id: 'comments', sheet: '评论趋势', label: '评论', kind: '互动', unit: 'count' },
  { id: 'saves', sheet: '收藏趋势', label: '收藏', kind: '互动', unit: 'count' },
  { id: 'shares', sheet: '分享趋势', label: '分享', kind: '互动', unit: 'count' },
  { id: 'net_followers', sheet: '净涨粉趋势', label: '净涨粉', kind: '涨粉', unit: 'count' },
  { id: 'gained', sheet: '新增关注趋势', label: '新增关注', kind: '涨粉', unit: 'count' },
  { id: 'lost', sheet: '取消关注趋势', label: '取消关注', kind: '涨粉', unit: 'count' },
  { id: 'profile_visits', sheet: '主页访客趋势', label: '主页访客', kind: '涨粉', unit: 'count' },
  { id: 'profile_rate', sheet: '主页转粉率趋势', label: '主页转粉率', kind: '涨粉', unit: 'pct' },
  { id: 'posts', sheet: '总发布趋势', label: '发布', kind: '发布', unit: 'count' },
  { id: 'posts_video', sheet: '发布视频趋势', label: '发布视频', kind: '发布', unit: 'count' },
  { id: 'posts_image', sheet: '发布图文趋势', label: '发布图文', kind: '发布', unit: 'count' },
]

/** “2026年12月06日”“2026-12-06”“2026/12/6” → 2026-12-06 */
export function dayOf(s: string): string | null {
  const m = s.trim().match(/^(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})\s*日?$/)
  if (!m) return null
  const d = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return Number.isNaN(Date.parse(`${d}T00:00:00`)) ? null : d
}
/** “0.0”“11%”“16秒”“1,347”“1.2万” → 数；读不出返回 null（不当 0） */
export function valueOf(s: string): number | null {
  const t = s.trim().replace(/,/g, '')
  if (!t || t === '-' || t === '—') return null
  const m = t.match(/^(-?\d+(?:\.\d+)?)\s*(%|秒|s|万|w)?$/i)
  if (!m) return null
  const n = Number(m[1])
  return /^(万|w)$/i.test(m[2] ?? '') ? n * 10000 : n
}

export type Parsed = { kind: string; from: string; to: string; days: number; metrics: string[]; skipped: string[]; rows: { date: string; metric: string; value: number }[] }

/** 认一份工作簿是不是账号概览的导出；不是返回 null */
export function parseAccountBook(sheets: Sheet[]): Parsed | null {
  const kind = KINDS.find((k) => sheets.some((s) => s.name.trim() === k.sheet))
  if (!kind) return null
  const rows: Parsed['rows'] = []
  const metrics: string[] = [], skipped: string[] = []
  for (const s of sheets) {
    if (s.name.trim() === kind.sheet) continue
    const m = METRICS.find((x) => x.sheet === s.name.trim())
    if (!m) { skipped.push(s.name); continue }
    const head = s.rows[0]?.map((x) => x.trim()) ?? []
    const iD = head.indexOf('日期'), iV = head.findIndex((h) => /数值|数量|值/.test(h))
    if (iD < 0 || iV < 0) { skipped.push(s.name); continue }
    let n = 0
    for (const r of s.rows.slice(1)) {
      const date = dayOf(r[iD] ?? ''), value = valueOf(r[iV] ?? '')
      if (!date || value === null) continue
      rows.push({ date, metric: m.id, value }); n++
    }
    if (n) metrics.push(m.id)
  }
  if (!rows.length) throw new BadRequest(`认出是“${kind.key}数据”，但趋势页里没读到日期和数：重新导出一次再拖`)
  const dates = [...new Set(rows.map((r) => r.date))].sort()
  return { kind: kind.key, from: dates[0], to: dates.at(-1)!, days: dates.length, metrics, skipped, rows }
}

function ensureSource() {
  if (get('SELECT id FROM data_sources WHERE id = :s', { s: ACCOUNT_SOURCE })) return
  run(`INSERT INTO data_sources (id, name, kind, feeds, method, schedule, owner, status, inbox_dir, sort)
    VALUES (:id, '小红书 · 账号概览导出', '平台导出', :feeds, :method, '手动导入（近 7 日 / 近 30 日）', NULL, '正常', NULL, 51)`, {
    id: ACCOUNT_SOURCE,
    feeds: '内容：账号整体每天的曝光、观看、点赞、评论、收藏、分享、涨粉、主页访客、发布篇数',
    method: '创作服务平台 › 数据看板 › 账号概览，观看、互动、涨粉、发布四类各导出一份 Excel，在 内容 › 小红书 › 导入数据 拖进来',
  })
  logChange('网页', 'data', ACCOUNT_SOURCE, '新建', '第一次导小红书账号概览：建了数据源“小红书 · 账号概览导出”')
}

const through = () => get<{ d: string | null }>(`SELECT MAX(date) AS d FROM ${TABLE}`)?.d ?? null

/** 把认出来的几份一起导进去：一批，能撤销 */
export function importAccount(books: (Parsed & { file: string })[], actor: string) {
  if (!books.length) throw new BadRequest('没有能导的表')
  ensureSource()
  // 同一次拖了同一类的近 30 日和近 7 日：重叠的日子以后面那份为准，不重复写
  const rows = [...new Map(books.flatMap((b) => b.rows).map((r) => [`${r.date}|${r.metric}`, r])).values()]
  const from = rows.reduce((a, r) => (r.date < a ? r.date : a), rows[0].date)
  const to = rows.reduce((a, r) => (r.date > a ? r.date : a), rows[0].date)
  const kinds = [...new Set(books.map((b) => b.kind))]
  const at = stamp()
  const message = `导入了小红书账号${kinds.join('、')}数据：${md(from)}—${md(to)}，${new Set(rows.map((r) => r.date)).size} 天`
  return tx(() => {
    const batchId = writeRows({
      origin: '自己的', source_id: ACCOUNT_SOURCE, rule_id: null, channel_id: null, label: `小红书账号${kinds.join('、')} ${md(from)}—${md(to)}`,
      file_name: books.map((b) => b.file).join('、').slice(0, 300), date_from: from, date_to: to, created_by: actor, target: TABLE,
    }, rows.map((r) => ({ tbl: TABLE, key: `${r.date}|${r.metric}`, values: { value: r.value } })))
    const runId = uid('run')
    run(`INSERT INTO import_runs (id, source_id, started_at, finished_at, status, file_name, data_date, date_from, rows_total, rows_ok, rows_failed, actor, message, detail, rule_id, batch_id, origin)
      VALUES (:id, :s, :at, :at, '成功', :f, :d, :from, :n, :n, 0, :actor, :msg, :detail, NULL, :batch, '自己的')`, {
      id: runId, s: ACCOUNT_SOURCE, at, f: books.map((b) => b.file).join('、').slice(0, 300), d: to, from, n: rows.length, actor, msg: message,
      detail: JSON.stringify({ 表: books.map((b) => ({ 文件: b.file, 类: b.kind, 天数: b.days, 没读的页: b.skipped })) }), batch: batchId,
    })
    run('UPDATE data_batches SET run_id = :r WHERE id = :b', { r: runId, b: batchId })
    run("UPDATE data_sources SET status = '正常', note = NULL, last_run_at = :at, last_ok_at = :at, data_through = :d WHERE id = :s", { at, d: through(), s: ACCOUNT_SOURCE })
    logChange('导入', 'data', ACCOUNT_SOURCE, '导入', `${message}（${actor}）`)
    return { batch_id: batchId, run_id: runId, message, kinds, from, to }
  })
}

/** 撤销之后：数据截至跟着表走 */
export function refreshAccountSource() {
  run('UPDATE data_sources SET data_through = :d WHERE id = :s', { d: through(), s: ACCOUNT_SOURCE })
}

/** 每一类最近导到哪天（导入页“现在”那块） */
export function accountCoverage() {
  const xs = all<{ metric: string; d: string; f: string }>(`SELECT metric, MAX(date) AS d, MIN(date) AS f FROM ${TABLE} GROUP BY metric`)
  return KINDS.map((k) => {
    const mine = xs.filter((x) => METRICS.find((m) => m.id === x.metric)?.kind === k.key)
    return { kind: k.key, from: mine.length ? mine.map((x) => x.f).sort()[0] : null, to: mine.length ? mine.map((x) => x.d).sort().at(-1)! : null }
  })
}

/** 登记给“数据源与导入”的导入目标：撤销、导入记录用它；不走导入文件夹，在导入数据页直接拖 */
export const accountTarget: ImportTarget = {
  id: TABLE,
  source: ACCOUNT_SOURCE,
  name: '小红书账号概览',
  writes: '小红书 · 账号整体每天的数',
  page: { to: '/content/data', label: '去小红书数据看' },
  nav: 'content',
  fields: [],
  how: '创作服务平台 › 数据看板 › 账号概览，观看、互动、涨粉、发布四类各导出一份 Excel，在 小红书 › 导入数据 拖进来',
  tables: { [TABLE]: { keys: ['date', 'metric'], cols: ['value'] } },
  state: () => ({ pending: 0, pending_cols: [], file: null, can_import: false }),
  run: () => { throw new BadRequest('账号概览的表在 内容 › 小红书 › 导入数据 直接拖进来就导，不用在这里点') },
  afterUndo: refreshAccountSource,
  // 彩排复原（import-reset 清掉导入记录和批次后重灌）：示例里没有账号概览，导过的一并清掉，不留没有批次的数
  seed: () => run(`DELETE FROM ${TABLE}`),
}

const shift = (d: string, n: number) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const COUNTS = METRICS.filter((m) => m.unit === 'count').map((m) => m.id)

/** 数据页“账号整体”：截至导到的最后一天，往前 days 天每天的数和合计；前一段也有数就给出来比 */
export function accountDaily(daysIn: unknown) {
  const days = [7, 30, 60].includes(Number(daysIn)) ? Number(daysIn) : 30
  const to = through()
  if (!to) return { days, from: null, to: null, total: null, prev: null, series: [], metrics: METRICS, coverage: accountCoverage() }
  const from = shift(to, 1 - days)
  const rows = all<{ date: string; metric: string; value: number }>(`SELECT date, metric, value FROM ${TABLE} WHERE date BETWEEN :f AND :t`, { f: shift(from, -days), t: to })
  const sum = (a: string, b: string) => {
    const xs = rows.filter((r) => r.date >= a && r.date <= b)
    if (!xs.length) return null
    const out: Record<string, number | null> = {}
    for (const m of COUNTS) { const v = xs.filter((r) => r.metric === m); out[m] = v.length ? v.reduce((s, r) => s + r.value, 0) : null }
    const daysWith = new Set(xs.map((r) => r.date)).size
    return { ...out, days: daysWith }
  }
  const series = Array.from({ length: days }, (_, i) => shift(from, i)).map((date) => {
    const v: Record<string, number | string | null> = { date }
    for (const m of METRICS) v[m.id] = rows.find((r) => r.date === date && r.metric === m.id)?.value ?? null
    return v
  })
  const total = sum(from, to)
  const prev = sum(shift(from, -days), shift(from, -1))
  return { days, from, to, total, prev: prev && prev.days >= days ? prev : null, series, metrics: METRICS, coverage: accountCoverage() }
}
