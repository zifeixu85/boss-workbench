import { readKbTextFile as readFileSync, canReadKbPath } from '../../services/kb.ts'
// 发布前检查的词表（本地规则，不用 AI）。归属：小红书内容模块。
// 查的词从知识库和工作台现拿（文件改了自动重读）：
//   ① 和写稿同一套找法（materials.ts：先“创作资料”表里用途是“不能碰的”“风格与口吻”的，没有表再按兜底规则，老库是 03-生意/品牌与口吻.md）：
//      “不能说的话”表（功效、极限词、贬低别家…）算红线；“不用“赋能、抓手”/ 不用：a、b”这样的句子，不能碰的算红线、风格与口吻算提醒；
//      账号档案“不碰”里引号括起来的词只查这个账号的稿子（提醒）
//   ② 工作台登记的所有客户（不分分组）的名字，和知识库客户档案开头写的别名（“不提客户的名字”）；名单是空的就标“没核验”，不说能发
//   ④ 账号文件开头“内部用词”配的词（如“AI”“知识库”），只查这个账号的稿子；没配不拦
//   ③ 03-生意/产品与服务/零售商品清单.md 里“待上线 / 上线前保密”的新品名字和上线日（找不到再看 06-项目）
// 怎么查（规格、AI 腔、后台字眼）在 shared/xhs-check.ts，网页和服务端共用。
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, all } from '../../db.ts'
import { today } from '../../services/common.ts'
import { runChecks, CLIENT_CATEGORY, INTERNAL_CATEGORY, type CheckRule, type CheckSource, type CheckResult } from '../../../shared/xhs-check.ts'
import { splitFrontmatter } from '../../../shared/frontmatter.ts'
import { listAccounts } from './accounts.ts'
import { creationMaterials } from './materials.ts'
import type { Draft } from './draft.ts'
import { identity } from '../../services/identity.ts'
import { storeClosure } from '../crm/closure.ts'

const VOICE = '03-生意/品牌与口吻.md'
const PRODUCTS = '03-生意/产品与服务/零售商品清单.md'
const PROJECT = '06-项目/秋冬新品围炉白茶上市.md'

let cache: { key: string; rules: CheckRule[]; sources: CheckSource[] } | null = null
const mtime = (rel: string) => { try { return statSync(join(ROOT, rel)).mtimeMs } catch { return 0 } }
const read = (rel: string) => { try { return readFileSync(join(ROOT, rel), 'utf8') } catch { return '' } }

type VoiceFile = { path: string; use: string }
/** 查哪几份：写稿读的“不能碰的”“风格与口吻”（账号档案另算）；都没有就看老位置 */
function voiceFiles(): VoiceFile[] {
  let out: VoiceFile[] = []
  try {
    out = creationMaterials(null).groups.filter((g) => g.use === '不能碰的' || g.use === '风格与口吻')
      .flatMap((g) => g.files.filter((f) => f.source !== '账号档案').map((f) => ({ path: f.path, use: g.use })))
  } catch { /* 读不出来就走老位置 */ }
  return out.length ? out : [{ path: VOICE, use: '风格与口吻' }]
}

const BAN = /(?:不用|不说|别用|别说|不要用|不要说|禁用)/
/** 文里“不用“赋能、抓手、闭环””“不用：a、b、c”这样的句子里列出来的词（太长的不算词） */
export function banWords(text: string): string[] {
  const out: string[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!BAN.test(line) || /^\s*\|/.test(line)) continue
    const quoted = [...line.matchAll(/[“"「]([^”"」]+)[”"」]/g)].map((m) => m[1])
    const listed = quoted.length ? [] : [line.split(new RegExp(`${BAN.source}[：:]`))[1] ?? '']
    for (const seg of [...quoted, ...listed]) {
      for (const w of seg.split(/[、，,；;/]/)) {
        const t = w.trim().replace(/[。.！!]+$/, '').replace(/这类词?$|之类$|等$/, '').trim()
        if (t && t.length <= 8 && !out.includes(t)) out.push(t)
      }
    }
  }
  return out
}

/** 一份文件里的词：“不能说的话”表 + “不用……”句子 */
function voiceRules(f: VoiceFile): CheckRule[] {
  const text = read(f.path)
  const table = tableRules(text)
  const seen = new Set(table.map((r) => r.word))
  const level = f.use === '不能碰的' ? 'block' as const : 'warn' as const
  const category = f.use === '不能碰的' ? '不能说的话' : '口吻'
  const words = banWords(text).filter((w) => !seen.has(w) && w !== '最' && w !== '第一')
  return [...table, ...words.map((word) => ({ word, category, level, suggest: `${kbBase(f.path)}里写了不用这个词，换成大白话` }))]
}
const kbBase = (p: string) => p.split('/').pop()!.replace(/\.md$/, '')

/** 账号档案“不碰”里引号括起来的词（“赋能、抓手、闭环”这类词）：只查这个账号的稿子 */
function accountRules(): CheckRule[] {
  try {
    return listAccounts().flatMap((a) => banWords(`不用${a.avoid.join('、')}`)
      .map((word) => ({ word, category: '账号不碰', level: 'warn' as const, account: a.name, suggest: `账号“${a.name}”的档案里写了不碰` })))
  } catch { return [] }
}

/** “不能说的话”表：| 类别 | 不说 | 换成 |；客户名字、新品名字两行的词从工作台和商品清单现取 */
function tableRules(text: string): CheckRule[] {
  const sec = text.split(/^##\s+不能说的话/m)[1]?.split(/^##\s/m)[0] ?? ''
  const out: CheckRule[] = []
  for (const line of sec.split('\n')) {
    const c = line.split('|').map((s) => s.trim())
    if (c.length < 4 || !c[1] || /^-+$/.test(c[1]) || c[1] === '类别' || /客户|新品/.test(c[1])) continue
    const [category, said, instead] = [c[1], c[2], c[3]]
    if (category.includes('贬低')) { out.push({ word: '别家', category, level: 'warn', suggest: instead, pattern: '别家|别人家的茶|某宝|某东' }); continue }
    for (const w of said.replace(/这类|等|之类/g, '').split(/[、，,；;]/).map((x) => x.trim()).filter((x) => x && x.length <= 8)) {
      // “最”“第一”太常见：“最近”“最烫的那一圈”“第一泡”“第一步”不算夸自己，只在像夸自己的时候（最好喝、最划算…）提醒
      if (w === '最') out.push({ word: w, category, level: 'warn', suggest: instead, pattern: '最(?:棒|佳|强|美|香|甜|划算|便宜|正宗|好喝|值得|全|专业|受欢迎|火|热门|优|高级|好(?!是|先|别|不|用|放|在|也|还|等))' })
      else if (w === '第一') out.push({ word: w, category, level: 'warn', suggest: instead, pattern: '第一(?![泡步天口批次张个篇周杯遍件种款样眼回页位])' })
      else out.push({ word: w, category, level: 'block', suggest: instead })
    }
  }
  return out
}

/** 客户档案开头的别名（列表，或“老张、张哥”一格写几个） */
function clientAliases(kbPath: string | null): string[] {
  if (!kbPath) return []
  try {
    const { meta } = splitFrontmatter(readFileSync(join(ROOT, kbPath), 'utf8'))
    return meta.filter((m) => ['别名', 'aliases', '别的叫法'].includes(m.key))
      .flatMap((m) => (m.list.length ? m.list : m.value.replace(/^\[|\]$/g, '').split(/[、,，]/)))
      .map((x) => x.trim().replace(/^["']|["']$/g, '').replace(/[（(][^）)]*[）)]/g, '').trim()).filter((x) => x.length >= 2)
  } catch { return [] }
}

/** 所有登记的客户（不分分组）：全名和别名算红线；去掉“科技 / 律师事务所 / 置业…”后的简称算提醒 */
function clientRules(): CheckRule[] {
  const SUFFIX = /(律师事务所|会计师事务所|建筑设计院|设计工作室|医疗器械|精品酒店|跨境电商|科技|置业|资本|瑜伽|财税|广告|物流|教育|建设|地产|医药|民宿|咖啡)$/
  const out: CheckRule[] = []
  const owner = identity().owner
  const seen = new Set<string>()
  const push = (rule: CheckRule) => { if (!seen.has(rule.word)) { seen.add(rule.word); out.push(rule) } }
  const suggest = `要讲案例就说“一位客户”“一家公司”，而且先问${owner}`
  for (const r of all<{ name: string; kb_path: string | null }>('SELECT name, kb_path FROM clients ORDER BY name')) {
    for (const word of [r.name, ...clientAliases(r.kb_path)]) push({ word, category: CLIENT_CATEGORY, level: 'block', suggest })
  }
  for (const r of out.filter((x) => x.level === 'block')) {
    const short = r.word.replace(SUFFIX, '')
    if (short !== r.word && short.length >= 2) push({ word: short, category: CLIENT_CATEGORY, level: 'warn', suggest: '看一下是不是在说这位客户' })
  }
  return out
}

/** 还没上线的新品：商品清单“待上线”那几行。名字整个出现算红线；名字里的词出现在标题、封面、图片、话题算红线，正文里算提醒；
 *  上线日的各种写法（11/5、11月5日、下周四……）也算红线。上线那天起都不再拦（知识库 05-方法与判断/小红书内容/新品预热不说名字.md） */
function launchRules(): CheckRule[] {
  const out: CheckRule[] = []
  const year = today().slice(0, 4)
  const add = (name: string, until?: string) => {
    out.push({ word: name, category: '新品名字', level: 'block', until, suggest: '上线前只说“秋冬新品”“一款新白茶”' })
    const part = name.match(/^[一-龥]{2}/)?.[0]
    if (part && name.length >= 4 && !['白茶', '岩茶', '乌龙'].includes(part)) {
      out.push({ word: part, category: '新品名字', level: 'warn', until, blockIn: ['标题', '封面', '图片', '话题'], replace: '冬天', suggest: `名字里的“${part}”也别出现在标题、封面、图片和话题里，连起来一看就猜到了；正文能不用就不用` })
    }
    if (until) out.push({ word: `${Number(until.slice(5, 7))}/${Number(until.slice(8, 10))}`, category: '新品上线日', level: 'block', until, relative: true, suggest: '上线日也别说，写“上线那天在这里说”' })
  }
  for (const line of read(PRODUCTS).split('\n')) {
    const c = line.split('|').map((s) => s.trim())
    if (c.length < 8 || !/待上线|上线前保密/.test(line)) continue
    const name = c[1].replace(/\*/g, '')
    const m = line.match(/(\d{1,2})\/(\d{1,2})\s*起/)
    if (name) add(name, m ? `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : undefined)
  }
  if (!out.length) {
    const md = read(PROJECT)
    const name = md.match(/新品[“"]([^”"]+)[”"]/)?.[1]
    const until = md.match(/截止:\s*(\d{4}-\d{2}-\d{2})/)?.[1]
    if (name) add(name, until)
  }
  return out
}

/** 账号文件开头“内部用词”配的词：只查这个账号的稿子 */
function internalRules(): CheckRule[] {
  try {
    return listAccounts().flatMap((a) => a.internal.map((word) => ({ word, category: INTERNAL_CATEGORY, level: 'block' as const, account: a.name, suggest: `账号“${a.name}”设了这个词不出现在发出去的稿子里` })))
  } catch { return [] }
}

/** 门店停业的日子（排期时提醒“品茶会、门店活动别排”）：按项目里程碑和日程算，不写死；没有就是 null。读的是大客户模块的同一套算法，只读 */
function storeClosed() {
  try { const c = storeClosure(); return c ? { from: c.from, to: c.to } : null } catch { return null }
}

/** 现在的词表（网页拿去边改边查；文件或客户变了自动重读） */
export function checkRules() {
  const clients = all<{ n: number; t: string | null }>('SELECT COUNT(*) AS n, MAX(updated_at) AS t FROM clients')[0]
  const internal = internalRules()
  const files = voiceFiles()
  const acc = accountRules()
  const key = [...files.map((f) => f.path), PRODUCTS, PROJECT].map(p => `${p}:${mtime(p)}:${canReadKbPath(join(ROOT, p))}`).join('|') + `|${clients?.n}:${clients?.t}|${JSON.stringify([...internal, ...acc].map((r) => [r.account, r.word]))}`
  if (cache?.key === key) return { rules: cache.rules, sources: cache.sources, today: today(), store_closed: storeClosed() }
  const per = files.map((f) => ({ f, rules: voiceRules(f) }))
  const seen = new Set<string>()
  const v = per.flatMap((x) => x.rules).filter((r) => !seen.has(r.word) && !!seen.add(r.word))
  const c = clientRules(), l = launchRules(), n = internal
  const launch = l.find((r) => r.category === '新品名字' && r.level === 'block')
  const a = acc.filter((r) => !seen.has(r.word)) // 和说话方式里重复的不再算
  cache = {
    key, rules: [...v, ...c, ...l, ...n, ...a],
    sources: [
      ...per.filter((x) => x.rules.length || x.f.path === VOICE).map((x) => ({ label: x.f.path === VOICE ? '品牌与口吻' : kbBase(x.f.path), path: x.f.path, count: x.rules.length, note: `${x.rules.length} 个词` })),
      ...(a.length ? [{ label: '账号档案的不碰', count: a.length, note: [...new Set(a.map((r) => r.word))].join('、') }] : []),
      { label: '客户名单', count: c.filter((r) => r.level === 'block').length, note: c.length ? `登记的客户和别名 ${c.filter((r) => r.level === 'block').length} 个` : '还没有登记客户，客户名字这一项没核验' },
      ...(n.length ? [{ label: '账号的内部用词', count: n.length, note: [...new Set(n.map((r) => r.word))].join('、') }] : []),
      { label: '零售商品清单', path: PRODUCTS, count: l.length, note: launch ? `待上线：${launch.word}${launch.until ? `，${Number(launch.until.slice(5, 7))}/${Number(launch.until.slice(8, 10))} 上线` : ''}` : '没有待上线的' },
    ],
  }
  return { rules: cache.rules, sources: cache.sources, today: today(), store_closed: storeClosed() }
}

export type { CheckResult }
export function checkDraft(d: Draft, publishOn?: string | null, account?: string | null): CheckResult {
  const { rules, sources } = checkRules()
  return runChecks(d, rules, sources, publishOn || today(), account)
}
