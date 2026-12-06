// 角色文件的几个数（约定 v0.4 第 5.3、5.5 节；人设主档不限行数，记忆仍按条归并）。只算数，不读文件；传进来的是去掉开头属性以后的正文。
import { headingKey, sections, str, type MetaValue } from './text.ts'

/** 旧格式 角色.md 正文不超过 50 行（从 20 行起步）：写长了，后面的它可能读不到 */
export const CARD_MAX_LINES = 50
/** 记忆.md 超过 60 行，总助提议归并 */
export const MEMORY_MAX_LINES = 60

const lines = (body: string) => body.split(/\r?\n/).filter((l) => l.trim() !== '')

/** 正文行数：空行不算，小节标题算 */
export function cardLines(body: string): number {
  return lines(body).length
}

export type MemoryStats = { lines: number; entries: number; undated: number; first: string; last: string }

/** 每条记忆写成 `- 2026-11-24｜规矩；原因`。数行数、条数、没带日期的条数，和最早、最近一条的日期 */
export function memoryStats(body: string): MemoryStats {
  const all = lines(body)
  const items = all.filter((l) => /^\s*[-*]\s+\S/.test(l))
  const dates = items
    .map((l) => l.match(/^\s*[-*]\s+(\d{4}-\d{2}-\d{2})\s*[｜|]/)?.[1])
    .filter((d): d is string => !!d)
    .sort()
  return { lines: all.length, entries: items.length, undated: items.length - dates.length, first: dates[0] ?? '', last: dates.at(-1) ?? '' }
}

// ── 角色文件写得对不对（P1-5，2026-12-06 按“老板助理团”0.15.5 的《角色文件写法.md》和 scripts/check-assistant.mjs 重分）：
// problems 是标准里必需、缺了要改的；hints 只是提醒，不算进“N 处要改”。
// 标题按 headingKey 认：空格、标点不同也算写了；哪里都不查顺序。

export type RoleCheck = { problems: string[]; hints: string[]; lines?: number; entries?: number; undated?: number; first?: string; last?: string }

/** 《角色文件写法》“IDENTITY.md”：正文三节，标题一字不改（工作台按这三个标题认）。必需 */
export const IDENTITY_SECTIONS = ['我是谁', '我怎么称呼你', '我管什么，不管什么']
/** 《角色文件写法》“SOUL.md”九个标题，一个都不能少（验收脚本 SOUL_HEADINGS）。必需 */
export const SOUL_SECTIONS = ['我怎么想', '我怎么说话', '我会说的，和我绝不说的', '什么时候我会反对你', '每次开始先读什么', '我能自己做的', '要先问你的', '我不做的', '定期要做的']
/** 旧格式合伙人多的两节（新格式的“专业或思路来源”“边界”“我眼里的老板”可有可无，不报） */
const PARTNER_SECTIONS = ['专业或思路来源', '边界']
/** 旧格式（v0.4 的中文三份）照旧：整份都要改成新格式 */
const OLD_CARD = ['我是谁', '我管什么，不管什么', '我怎么想', '我怎么说话', '我会说的，和我绝不说的', '什么时候我会反对你']
const OLD_RULES = ['每次开始先读什么', '我能自己做的', '要先问你的', '我不做的', '定期要做的']
const AGAINST = '什么时候我会反对你'
/** 开头“角色”这一项的写法：内容助理写“内容助理”“内容”都认 */
const KIND_WORDS: Record<string, string[]> = { 总助: ['总助'], 内容: ['内容', '内容助理'], 分身: ['分身'], 合伙人: ['合伙人'] }

export const missingSections = (body: string, want: string[]) => { const have = sections(body).map((x) => headingKey(x.title)); return want.filter((t) => !have.includes(headingKey(t))) }

/** 一份角色文件（去掉开头属性的正文 + 开头属性）。kind 是文件夹名前半段 */
export function checkRoleFile(kind: string, name: string, body: string, meta: Record<string, MetaValue>): RoleCheck {
  const problems: string[] = []
  const hints: string[] = []
  const needAgainst = kind === '分身' || kind === '合伙人'
  const against = sections(body).find((x) => headingKey(x.title) === headingKey(AGAINST))
  const lacking = (want: string[], to: string[], say = '缺小节：') => { const m = missingSections(body, want); if (m.length) to.push(`${say}${m.join('、')}`) }
  if (name === 'IDENTITY' || name === '角色') {
    if (str(meta['类型']) !== '角色') (name === 'IDENTITY' ? hints : problems).push('开头的“类型”要写“角色”')
    const said = str(meta['角色'])
    if (said && KIND_WORDS[kind] && !KIND_WORDS[kind].includes(said)) problems.push(`开头的“角色”写的是“${said}”，文件夹是${kind === '内容' ? '内容助理' : kind}`)
  }
  if (name === 'IDENTITY') { lacking(IDENTITY_SECTIONS, problems); return { problems, hints } }
  if (name === 'SOUL') {
    const n = cardLines(body)
    lacking(SOUL_SECTIONS, problems)
    if (needAgainst && against && !against.text.trim()) problems.push('“什么时候我会反对你”分身和合伙人要写')
    return { lines: n, problems, hints }
  }
  if (name === '角色') {
    const n = cardLines(body)
    if (n > CARD_MAX_LINES) problems.push(`太长了（正文 ${n} 行，约定不超过 ${CARD_MAX_LINES} 行），后面的它可能读不到`)
    lacking([...OLD_CARD, ...(kind === '合伙人' ? PARTNER_SECTIONS : [])], problems)
    if (needAgainst && against && !against.text.trim()) problems.push('“什么时候我会反对你”分身和合伙人要写')
    return { lines: n, problems, hints }
  }
  if (name === '规矩') { lacking(OLD_RULES, problems); return { problems, hints } }
  if (name === '底稿') return { lines: cardLines(body), problems, hints }
  // MEMORY、记忆：标准只说“一行一条，带日期和原因”，验收脚本不查：没带日期、太长都只提醒
  const m = memoryStats(body)
  if (m.undated) hints.push(`${m.undated} 条没带日期（要写成“- 2026-11-24｜规矩；原因”）`)
  if (m.lines > MEMORY_MAX_LINES) hints.push(`已经 ${m.lines} 行，超过 ${MEMORY_MAX_LINES} 行了，该让总助提议归并`)
  return { ...m, problems, hints }
}
