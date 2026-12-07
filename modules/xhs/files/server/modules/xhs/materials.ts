// 创作资料：写小红书时 AI 该读知识库里的哪几份，按用途分组（人设与定位、风格与口吻、写法、样本、不能碰的、产品事实）。归属：小红书内容模块。
// 找法（2026-12-08）：
//   ① 知识库登记里的“创作资料”表（用途 | 文件或文件夹 | 用于 | 确认），由老板知识库登记，工作台只读；有这张表就只照它；
//   ② 还没有这张表：按文件开头的“类型”“平台/适用”和文件名找（说话方式、边界、改稿记录、类型是方法/做法/判断样本/话术、登记的小红书稿件文件夹）；
//   ③ 老结构的库（03-生意/品牌与口吻.md 那套）照旧位置兜底，老库不坏。
// 账号档案（位置表里登记的“小红书账号”）总是算“人设与定位”。读文件一律走 canReadKbPath：设成“不读”的不读。
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../../db.ts'
import { kbRegistration, canReadKbPath, readKbTextFile, readKb, kbTree } from '../../services/kb.ts'
import { splitFrontmatter, type FrontMeta } from '../../../shared/frontmatter.ts'
import { readPositions } from '../../../scripts/kb-check.mjs'
import { listAccounts, type Account } from './accounts.ts'

/** 常见用途（只是默认叫法，登记里写别的用途也照样分组显示） */
export const USES = ['人设与定位', '风格与口吻', '写法', '样本', '不能碰的', '产品事实'] as const
const NOTE: Record<string, string> = {
  人设与定位: '账号是谁、写给谁看', 风格与口吻: '怎么说话、用哪些词', 写法: '怎么写、改稿时为什么那么改',
  样本: '发过的稿，照这个水平写', 不能碰的: '不能说、不能放的东西', 产品事实: '价格、规格只用这里有的',
}
/** 某个用途一份都没有时，可以对 Codex 说的话（由老板知识库去整理、登记） */
const SAY: Record<string, string> = {
  人设与定位: '帮我登记一个小红书账号：定位、写给谁看、人设、风格、不碰什么',
  风格与口吻: '把我平时说话的方式整理一份，登记成我小红书的风格与口吻',
  写法: '把我改过的稿和为什么这么改整理一份，登记成我小红书的写法',
  样本: '把我发过的几篇小红书登记成样本',
  不能碰的: '把哪些话不能说、哪些东西不能放整理一份，登记成我小红书不能碰的',
  产品事实: '把产品和价格那份登记成我小红书的产品事实',
}
export const sayFor = (use: string) => SAY[use] ?? `把这份登记成我小红书的${use}`

export type MaterialFile = { path: string; source: '登记' | '账号档案' | '自动找到' | '旧位置'; confirm?: string }
export type MaterialGroup = { use: string; note: string; say: string; files: MaterialFile[] }
export type Materials = { account: Account | null; registered: boolean; groups: MaterialGroup[] }

const FOLDER_LIMIT = 8
const SAMPLE_LIMIT = 6
const LEGACY: [string, string | (() => string[])][] = [
  ['人设与定位', '11-内容与作品/小红书账号定位.md'],
  ['风格与口吻', '03-生意/品牌与口吻.md'],
  ['写法', '05-方法与判断/小红书内容/README.md'],
  ['写法', () => mdIn('05-方法与判断/小红书内容', 99)],
  ['写法', () => mdIn('11-内容与作品/规律', 99)],
  ['样本', '11-内容与作品/作品索引.md'],
  ['产品事实', '03-生意/产品与服务/零售商品清单.md'],
  ['产品事实', '06-项目/秋冬新品围炉白茶上市.md'],
]

const okRel = (p: string) => !!p && !p.startsWith('/') && p.split('/').every((s) => s && s !== '..' && !s.startsWith('.'))
const readable = (rel: string) => okRel(rel) && existsSync(join(ROOT, rel)) && canReadKbPath(join(ROOT, rel))
const isDir = (rel: string) => { try { return statSync(join(ROOT, rel)).isDirectory() } catch { return false } }

/** 文件夹里的 .md（不含 README），按文件名倒序（带日期的新的在前） */
function mdIn(dir: string, limit = FOLDER_LIMIT): string[] {
  if (!readable(dir) || !isDir(dir)) return []
  return readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('.'))
    .sort((a, b) => b.localeCompare(a, 'zh')).map((f) => `${dir}/${f}`).filter(readable).slice(0, limit)
}

/** 表格里的“文件或文件夹”：去掉反引号、[[双链]]、[文字](链接)；只写文件名的双链按知识库里唯一的同名文件补全 */
export function cellPath(cell: string): string {
  let v = cell.trim().replace(/^`|`$/g, '')
  const wiki = v.match(/^\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/)
  const link = v.match(/^\[[^\]]*\]\(([^)]+)\)$/)
  if (wiki) v = wiki[1]
  else if (link) { try { v = decodeURIComponent(link[1]) } catch { v = link[1] } }
  v = v.trim().replace(/\\/g, '/').replace(/^\.?\/+/, '').replace(/\/+$/, '')
  if (!v) return ''
  if (readable(v)) return v
  if (!v.endsWith('.md') && readable(`${v}.md`)) return `${v}.md`
  try { const hit = readKb(v.endsWith('.md') ? v : `${v}.md`).path; return readable(hit) ? hit : '' } catch { return '' }
}

/** “用于”这一格：空着都用；写了小红书、全部，或写了这个账号名，就算 */
export function appliesTo(cell: string, account: string | null, accounts: string[]): boolean {
  const tokens = cell.split(/[、,，;；/]/).map((x) => x.trim()).filter(Boolean)
  if (!tokens.length) return true
  return tokens.some((t) => ['小红书', '全部', '都用', '所有'].includes(t) || (account ? t === account : accounts.includes(t)))
}

type Row = { use: string; place: string; for: string; confirm: string }
/** 登记里的“创作资料”表；没有这一节返回 null */
export function registeredRows(text: string): Row[] | null {
  const section = text.match(/^##\s*创作资料[^\n]*\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m)?.[1]
  if (section === undefined) return null
  const lines = section.split(/\r?\n/).filter((l) => /^\s*\|/.test(l))
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim())
  const head = lines[0] ? cells(lines[0]) : []
  const col = (re: RegExp, fallback: number) => { const i = head.findIndex((h) => re.test(h)); return i >= 0 ? i : fallback }
  const iUse = col(/用途/, 0), iPlace = col(/文件|文件夹|位置/, 1), iFor = col(/用于|适用/, 2), iConfirm = col(/确认/, 3)
  return lines.slice(1).filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l)).map(cells)
    .map((c) => ({ use: c[iUse] ?? '', place: c[iPlace] ?? '', for: c[iFor] ?? '', confirm: c[iConfirm] ?? '' }))
    .filter((r) => r.use && r.place && !/^(不用|停用|作废)$/.test(r.confirm))
}

const metaOf = (meta: FrontMeta[], k: string) => {
  const m = meta.find((x) => x.key === k)
  return m ? [m.value, ...m.list].join('、').replace(/["']/g, '').trim() : ''
}
const CONTENT = /内容|小红书|写|文案|笔记|稿|口吻/

/** 没有登记表时，按开头的“类型”“平台/适用”和文件名认用途；认不出返回 null */
export function classify(path: string, meta: FrontMeta[]): string | null {
  const name = path.split('/').pop()!.replace(/\.md$/, '')
  const type = metaOf(meta, '类型')
  const scope = `${metaOf(meta, '平台')}、${metaOf(meta, '适用')}`
  if (/[^、\s]/.test(scope) && !/小红书|通用|全部|所有/.test(scope)) return null // 写明是别的平台的
  if (type === '账号') return null // 账号档案另外按登记的位置读
  if (type === '说话方式' || /^(说话方式|品牌与口吻|口吻)$/.test(name)) return '风格与口吻'
  if (type === '边界' || /^(边界|不能说的话)$/.test(name)) return '不能碰的'
  if (/改稿记录/.test(name)) return '写法'
  if (/^(方法|做法|判断样本|话术|写法)$/.test(type) && CONTENT.test(`${name}${metaOf(meta, '工作')}${metaOf(meta, '适用')}${metaOf(meta, '名称')}`)) return '写法'
  if (/^(产品|商品)$/.test(type)) return '产品事实'
  return null
}

/** 位置表里登记的某一样（readPositions 只认底座自己的几样，小红书稿件这类模块的要自己读） */
function positionOf(text: string, what: string): string | undefined {
  const row = text.split(/\r?\n/).find((l) => new RegExp(`^\\|\\s*${what}\\s*\\|`).test(l))
  const v = row?.split('|')[2]?.trim().replace(/`/g, '').replace(/^\/+|\/+$/g, '')
  return v && okRel(v) ? v : undefined
}

type Node = { path: string; type: 'file' | 'dir'; children?: Node[] }
function flatten(nodes: Node[], out: string[] = []): string[] {
  for (const n of nodes) n.type === 'file' ? out.push(n.path) : flatten(n.children ?? [], out)
  return out
}

/** 登记的“小红书稿件”文件夹里最新的几篇（排除写明是别的平台的） */
function samples(folder: string | undefined): string[] {
  if (!folder) return []
  return mdIn(folder, 40).filter((p) => {
    const { meta } = splitFrontmatter(readKbTextFile(join(ROOT, p)))
    const plat = `${metaOf(meta, '平台')}${metaOf(meta, '类型')}`
    return !plat || /小红书/.test(plat)
  }).slice(0, SAMPLE_LIMIT)
}

function scanned(skip: string[]): [string, string][] {
  const out: [string, string][] = []
  for (const p of flatten(kbTree() as Node[])) {
    if (!p.includes('/') || skip.some((s) => p === s || p.startsWith(`${s}/`)) || p.endsWith('/README.md')) continue
    let meta: FrontMeta[] = []
    try { meta = splitFrontmatter(readKbTextFile(join(ROOT, p)).slice(0, 4000)).meta } catch { continue }
    const use = classify(p, meta)
    if (use) out.push([use, p])
  }
  return out
}

/** 这次写稿该读哪些：account 是这一篇挂的账号（没挂、只登记了一个账号就用它） */
export function creationMaterials(accountName: string | null): Materials {
  const accounts = listAccounts()
  const account = (accountName ? accounts.find((a) => a.name === accountName) : accounts.length === 1 ? accounts[0] : null) ?? null
  const text = kbRegistration().text
  const rows = registeredRows(text)
  const registered = !!rows?.length
  const groups = new Map<string, MaterialFile[]>(USES.map((u) => [u, []]))
  const add = (use: string, path: string, source: MaterialFile['source'], confirm?: string) => {
    if (!readable(path) || [...groups.values()].some((fs) => fs.some((f) => f.path === path))) return
    if (!groups.has(use)) groups.set(use, [])
    groups.get(use)!.push({ path, source, ...(confirm ? { confirm } : {}) })
  }
  // 账号档案：这一篇的账号；分不清是哪个账号时列出全部在用的
  for (const a of account ? [account] : accounts) add('人设与定位', a.path, '账号档案')
  if (registered) {
    for (const r of rows!) {
      if (!appliesTo(r.for, account?.name ?? null, accounts.map((a) => a.name))) continue
      const p = cellPath(r.place)
      if (!p) continue
      for (const f of isDir(p) ? mdIn(p, r.use === '样本' ? SAMPLE_LIMIT : FOLDER_LIMIT) : [p]) add(r.use, f, '登记', r.confirm || undefined)
    }
  } else {
    for (const [use, p] of found(text)) add(use, p, '自动找到')
    for (const [use, item] of LEGACY) for (const p of typeof item === 'string' ? [item] : item()) add(use, p, '旧位置')
  }
  return {
    account, registered,
    groups: [...groups.entries()].map(([use, files]) => ({ use, note: NOTE[use] ?? '', say: sayFor(use), files })),
  }
}

/** 兜底规则能认出来的文件（不读登记表）：开头写了类型 / 文件名像的，加登记的小红书稿件文件夹里最新几篇 */
function found(text: string): [string, string][] {
  const pos = readPositions(text, ROOT) as Record<string, string>
  const skip = ['工作台', pos['原件'] ?? '99-原始材料', pos['收件箱'], pos['助理'] ?? '助理', pos['报告'], positionOf(text, '小红书账号')].filter((x): x is string => !!x)
  return [...scanned(skip), ...samples(positionOf(text, '小红书稿件')).map((p): [string, string] => ['样本', p])]
}

// ───────────────────────────── 两种提示（2026-12-08，课程总控转 A梦 定）：工作台只提示、给一句话，不直接写登记表

export type Candidate = { use: string; path: string }
/** 有登记表时：兜底规则认得出、但表里没有的文件（老板点过“不用”的不再提示）。没有登记表时本来就全用上了，不提示 */
export function unregistered(m: Materials, dismissed: string[]): Candidate[] {
  if (!m.registered) return []
  const listed = new Set(m.groups.flatMap((g) => g.files.map((f) => f.path)))
  const seen = new Set<string>()
  return found(kbRegistration().text).filter(([, p]) => readable(p) && !listed.has(p) && !dismissed.includes(p) && !seen.has(p) && !!seen.add(p))
    .map(([use, path]) => ({ use, path }))
}

/** 改稿记录里积了多少条新修改，才提示“要不要让助理更新写法” */
export const STALE_EDITS = 5
const DATE = /(\d{4}-\d{2}-\d{2})/
/** 文件开头的“更新”日期（没有就 null） */
function updatedOf(path: string): string | null {
  try { return metaOf(splitFrontmatter(readKbTextFile(join(ROOT, path)).slice(0, 4000)).meta, '更新').match(DATE)?.[1] ?? null } catch { return null }
}
/** 改稿记录里每一条的日期：“## 改稿 3｜2026-12-05｜…”或“## 2026-12-05 …”这种标题；“已确认的写法（12-09 语音里确认）”这类不算一条 */
export function editDates(text: string): string[] {
  return [...text.matchAll(/^#{2,3}[ \t]*(?:[^\n]*?[｜|][ \t]*)?(\d{4}-\d{2}-\d{2})(?=[ \t]*(?:[｜|]|$)|[ \t])/gm)].map((x) => x[1])
}
/** 账号档案、风格与口吻最近一次“更新”之后，改稿记录里新加了几条；读不到日期或没有改稿记录返回 null（不猜） */
export function staleEdits(m: Materials): { count: number; since: string; records: string[] } | null {
  const base = m.groups.filter((g) => g.use === '人设与定位' || g.use === '风格与口吻')
    .flatMap((g) => g.files.map((f) => updatedOf(f.path))).filter((d): d is string => !!d).sort().pop()
  const records = m.groups.flatMap((g) => g.files).map((f) => f.path).filter((p) => /改稿记录/.test(p.split('/').pop()!))
  if (!base || !records.length) return null
  let count = 0
  for (const p of records) { try { count += editDates(readKbTextFile(join(ROOT, p))).filter((d) => d > base).length } catch { /* 读不了就不算 */ } }
  return count >= STALE_EDITS ? { count, since: base, records } : null
}

/** 提示词里“这次该读的资料”：按用途分段，只列真找到的文件 */
export function materialsPrompt(m: Materials): string {
  const a = m.account
  const lines = m.groups.map((g) => {
    if (!g.files.length) return `- ${g.use}：还没有${g.use === '产品事实' ? '（写到价格、规格、上新就写【待补：××】）' : ''}`
    const hint = g.use === '样本' ? '（挑 1—2 篇最像的看）' : ''
    return `- ${g.use}${hint}：${g.files.map((f) => f.path).join('、')}`
  })
  return [
    `【这次该读的资料】（工作台按知识库登记找到的，路径相对知识库根目录）`,
    ...lines,
    '人设与定位、风格与口吻、不能碰的、写法每次都读；样本挑最像的 1—2 篇；写到具体产品、价格再读产品事实。上面没列的文件不用去找。',
    a ? `【账号】${a.name}｜定位：${a.positioning || '—'}｜写给谁看：${a.audience || '—'}｜人设：${a.persona || '—'}｜风格：${a.style || '—'}｜不碰：${a.avoid.join('、') || '—'}` : '',
  ].filter(Boolean).join('\n')
}
