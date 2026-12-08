// 公众号写作的命令行（module.json 的 server.cli；写 gzh 就认 gzh 和 gzh- 开头的）。和网页走同一套规则，操作人记 Codex。
// 助理怎么用：Skill 的 references/助理用公众号写作.md。定稿、发布、放弃只在网页上由老板点，命令不改这几个状态。
// 不接微信公众号接口：没有上传草稿箱、发布、拉数据的命令。归属：公众号写作模块。
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import type { ModuleCli } from '../../module-types.ts'
import { localDate } from '../../db.ts'
import { now } from '../../clock.ts'
import { addTopic, articleDetail, articlePath, counts, listArticles, saveVersion, setStyle, STATUSES } from './articles.ts'
import { listAccounts, resolveAccount, saveAccount } from './accounts.ts'
import { syncWork } from './works.ts'
import { importFile, placeImage } from './assets.ts'
import { THEME_LIST, PALETTE_LIST, describeStyle, normalizeStyle, isThemeKey } from '../../../shared/gzh/theme-config.ts'
import { draftHints } from '../../../shared/gzh/draft.ts'

const HELP = `  gzh                                公众号：在写的、定稿待发的、最近动过的几篇
  gzh-articles [--q 关键词] [--status ${STATUSES.join('|')}] [--by 助理名字] [--account 公众号] [--json]
                                     列出、找到某一篇（最近动过的在前）：编号、账号、标题、状态、第几版、谁写的、网页地址
  gzh-article --id <文章编号> [--json] 读回这篇的最新一版（标题、摘要、正文、封面、作者、来源）和排版，接着改前先读
  gzh-accounts [--json]              公众号账号：知识库里登记的（名称、定位、写给谁看、人设、风格、不碰的东西、作者署名、默认排版）
  gzh-themes [--json]                排版样式（16 种）和摸鱼杂志版的色板（5 种）
  gzh-topic-add --title 标题 [--angle 角度] [--reason 一句说明] [--account 公众号] [--by 助理名字]
                                     记一个选题（同一个人同一个账号下同名的不重复记，回原编号）。回编号和打开方式
  gzh-draft-save --draft <json> | --file <json 文件> [--id <文章编号>] [--account 公众号] [--by 助理名字]
                                     存一版稿件：json 写 title、digest（摘要，120 字内）、body（正文 Markdown）、author（作者，8 字内）、
                                     cover（asset:编号 或 https 地址）、sources（用到的知识库文件，如 生意/产品/白茶饼.md）。
                                     不带 --id 新建一篇；带 --id 存成这一篇的新一版（没给的字段沿用上一版）。
                                     知识库里登记了“公众号稿件”位置的，同时写一份稿件文件。只回标题、第几版和打开方式，正文不回
  gzh-image-add --id <文章编号> --file <图片> --origin 生成|实拍 [--to cover|body] [--alt 图注] [--by 助理名字]
                                     放一张图：--to cover 是封面（默认，2.35:1），body 是加在正文末尾的插图。图复制进工作台，原图不动；存成新的一版
  gzh-style-set --id <文章编号> --theme 样式 [--palette 色板] [--top-card none|author|magazine] [--color #rrggbb] [--by 助理名字]
                                     换这一篇的排版（不算稿件版本）。样式、色板编号用 gzh-themes 看
  gzh-account-save --name 公众号名称 [--positioning 定位] [--audience 写给谁看] [--persona 人设] [--style 风格] [--avoid "甲、乙"] [--author 作者署名] [--theme 默认排版] [--by 助理名字]
                                     登记或改一个公众号（写进知识库，只改给了的几项，正文不动）。写之前先跟老板说清登记什么`

const OPTIONS = {
  json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, id: { type: 'string' }, q: { type: 'string' }, status: { type: 'string' }, by: { type: 'string' },
  account: { type: 'string' }, title: { type: 'string' }, angle: { type: 'string' }, reason: { type: 'string' }, draft: { type: 'string' }, file: { type: 'string' },
  origin: { type: 'string' }, to: { type: 'string' }, alt: { type: 'string' }, theme: { type: 'string' }, palette: { type: 'string' }, 'top-card': { type: 'string' },
  color: { type: 'string' }, name: { type: 'string' }, positioning: { type: 'string' }, audience: { type: 'string' }, persona: { type: 'string' }, style: { type: 'string' },
  avoid: { type: 'string' }, author: { type: 'string' },
} as const

const openLine = (id: string) => `打开：workbench_open，kind 写 gzh-article，id 写 ${id}（网页地址 ${articlePath(id)}）`
const by = (v: string | undefined) => (v ?? '').trim() || 'Codex'

function readDraft(o: { draft?: string; file?: string }): unknown {
  const raw = o.draft ?? (o.file ? readFileSync(o.file, 'utf8') : '')
  if (!raw.trim()) throw new Error('要用 --draft 给稿件（JSON），或 --file 指定稿件文件')
  try { return JSON.parse(raw) } catch { throw new Error('稿件不是合法的 JSON：title、digest、body、author、cover、sources') }
}

function run(argv: string[]): number {
  const { values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: OPTIONS })
  const print = (data: unknown, text: string) => console.log(o.json ? JSON.stringify(data, null, 2) : text)
  if (o.help) { console.log(HELP); return 0 }
  switch (positionals[0]) {
    case 'gzh': {
      const c = counts()
      const doing = listArticles({ limit: 200 }).filter((a) => a.status === '写稿中' || a.status === '定稿')
      print({ counts: c, doing }, [`# 公众号 ${localDate(now())}`, `选题 ${c['选题']}｜写稿中 ${c['写稿中']}｜定稿待发 ${c['定稿']}｜已发布 ${c['已发布']}`,
        '', '## 在写的和定稿待发的', ...(doing.length ? doing.map((a) => `- ${a.id}｜${a.title}｜${a.status}${a.version ? `（第 ${a.version} 版）` : ''}｜${a.path}`) : ['- （无）'])].join('\n'))
      return 0
    }
    case 'gzh-articles': {
      const list = listArticles({ q: o.q, status: o.status, by: o.by, account: o.account, limit: 30 })
      print(list, list.length ? list.map((a) => `- ${a.id}｜${a.account ? `${a.account}｜` : ''}${a.title}｜${a.status}${a.version ? `（第 ${a.version} 版）` : ''}｜${a.people.join('、')}｜${a.updated_at.slice(0, 10)}｜${a.path}`).join('\n') : '没找到（换个关键词，或去掉 --status / --by 再找）')
      return 0
    }
    case 'gzh-article': {
      if (!o.id) throw new Error('要用 --id 指定哪一篇；先用 gzh-articles 查')
      const d = articleDetail(o.id)
      const data = { id: d.article.id, title: d.article.title, status: d.article.status, account: d.article.account, angle: d.article.angle, version: d.latest?.version ?? null, draft: d.latest?.draft ?? null, style: d.style, styleName: d.styleName, path: d.path }
      print(data, JSON.stringify(data, null, 2))
      return 0
    }
    case 'gzh-accounts': {
      const accounts = listAccounts()
      print({ accounts }, accounts.length ? accounts.map((a) => `- ${a.name}｜定位：${a.positioning || '—'}｜写给：${a.audience || '—'}｜人设：${a.persona || '—'}｜风格：${a.style || '—'}｜不碰：${a.avoid.join('、') || '—'}｜作者署名：${a.author || '—'}｜默认排版：${a.theme || '摸鱼杂志'}｜${a.path}`).join('\n') : '还没有登记公众号。问老板公众号名称、定位、写给谁看、人设、风格、不碰的东西、作者署名，用 gzh-account-save 登记')
      return 0
    }
    case 'gzh-themes': {
      print({ themes: THEME_LIST, palettes: PALETTE_LIST }, ['## 排版样式（--theme）', ...THEME_LIST.map((t) => `- ${t.key}｜${t.name}｜${t.note}`), '', '## 摸鱼杂志版的色板（--palette，只对 moyu-green 有效）', ...PALETTE_LIST.map((p) => `- ${p.key}｜${p.name}｜${p.note}`)].join('\n'))
      return 0
    }
    case 'gzh-topic-add': {
      const account = resolveAccount(o.account)
      const r = addTopic({ title: o.title, angle: o.angle, reason: o.reason, account }, { by: by(o.by), actor: 'Codex' })
      const id = r.article.id
      print({ id, title: r.article.title, existed: r.existed, account, open: { kind: 'gzh-article', id }, path: articlePath(id) },
        `${r.existed ? '这个选题已经有了' : '记好了选题'}：《${r.article.title}》（编号 ${id}）\n写稿：gzh-draft-save --id ${id} --draft …\n${openLine(id)}`)
      return 0
    }
    case 'gzh-draft-save': {
      const input = readDraft(o)
      const who = by(o.by)
      let id = o.id
      if (!id) {
        const title = (input && typeof input === 'object' ? String((input as Record<string, unknown>).title ?? '') : '').trim()
        if (!title) throw new Error('新的一篇稿件要有标题（title）')
        id = addTopic({ title, account: resolveAccount(o.account) }, { by: who, actor: 'Codex' }).article.id
      }
      const saved = saveVersion(id, input, { by: who, actor: 'Codex', origin: '助理写稿' })
      const kb = syncWork(id)
      const hints = draftHints(saved.draft)
      const data = { id, title: saved.draft.title, version: saved.version, unchanged: saved.unchanged, kb: kb.kb, note: kb.note ?? null, hints, open: { kind: 'gzh-article', id }, path: articlePath(id) }
      print(data, `${saved.unchanged ? '和上一版一样，没另存' : '存好了'}：《${saved.draft.title}》（第 ${saved.version} 版）\n知识库：${kb.kb ?? '没写（见下面的注意）'}\n${openLine(id)}${hints.length ? `\n提示：${hints.join('；')}` : ''}${kb.note ? `\n注意：${kb.note}` : ''}`)
      return 0
    }
    case 'gzh-image-add': {
      if (!o.id || !o.file) throw new Error('要用 --id 指定哪一篇，--file 指定图片，--origin 写 生成 或 实拍')
      const where = o.to === 'body' ? 'body' : o.to === undefined || o.to === 'cover' ? 'cover' : null
      if (!where) throw new Error('--to 只能是 cover（封面）或 body（正文插图）')
      const asset = importFile(o.id, o.file, o.origin, by(o.by))
      const r = placeImage(o.id, asset, where, { by: by(o.by), actor: 'Codex', alt: o.alt })
      print({ id: o.id, ...r, path: articlePath(o.id) }, `放好了：${r.where}放了这张${r.origin === '生成' ? ' AI 生成的' : '实拍'}图（存成第 ${r.version} 版，旧版留着）${r.origin === '生成' ? '\n发布时提醒老板在后台按要求标注 AI 生成内容' : ''}${where === 'cover' ? '\n封面在公众号后台要按 2.35:1 裁' : ''}\n${openLine(o.id)}`)
      return 0
    }
    case 'gzh-style-set': {
      if (!o.id) throw new Error('要用 --id 指定哪一篇')
      if (o.theme && !isThemeKey(o.theme)) throw new Error(`没有“${o.theme}”这个样式，用 gzh-themes 看有哪些`)
      const cur = articleDetail(o.id).style
      const next = normalizeStyle({ ...cur, ...(o.theme ? { theme: o.theme } : {}), ...(o.palette ? { palette: o.palette } : {}), ...(o['top-card'] ? { topCard: o['top-card'] } : {}), ...(o.color ? { customColor: o.color } : {}) })
      const style = setStyle(o.id, next, 'Codex')
      print({ id: o.id, style, name: describeStyle(style), path: articlePath(o.id) }, `排版换成了：${describeStyle(style)}\n${openLine(o.id)}`)
      return 0
    }
    case 'gzh-account-save': {
      const r = saveAccount({ name: o.name, positioning: o.positioning, audience: o.audience, persona: o.persona, style: o.style, avoid: o.avoid, author: o.author, theme: o.theme }, by(o.by))
      print(r, `${r.created ? '登记好了' : '改好了'}公众号「${r.name}」：${r.path}`)
      return 0
    }
    default:
      throw new Error(`公众号写作没有「${positionals[0]}」这个命令。\n${HELP}`)
  }
}

export const gzhCli: ModuleCli = { help: HELP, run }
