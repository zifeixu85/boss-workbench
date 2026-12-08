// 小红书 › 导入数据（2026-12-08，A梦：“小红书的数据是需要导入的”）：在小红书底下直接拖专业号导出的“笔记数据”表进来。
// 收下文件 → 放进这个数据源的导入文件夹（笔记数据_日期.csv）→ 按列名对上字段（认得出的直接对上，像的给建议，认不出的等你定）→
// 点“导入”走 notes-import.ts 的 reimportNotes（写之前记原样，能整批撤销）。
// 数据源“小红书 · 笔记数据导出”没有时（新装、哆啦演示库）第一次拖文件时建上。归属：小红书内容模块。
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { all, get, run, uid, ROOT, logChange } from '../../db.ts'
import { BadRequest } from '../../services/common.ts'
import { canReadKbPath } from '../../services/kb.ts'
import { readTable } from '../data/csv.ts'
import { stamp } from '../data/time.ts'
import { NOTES_SOURCE, notesState } from './notes-import.ts'
import { readXlsx, type Sheet } from './xlsx.ts'
import { ACCOUNT_SOURCE, accountCoverage, importAccount, parseAccountBook, type Parsed } from './account-import.ts'

const DIR = '工作台/导入/小红书笔记'
const MAX_CHARS = 3_000_000
const MAX_FILES = 12
const MAX_XLSX = 10_000_000

/** 列名 → 工作台字段。exact：平台常见的叫法，直接对上；其余只算“像”，给建议等确认 */
const FIELDS: { target: string; label: string; exact: string[]; like: RegExp }[] = [
  { target: 'xhs_notes.title', label: '笔记标题', exact: ['笔记标题', '标题', '笔记名称'], like: /标题|笔记名/ },
  { target: 'xhs_notes.published_at', label: '发布时间', exact: ['发布时间', '首次发布时间', '发布日期'], like: /发布/ },
  { target: 'xhs_notes.kind', label: '笔记类型', exact: ['笔记类型', '体裁', '类型'], like: /类型|体裁/ },
  { target: 'xhs_note_stats.traffic', label: '流量来源（自然 / 投流）', exact: ['流量来源'], like: /流量来源|推广/ },
  { target: 'xhs_note_stats.impressions', label: '曝光', exact: ['曝光', '曝光量', '展现量', '展现'], like: /曝光|展现/ },
  { target: 'xhs_note_stats.reads', label: '阅读', exact: ['阅读', '阅读量', '观看量', '观看', '浏览量'], like: /阅读|观看|浏览/ },
  { target: 'xhs_note_stats.likes', label: '点赞', exact: ['点赞', '点赞数', '点赞量'], like: /点赞/ },
  { target: 'xhs_note_stats.saves', label: '收藏', exact: ['收藏', '收藏数', '收藏量'], like: /收藏/ },
  { target: 'xhs_note_stats.comments', label: '评论', exact: ['评论', '评论数', '评论量'], like: /评论/ },
  { target: 'xhs_note_stats.shares', label: '分享', exact: ['分享', '分享数', '分享量'], like: /分享/ },
  { target: 'xhs_note_stats.new_followers', label: '涨粉', exact: ['涨粉', '涨粉数', '新增关注', '净涨粉'], like: /涨粉|关注/ },
]
/** 时长、比率、人均这类：数不是同一种东西，不往计数字段上靠 */
const NOT_A_COUNT = /时长|率|占比|人均|平均|%/
/** 内容分析“笔记列表明细表”里有、工作台不存的列：直接记成不导，不用你一列列点 */
const KNOWN_SKIP = ['封面点击率', '人均观看时长', '弹幕']

export type Guess = { target: string | null; status: '已确认' | 'AI 建议' | '未匹配' | '忽略'; reason: string }
export function guessField(header: string): Guess {
  const h = header.trim()
  if (KNOWN_SKIP.includes(h)) return { target: null, status: '忽略', reason: '小红书笔记列表里的这一项工作台不存，按列名定成不导；要导再改' }
  const exact = FIELDS.find((f) => f.exact.includes(h))
  if (exact) return { target: exact.target, status: '已确认', reason: `列名就是“${exact.label}”的常见叫法，直接对上了` }
  if (!NOT_A_COUNT.test(h)) {
    const like = FIELDS.find((f) => f.like.test(h))
    if (like) return { target: like.target, status: 'AI 建议', reason: `列名里有“${h.match(like.like)?.[0]}”，看着像${like.label}；不对就改成别的或者不导` }
  }
  return { target: null, status: '未匹配', reason: '工作台的笔记数据里没有这一项，一般不用导' }
}

/** 没有“小红书 · 笔记数据导出”这个数据源时建一个（只在第一次拖文件时） */
function ensureSource() {
  if (get('SELECT id FROM data_sources WHERE id = :s', { s: NOTES_SOURCE })) return
  const through = get<{ d: string | null }>('SELECT MAX(stats_date) AS d FROM xhs_note_stats')?.d ?? null
  run(`INSERT INTO data_sources (id, name, kind, feeds, method, schedule, owner, status, data_through, inbox_dir, sort)
    VALUES (:id, '小红书 · 笔记数据导出', '平台导出', :feeds, :method, '手动导入', NULL, '正常', :d, :dir, 50)`, {
    id: NOTES_SOURCE, d: through, dir: DIR,
    feeds: '内容：每篇笔记的曝光、阅读、点赞、收藏、评论、涨粉（自然 / 投流分开）',
    method: '小红书创作服务平台 › 数据看板 › 内容分析，导出“笔记列表明细表”，在 内容 › 小红书 › 导入数据 拖进来',
  })
  logChange('网页', 'data', NOTES_SOURCE, '新建', '第一次导小红书笔记数据：建了数据源“小红书 · 笔记数据导出”')
}

/** 按这份表的表头重排字段对照：已有的列留着（你定过的不动），新列按列名对，表里没有了的列删掉 */
function syncMappings(headers: string[], sample: string[]) {
  const at = stamp()
  const have = all<{ id: string; source_field: string }>('SELECT id, source_field FROM field_mappings WHERE source_id = :s', { s: NOTES_SOURCE })
  const names = headers.map((h) => h.trim())
  for (const m of have) {
    const i = names.indexOf(m.source_field.trim())
    if (i < 0) run('DELETE FROM field_mappings WHERE id = :id', { id: m.id })
    else run('UPDATE field_mappings SET sample = :v, updated_at = :at WHERE id = :id', { v: sample[i]?.slice(0, 60) ?? null, at, id: m.id })
  }
  const seen = new Set(have.map((m) => m.source_field.trim()))
  names.forEach((h, i) => {
    if (!h || seen.has(h) || /^第 \d+ 列$/.test(h)) return
    seen.add(h)
    const g = guessField(h)
    const sure = g.status === '已确认' || g.status === '忽略'
    run(`INSERT INTO field_mappings (id, source_id, source_field, target, sample, status, confidence, reason, updated_at, suggested_by, suggested_at, suggested_target, decided_by, decided_at)
      VALUES (:id, :s, :f, :t, :v, :st, :c, :r, :at, :by, :at, :t, :dby, :dat)`, {
      id: uid('map'), s: NOTES_SOURCE, f: h, t: g.target, v: sample[i]?.slice(0, 60) ?? null, st: g.status, c: g.status === 'AI 建议' ? 0.7 : null, r: g.reason, at,
      by: sure ? null : '工作台', dby: sure ? '按列名' : null, dat: sure ? at : null,
    })
  })
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00`))

/** 收下一份笔记数据表：放进导入文件夹，对好字段，返回现在的状态（还没导） */
export function uploadNotes(input: unknown) {
  const b = (input ?? {}) as { file_name?: unknown; content?: unknown; date?: unknown }
  const name = typeof b.file_name === 'string' ? b.file_name.trim().slice(0, 200) : ''
  if (!name) throw new BadRequest('没收到文件名')
  if (/\.(xlsx|xls|xlsm|numbers|et)$/i.test(name)) throw new BadRequest('还读不了 Excel 文件：在 Excel 或 WPS 里“另存为 → CSV UTF-8（逗号分隔）”，再把 .csv 拖进来')
  if (!/\.(csv|txt|tsv)$/i.test(name)) throw new BadRequest('只认表格文件（.xlsx 或 .csv）：小红书后台导出的表直接拖进来就行')
  if (typeof b.content !== 'string' || !b.content.trim()) throw new BadRequest('文件是空的')
  if (b.content.length > MAX_CHARS) throw new BadRequest('文件太大了（超过 3 MB）：在小红书后台缩小时间范围再导出')
  const date = typeof b.date === 'string' ? b.date.trim() : ''
  if (!isDay(date)) throw new BadRequest('选一下这份表的数据截至哪天')
  const table = readTable(b.content)
  if (table.headers.length < 2 || !table.rows.length) throw new BadRequest('没读到表头和数据：这份文件像是空的，或者不是表格')
  const titleCol = table.headers.some((h) => guessField(h).target === 'xhs_notes.title')
  if (!titleCol) {
    if (table.headers.some((h) => /粉丝/.test(h))) throw new BadRequest('这是粉丝数据表：这里导“笔记列表明细表”（每行一篇笔记、有“笔记标题”那一列）')
    throw new BadRequest(`没找到“笔记标题”那一列（这份的表头：${table.headers.slice(0, 6).join('、')}…）：要“数据看板 › 内容分析”导出的笔记列表明细表`)
  }
  ensureSource()
  const dir = get<{ d: string | null }>('SELECT inbox_dir AS d FROM data_sources WHERE id = :s', { s: NOTES_SOURCE })?.d || DIR
  run('UPDATE data_sources SET inbox_dir = :d WHERE id = :s AND inbox_dir IS NULL', { d: dir, s: NOTES_SOURCE })
  const abs = join(ROOT, dir)
  if (!canReadKbPath(abs)) throw new BadRequest(`导入文件夹 ${dir}/ 在知识库的“不读”范围里，先在知识库目录对应里放开它`)
  mkdirSync(abs, { recursive: true })
  // 同一天再拖一份：文件名带一段收下时的编号，不覆盖上一份（上一份可能已经导过、要靠它撤销）
  const rel = `${dir}/笔记数据_${date.replaceAll('-', '')}_${Date.now().toString(36)}.csv`
  writeFileSync(join(ROOT, rel), b.content.startsWith('﻿') ? b.content : `﻿${b.content}`, 'utf8')
  syncMappings(table.headers, table.rows[0]?.cells ?? [])
  logChange('网页', 'data', NOTES_SOURCE, '上传', `收下小红书笔记数据表「${name}」（${table.rows.length} 行，数据截至 ${date}），放进 ${rel}`)
  return { file: rel, rows: table.rows.length, ...importView() }
}

/** 导入页要的：数据截至、等你定的列、已经对好的列、导入文件夹里最新那份、最近几次导入 */
export function importView() {
  const src = get<{ data_through: string | null; inbox_dir: string | null }>('SELECT data_through, inbox_dir FROM data_sources WHERE id = :s', { s: NOTES_SOURCE })
  const through = src?.data_through ?? get<{ d: string | null }>('SELECT MAX(stats_date) AS d FROM xhs_note_stats')?.d ?? null
  const mappings = src ? all<{ id: string; source_field: string; target: string | null; sample: string | null; status: string; reason: string | null; confidence: number | null }>(
    'SELECT id, source_field, target, sample, status, reason, confidence FROM field_mappings WHERE source_id = :s ORDER BY rowid', { s: NOTES_SOURCE })
    .map((m) => ({ ...m, target_label: FIELDS.find((f) => f.target === m.target)?.label ?? null })) : []
  const runs = all<{ id: string; started_at: string; status: string; file_name: string | null; data_date: string | null; rows_ok: number | null; rows_failed: number | null; message: string | null; batch_id: string | null; batch_status: string | null }>(
    `SELECT r.id, r.started_at, r.status, r.file_name, r.data_date, r.rows_ok, r.rows_failed, r.message, r.batch_id, b.status AS batch_status
     FROM import_runs r LEFT JOIN data_batches b ON b.id = r.batch_id WHERE r.source_id IN (:s, :a) ORDER BY r.started_at DESC, r.rowid DESC LIMIT 8`, { s: NOTES_SOURCE, a: ACCOUNT_SOURCE })
  return {
    has_source: !!src, dir: src?.inbox_dir ?? DIR, through,
    notes: get<{ n: number }>('SELECT COUNT(*) AS n FROM xhs_notes')?.n ?? 0,
    fields: FIELDS.map((f) => ({ value: f.target, label: f.label })),
    mappings, state: src ? notesState() : null, runs, account: accountCoverage(),
  }
}

/** 认不出的列都不导（“未匹配”的一次定掉；有建议的不动，等你看） */
export function ignoreUnmatched() {
  const at = stamp()
  const n = all<{ id: string }>("SELECT id FROM field_mappings WHERE source_id = :s AND status = '未匹配'", { s: NOTES_SOURCE })
  run("UPDATE field_mappings SET target = NULL, status = '忽略', decided_by = '网页', decided_at = :at, updated_at = :at WHERE source_id = :s AND status = '未匹配'", { s: NOTES_SOURCE, at })
  if (n.length) logChange('网页', 'data', NOTES_SOURCE, '确认', `小红书笔记数据：${n.length} 列认不出的都不导`)
  return importView()
}

/** 表格（CSV 文字，或 xlsx 第一张有“笔记标题”那一列的工作表）转成 CSV 文字，交给笔记数据那条路 */
const csvOf = (rows: string[][]) => rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c)).join(',')).join('\n')
function notesSheet(sheets: Sheet[]): string | null {
  const head = (x: Sheet) => x.rows.slice(0, 6).findIndex((r) => r.some((c) => guessField(c).target === 'xhs_notes.title'))
  const s = sheets.find((x) => head(x) >= 0)
  // 内容分析导出的第一行是一句说明（“最多导出排序后前1000条笔记”），表头在第二行：从表头那行起
  return s ? csvOf(s.rows.slice(head(s))) : null
}

type In = { file_name?: unknown; content?: unknown; base64?: unknown }
/** 一次拖进来的几份：账号概览的 Excel（观看、互动、涨粉、发布）认出来就一起导成一批；笔记数据表（CSV 或 Excel）收下等对字段 */
export function uploadFiles(input: unknown) {
  const b = (input ?? {}) as { files?: unknown; date?: unknown }
  const files = Array.isArray(b.files) ? (b.files as In[]) : []
  if (!files.length) throw new BadRequest('没收到文件')
  if (files.length > MAX_FILES) throw new BadRequest(`一次最多 ${MAX_FILES} 份`)
  const books: (Parsed & { file: string })[] = []
  const unknown: { file: string; reason: string }[] = []
  let notes: { file: string; rows: number } | null = null
  for (const f of files) {
    const name = typeof f.file_name === 'string' ? f.file_name.trim().slice(0, 200) : ''
    try {
      if (!name) throw new BadRequest('没收到文件名')
      if (/\.(xlsx|xlsm)$/i.test(name)) {
        if (typeof f.base64 !== 'string' || !f.base64) throw new BadRequest('文件是空的')
        if (f.base64.length > (MAX_XLSX * 4) / 3) throw new BadRequest('文件太大了（超过 10 MB）')
        const sheets = readXlsx(Buffer.from(f.base64, 'base64'))
        const acc = parseAccountBook(sheets)
        if (acc) { books.push({ ...acc, file: name }); continue }
        const csv = notesSheet(sheets)
        if (!csv) throw new BadRequest(`认不出是哪种表（工作表：${sheets.map((s) => s.name).slice(0, 4).join('、')}）：要账号概览导出的观看 / 互动 / 涨粉 / 发布数据，或者每篇笔记的数据表`)
        notes = { file: uploadNotes({ file_name: name.replace(/\.xlsx?m?$/i, '.csv'), content: csv, date: b.date }).file, rows: csv.split('\n').length - 1 }
      } else {
        notes = { file: uploadNotes({ file_name: name, content: f.content, date: b.date }).file, rows: readTable(String(f.content ?? '')).rows.length }
      }
    } catch (e) {
      unknown.push({ file: name || '没有名字的文件', reason: (e as Error).message })
    }
  }
  const account = books.length ? importAccount(books, '网页') : null
  if (!account && !notes) throw new BadRequest(unknown.map((u) => `${u.file}：${u.reason}`).join('；'))
  return { account, notes, unknown, view: importView() }
}
