// 公众号文章：一篇从选题到发布是同一条（gzh_articles），每存一次稿出新的一版（gzh_versions，只增不改，恢复旧版也是存成新的一版）。
// 状态：选题 → 写稿中（存第一版时自动）→ 定稿 → 已发布；随时能放弃。定稿、发布、放弃只在网页上由老板点。
// 不接微信公众号接口：“已发布”只是老板手动标记。归属：公众号写作模块。
import { all, get, run, tx, uid, nowIso, logChange } from '../../db.ts'
import { BadRequest, NotFound, type Actor } from '../../services/common.ts'
import { normalizeDraft, draftProblems, sameDraft, EMPTY_DRAFT, type Draft } from '../../../shared/gzh/draft.ts'
import { normalizeStyle, parseStyle, serializeStyle, describeStyle } from '../../../shared/gzh/theme-config.ts'
import type { StyleConfig } from '../../../shared/gzh/theme-types.ts'
import { findAccount } from './accounts.ts'

export const STATUSES = ['选题', '写稿中', '定稿', '已发布', '已放弃'] as const
export type Status = typeof STATUSES[number]

export interface ArticleRow {
  id: string; title: string; angle: string | null; reason: string | null; status: Status; account: string | null; style: string | null
  created_by: string; published_on: string | null; published_url: string | null; kb_path: string | null; created_at: string; updated_at: string
}
interface VersionRow {
  id: string; article_id: string; version: number; title: string; digest: string | null; body: string; cover: string | null; author: string | null
  sources: string | null; saved_by: string; origin: string; note: string | null; created_at: string
}
export interface Version { version: number; draft: Draft; by: string; origin: string; note: string | null; at: string }
export interface ArticleBrief {
  id: string; title: string; status: Status; account: string | null; version: number | null
  /** 选题是谁记的 + 每一版的作者（去重，先来的在前） */
  people: string[]
  created_by: string; updated_at: string; path: string
  published_on: string | null; published_url: string | null
}

export const articlePath = (id: string) => `/gzh/write/${id}`
const toVersion = (r: VersionRow): Version => ({
  version: r.version, by: r.saved_by, origin: r.origin, note: r.note, at: r.created_at,
  draft: { title: r.title, digest: r.digest ?? '', body: r.body, cover: r.cover ?? '', author: r.author ?? '', sources: parseList(r.sources) },
})
function parseList(raw: string | null): string[] {
  if (!raw) return []
  try { const v = JSON.parse(raw) as unknown; return Array.isArray(v) ? v.map(String) : [] } catch { return [] }
}
const who = (by: string | undefined, fallback: string) => (by ?? '').trim().replace(/\s+/g, ' ').slice(0, 30) || fallback

export function articleRow(id: string): ArticleRow {
  const r = get<ArticleRow>('SELECT * FROM gzh_articles WHERE id = :id', { id })
  if (!r) throw new NotFound(`没有这篇公众号文章（${id}）`)
  return r
}
export function latestVersion(id: string): Version | null {
  const r = get<VersionRow>('SELECT * FROM gzh_versions WHERE article_id = :id ORDER BY version DESC LIMIT 1', { id })
  return r ? toVersion(r) : null
}
export function versions(id: string): Version[] {
  articleRow(id)
  return all<VersionRow>('SELECT * FROM gzh_versions WHERE article_id = :id ORDER BY version DESC', { id }).map(toVersion)
}

/** 列表：最近动过的在前。q 找标题，by 找谁记的或谁写过 */
export function listArticles(f: { status?: string; q?: string; by?: string; account?: string; limit?: number } = {}): ArticleBrief[] {
  if (f.status && !STATUSES.includes(f.status as Status)) throw new BadRequest(`状态只能是：${STATUSES.join('、')}`)
  const rows = all<ArticleRow & { version: number | null; authors: string | null }>(
    `SELECT a.*, (SELECT MAX(version) FROM gzh_versions v WHERE v.article_id = a.id) AS version,
            (SELECT GROUP_CONCAT(saved_by, char(10)) FROM (SELECT saved_by FROM gzh_versions v WHERE v.article_id = a.id ORDER BY version)) AS authors
       FROM gzh_articles a
      WHERE (:status IS NULL OR a.status = :status) AND (:account IS NULL OR a.account = :account) AND (:q IS NULL OR a.title LIKE '%' || :q || '%')
      ORDER BY a.updated_at DESC LIMIT :limit`,
    { status: f.status ?? null, account: f.account?.trim() || null, q: f.q?.trim() || null, limit: Math.min(200, Math.max(1, f.limit ?? 100)) })
  const by = f.by?.trim()
  return rows.map((r) => ({
    id: r.id, title: r.title, status: r.status, account: r.account, version: r.version, created_by: r.created_by, updated_at: r.updated_at, path: articlePath(r.id),
    published_on: r.published_on, published_url: r.published_url,
    people: [...new Set([r.created_by, ...(r.authors ? r.authors.split('\n') : [])])],
  })).filter((a) => !by || a.people.includes(by))
}

/** 一篇的全部：文章、最新一版、排版设置 */
export function articleDetail(id: string) {
  const a = articleRow(id)
  const latest = latestVersion(id)
  const style = parseStyle(a.style)
  const account = findAccount(a.account)
  return { article: a, latest, style, styleName: describeStyle(style), account, path: articlePath(id) }
}

export interface TopicInput { title?: unknown; angle?: unknown; reason?: unknown; account?: string | null }
/** 记一个选题：同一个人、同一个账号下同名的（没放弃的）不重复记，回原来那篇 */
export function addTopic(input: TopicInput, opts: { by?: string; actor: Actor }): { article: ArticleRow; existed: boolean } {
  const title = String(input.title ?? '').replace(/\s+/g, ' ').trim()
  if (!title) throw new BadRequest('要写选题标题')
  if ([...title].length > 64) throw new BadRequest('标题最多 64 个字')
  const by = who(opts.by, opts.actor === '网页' ? '老板' : 'Codex')
  const account = input.account ?? null
  const hit = get<ArticleRow>(`SELECT * FROM gzh_articles WHERE title = :title AND created_by = :by AND status != '已放弃' AND account IS :account`, { title, by, account })
  if (hit) return { article: hit, existed: true }
  const id = uid('g').toLowerCase()
  const at = nowIso()
  const theme = findAccount(account)?.theme
  run(`INSERT INTO gzh_articles (id, title, angle, reason, status, account, style, created_by, created_at, updated_at)
       VALUES (:id, :title, :angle, :reason, '选题', :account, :style, :by, :at, :at)`, {
    id, title, angle: String(input.angle ?? '').trim().slice(0, 200) || null, reason: String(input.reason ?? '').trim().slice(0, 200) || null,
    account, style: theme ? serializeStyle({ theme }) : null, by, at,
  })
  logChange(opts.actor, 'gzh_article', id, 'create', `记了一个公众号选题《${title}》（${by}）`)
  return { article: articleRow(id), existed: false }
}

export interface SaveOpts { by?: string; actor: Actor; origin: string; note?: string }
/** 存一版：没给的字段沿用上一版；和上一版一模一样就不另存。选题状态的存了第一版变“写稿中” */
export function saveVersion(id: string, input: unknown, opts: SaveOpts): { version: number; draft: Draft; unchanged: boolean } {
  const a = articleRow(id)
  const prev = latestVersion(id)
  const base: Draft = prev?.draft ?? { ...EMPTY_DRAFT, title: a.title, digest: a.reason ?? '', author: findAccount(a.account)?.author ?? '' }
  const draft = normalizeDraft(input, base)
  const problems = draftProblems(draft)
  if (problems.length) throw new BadRequest(problems.map((p) => p.message).join('；'))
  if (prev && sameDraft(prev.draft, draft)) return { version: prev.version, draft, unchanged: true }
  const by = who(opts.by, opts.actor === '网页' ? '老板' : 'Codex')
  const version = (prev?.version ?? 0) + 1
  const at = nowIso()
  tx(() => {
    run(`INSERT INTO gzh_versions (id, article_id, version, title, digest, body, cover, author, sources, saved_by, origin, note, created_at)
         VALUES (:vid, :id, :version, :title, :digest, :body, :cover, :author, :sources, :by, :origin, :note, :at)`, {
      vid: uid('gv').toLowerCase(), id, version, title: draft.title, digest: draft.digest || null, body: draft.body, cover: draft.cover || null,
      author: draft.author || null, sources: JSON.stringify(draft.sources), by, origin: opts.origin, note: opts.note?.trim().slice(0, 200) || null, at,
    })
    run(`UPDATE gzh_articles SET title = :title, reason = COALESCE(:digest, reason), status = CASE status WHEN '选题' THEN '写稿中' ELSE status END, updated_at = :at WHERE id = :id`,
      { id, title: draft.title, digest: draft.digest || null, at })
  })
  logChange(opts.actor, 'gzh_article', id, 'update', `《${draft.title}》存成第 ${version} 版（${by}，${opts.origin}）`)
  return { version, draft, unchanged: false }
}

/** 恢复旧版：把那一版的内容存成新的一版（旧版都留着） */
export function restoreVersion(id: string, version: number, opts: { by?: string; actor: Actor }) {
  const r = get<VersionRow>('SELECT * FROM gzh_versions WHERE article_id = :id AND version = :version', { id, version })
  if (!r) throw new NotFound(`这篇没有第 ${version} 版`)
  return saveVersion(id, toVersion(r).draft, { ...opts, origin: '恢复旧版', note: `恢复第 ${version} 版` })
}

/** 换排版：记在这一篇上，不算稿件版本 */
export function setStyle(id: string, input: unknown, actor: Actor): StyleConfig {
  const a = articleRow(id)
  const style = normalizeStyle(input)
  run('UPDATE gzh_articles SET style = :style, updated_at = :at WHERE id = :id', { id, style: serializeStyle(style), at: nowIso() })
  logChange(actor, 'gzh_article', id, 'update', `《${a.title}》排版换成 ${describeStyle(style)}`)
  return style
}

export type StatusAction = 'finalize' | 'reopen' | 'publish' | 'unpublish' | 'abandon' | 'revive'
/** 哪个状态能做哪个动作、做完变成什么 */
const MOVES: Record<StatusAction, { from: Status[]; to: Status; label: string }> = {
  finalize: { from: ['写稿中'], to: '定稿', label: '定稿' },
  reopen: { from: ['定稿'], to: '写稿中', label: '回去改' },
  publish: { from: ['定稿'], to: '已发布', label: '标记已发布' },
  unpublish: { from: ['已发布'], to: '定稿', label: '撤回发布标记' },
  abandon: { from: ['选题', '写稿中', '定稿'], to: '已放弃', label: '放弃' },
  revive: { from: ['已放弃'], to: '选题', label: '恢复' },
}
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** 改状态：只给网页用（老板点）；发布可带日期和文章链接（只存不访问） */
export function moveStatus(id: string, action: string, extra: { published_on?: unknown; published_url?: unknown; today: string }): ArticleRow {
  const move = MOVES[action as StatusAction]
  if (!move) throw new BadRequest('不认识这个操作')
  const a = articleRow(id)
  if (!move.from.includes(a.status)) throw new BadRequest(`“${a.status}”的文章不能${move.label}`)
  // 放弃后恢复：有稿子的回到写稿中，没稿子的回到选题
  const to: Status = action === 'revive' && latestVersion(id) ? '写稿中' : move.to
  let on: string | null = a.published_on
  let url: string | null = a.published_url
  if (action === 'publish') {
    const day = String(extra.published_on ?? '').trim() || extra.today
    if (!DAY.test(day)) throw new BadRequest('发布日期写成 2026-12-08 这样')
    const link = String(extra.published_url ?? '').trim()
    if (link && !/^https:\/\/mp\.weixin\.qq\.com\/[^\s"'<>]*$/i.test(link)) throw new BadRequest('文章链接要是 https://mp.weixin.qq.com/ 开头的')
    on = day; url = link || null
  }
  if (action === 'unpublish') { on = null; url = null }
  run('UPDATE gzh_articles SET status = :to, published_on = :on, published_url = :url, updated_at = :at WHERE id = :id', { id, to, on, url, at: nowIso() })
  logChange('网页', 'gzh_article', id, 'update', `《${a.title}》${move.label}${action === 'publish' ? `（${on}）` : ''}`)
  return articleRow(id)
}

/** 今日概况里的一段要的数 */
export function counts(): Record<Status, number> {
  const rows = all<{ status: Status; n: number }>('SELECT status, COUNT(*) AS n FROM gzh_articles GROUP BY status')
  const out = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  for (const r of rows) out[r.status] = r.n
  return out
}

export function setKbPath(id: string, path: string): void {
  run('UPDATE gzh_articles SET kb_path = :path WHERE id = :id', { id, path })
}
