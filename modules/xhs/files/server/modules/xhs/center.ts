// 开始页列出全部在写的，并带最近作者。
import { readKbTextFile as readFileSync, canReadKbPath } from '../../services/kb.ts'
// 内容中心的“今天”页和创作页要的汇总：今天发哪篇、本周排期、今日选题、数据提醒、开写的起点、AI 手上有什么。归属：小红书内容模块。
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { all, get, run, nowIso, ROOT } from '../../db.ts'
import { today, addDays, isoWeek } from '../../services/common.ts'
import { listPieces, pieceDetail } from './pieces.ts'
import { reminders, statsThrough, noteRows } from './stats.ts'
import { jobs } from './topics.ts'
import { creationMaterials, unregistered, staleEdits } from './materials.ts'
import { moduleHooks } from '../../module-hooks.ts'
import { moduleSetting } from '../../services/identity.ts'
import { listAccounts } from './accounts.ts'
import { selectedSkills, writingSkills, skillRoots, skillView, legacySkill, LEGACY_SKILL } from './skills.ts'

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const weekday = (d: string) => WEEK[new Date(`${d}T00:00:00`).getDay()]

function account() {
  const a = get<{ name: string; red_id: string | null; followers: number; likes_saves: number | null; owner: string | null }>('SELECT name, red_id, followers, likes_saves, owner FROM xhs_account LIMIT 1')
  const series = all<{ date: string; followers: number }>('SELECT date, followers FROM xhs_followers_daily ORDER BY date')
  const last = series.at(-1), weekAgo = series.at(-8)
  return { ...a, followers: last?.followers ?? a?.followers ?? null, followers_7d: last && weekAgo ? last.followers - weekAgo.followers : null, through: statsThrough() }
}

export function centerToday() {
  const t = today()
  const pieces = listPieces()
  const live = pieces.filter((p) => p.status !== '已放弃')
  const todays = live.filter((p) => (p.scheduled_date === t && p.status !== '已发布') || p.published_at?.slice(0, 10) === t)
  const main = todays.sort((a, b) => (a.scheduled_time ?? '').localeCompare(b.scheduled_time ?? ''))[0] ?? null
  const fallback = main ? null : live.find((p) => p.status === '待发布') ?? live.find((p) => p.status === '写稿中') ?? null
  const w = isoWeek(t)
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(w.start, i)
    return {
      date: d, weekday: weekday(d), is_today: d === t,
      items: live.filter((p) => (p.status === '已发布' ? p.published_at?.slice(0, 10) : p.scheduled_date) === d)
        .map((p) => ({ id: p.id, title: p.draft?.title ?? p.title, status: p.status, time: p.status === '已发布' ? p.published_at?.slice(11, 16) ?? null : p.scheduled_time, pillar_name: p.pillar_name })),
    }
  })
  const counts = Object.fromEntries(['灵感池', '已选', '写稿中', '待发布'].map((s) => [s, pieces.filter((p) => p.status === s).length]))
  return {
    date: t, weekday: weekday(t), account: account(),
    main: main ? pieceDetail(main.id) : null, fallback,
    week: { key: w.key, from: w.start, to: w.end, days: week },
    topics: todayTopics(pieces, t),
    reminders: reminders(), counts,
  }
}

/** 今日选题：哪一次“出选题”写的就归哪一组（早上的定时任务、现场点的“再出几个”），刚出的那组放最上面。
 *  复盘建议、自己记的选题不算（它们没有出选题任务）。 */
function todayTopics(pieces: ReturnType<typeof listPieces>, t: string) {
  const date = get<{ d: string | null }>('SELECT MAX(topic_date) AS d FROM xhs_pieces WHERE topic_date <= :t AND job_id IS NOT NULL', { t })?.d ?? t
  const items = pieces.filter((p) => p.topic_date === date && p.job_id).sort((a, b) => a.sort - b.sort)
  const all = jobs('出选题')
  const nowMs = Date.parse(nowIso())
  const groups = [...new Set(items.map((p) => p.job_id!))].map((id) => {
    const job = all.find((j) => j.id === id) ?? null
    const fresh = !!job?.finished_at && job.origin !== '示例' && nowMs - Date.parse(job.finished_at) < 60 * 60_000
    return { job, fresh, items: items.filter((p) => p.job_id === id) }
  }).sort((a, b) => (b.job?.started_at ?? '').localeCompare(a.job?.started_at ?? ''))
  return { date, items, groups, warns: items.filter((p) => p.warn && p.status === '灵感池').length, running: all.find((j) => j.status === 'running') ?? null }
}

/** 创作开始页：最近在写的、四个起点各自的候选（今天的选题、旧笔记、一款茶、对标笔记） */
export function starts() {
  const t = today()
  const pieces = listPieces()
  const recent = all<{ piece_id: string; author: string | null }>(`SELECT piece_id, author FROM xhs_versions v
    WHERE version = (SELECT MAX(version) FROM xhs_versions WHERE piece_id = v.piece_id)`)
  const notes = noteRows().filter((n) => n.organic).sort((a, b) => b.organic!.saves - a.organic!.saves).slice(0, 12)
  const teas = productList()
  const bench = all('SELECT * FROM xhs_benchmarks ORDER BY saved_at DESC')
  return {
    recent: pieces.filter(p => ['写稿中', '待发布'].includes(p.status)).map(p => ({ ...p, last_at: p.updated_at, writer: recent.find(v => v.piece_id === p.id)?.author || p.created_by })).sort((a, b) => b.last_at.localeCompare(a.last_at)),
    topics: pieces.filter((p) => p.status === '灵感池' && p.topic_date && p.topic_date >= addDays(t, -2)).sort((a, b) => (b.topic_date ?? '').localeCompare(a.topic_date ?? '') || a.sort - b.sort).slice(0, 12),
    notes: notes.map((n) => ({ id: n.id, piece_id: n.piece_id, title: n.title, date: n.date, pillar_name: n.pillar_name, saves: n.organic!.saves, reads: n.organic!.reads, cover_text: n.cover_text, cover: n.cover, pages: n.pages })),
    teas, benchmarks: bench,
  }
}

/** 零售商品清单里的 12 款（一款茶开始写时选）；还没上线的标出来 */
export function productList() {
  const rel = '03-生意/产品与服务/零售商品清单.md'
  const md = existsSync(join(ROOT, rel)) && canReadKbPath(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), 'utf8') : ''
  const out: { name: string; kind: string; spec: string; price: string; status: string; note: string; secret: boolean }[] = []
  for (const line of md.split('\n')) {
    const c = line.split('|').map((s) => s.trim())
    if (c.length < 9 || !/\d/.test(c[4] ?? '') || c[1] === '商品') continue
    out.push({ name: c[1].replace(/\*/g, ''), kind: c[2], spec: c[3], price: c[4], status: c[6], note: c[7].replace(/\*/g, ''), secret: /待上线|保密/.test(line) })
  }
  return out
}

/** “AI 手上有什么”：这次 Codex 会读的资料，按用途分组（都能点开读原文）；account 是这一篇挂的账号 */
export function aiKit(account: string | null = null) {
  const m = creationMaterials(account)
  const lastReview = get<{ week: string; date_from: string; date_to: string; written_by: string }>('SELECT week, date_from, date_to, written_by FROM xhs_reviews ORDER BY week DESC LIMIT 1')
  const skills = selectedSkills(m.account?.skills ?? null)
  return {
    account: m.account ? { name: m.account.name, path: m.account.path, skills: m.account.skills } : null,
    accounts: listAccounts().map((a) => a.name),
    registered: m.registered,
    groups: m.groups,
    candidates: unregistered(m, dismissedMaterials()),
    stale: staleEdits(m),
    helper: contentHelper(),
    skills: skills.map(skillView),
    legacy_skill: skills.length === 1 && m.account?.skills == null && legacySkill() ? LEGACY_SKILL : null,
    say_add: '把这份登记成我小红书的写法',
    data_note: `近 60 天 ${noteRows().length} 篇笔记的数据（截至 ${statsThrough() ?? '—'}，工作台算好附在提示词里）`,
    last_review: lastReview ? `${Number(lastReview.date_from.slice(5, 7))}/${Number(lastReview.date_from.slice(8, 10))}—${Number(lastReview.date_to.slice(5, 7))}/${Number(lastReview.date_to.slice(8, 10))} 的复盘（${lastReview.written_by}写）` : null,
  }
}

/** “还没有”“发现没登记的”这些话对谁说：装了个人助理、有职责是内容的助理就对它说；没有就对 Codex 说（由老板知识库登记） */
function contentHelper(): { name: string } | null {
  for (const h of moduleHooks()) {
    try {
      const p = (h.hooks.assistantPersonas?.() ?? []).find((x) => /内容/.test(x.duty ?? ''))
      if (p) return { name: p.name }
    } catch { /* 这个模块读不出来就当没有 */ }
  }
  return null
}

// 老板在“发现没登记的”里点过“不用”的文件：记在设置里，不再提示（只是不提示，不改登记表）
const DISMISSED = 'xhs_material_dismissed'
export function dismissedMaterials(): string[] {
  try { const v = JSON.parse(moduleSetting(DISMISSED) || '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
}
export function dismissMaterial(path: string): { dismissed: string[] } {
  const next = [...new Set([...dismissedMaterials(), path])].slice(-500)
  run('INSERT INTO settings (key, value) VALUES (:key, :value) ON CONFLICT(key) DO UPDATE SET value = :value', { key: DISMISSED, value: JSON.stringify(next) })
  return { dismissed: next }
}

/** 创作页“写法”：本机能发现的、和小红书 / 内容创作有关的 Skill（只列名称和说明） */
export function skillChoices() {
  return { roots: skillRoots().map((r) => r.where), list: writingSkills().map(skillView) }
}

export function skillText() {
  const p = join(ROOT, LEGACY_SKILL)
  return { path: LEGACY_SKILL, body: existsSync(p) ? readFileSync(p, 'utf8') : '' }
}
