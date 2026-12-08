// 小红书内容中心的命令行（module.json 的 server.cli；写 xhs 就认 xhs 和 xhs- 开头的）。和网页走同一套规则，操作人记 Codex。
//   node server/cli.ts xhs [--json]
//   node server/cli.ts xhs-topics-add --file <json> [--date 日期] [--by "Codex 定时任务"]
//   node server/cli.ts xhs-notes-import --yes
//   node server/cli.ts xhs-draft-save --draft <json> | --file <json 文件> [--id <内容编号>] [--by "内容助理 小红"]
//   node server/cli.ts xhs-topic-add --title 标题 [--angle 角度] [--reason 一句说明] [--by 助理名字]
//   node server/cli.ts xhs-image-add --id <内容编号> --file <图片> [--page 0] [--by 助理名字]
//   node server/cli.ts xhs-cover-styles [--json] / xhs-cover --id <内容编号> --style <风格> [--text 大字] [--extra 补充] [--photo 照片]… / xhs-cover-status --id <内容编号>
//   node server/cli.ts xhs-pieces [--q 关键词] [--status 选题|草稿|定稿|已发布] [--by 助理名字] [--json]
// 小红书助理怎么用这几条（含出封面 xhs-cover）：Skill 的 references/助理用内容工作台.md（约定 11.13）
// 归属：小红书内容模块。
import { parseArgs } from 'node:util'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import type { ModuleCli } from '../../module-types.ts'
import * as content from './service.ts'
import { addTopics } from './topics.ts'
import { reimportNotes } from './notes-import.ts'
import { latestDraft, pieceRow } from './pieces.ts'
import { saveWork } from './works.ts'
import { addImage } from './chat-image.ts'
import { coverStatus, coverStyles, generateCover, savePhotoFile } from './cover-gen.ts'
import { findPieces } from './finder.ts'
import { listAccounts, resolveAccount, saveAccount } from './accounts.ts'
import { run as runSql } from '../../db.ts'

const HELP = `  xhs                                小红书：今天发什么、今天的选题、近两周排期
  xhs-topics-add --file <json> [--date 日期] [--by "Codex 定时任务"]
                                     把小红书选题写进内容中心的灵感池（JSON 数组，或含 <topics>…</topics> 的回复原文；同名的跳过）
  xhs-notes-import --yes             笔记数据：字段对照确认完后，按对照把导入文件夹里最新那份笔记数据表导进来（能在导入记录里撤销）
  xhs-draft-save --draft <json> | --file <json 文件> [--id <内容编号>] [--account 账号] [--by "内容助理 小红"]
                                     内容助理写完一篇：存成内容页里的草稿（写稿中），知识库里存一份作品（状态：草稿）。
                                     json 写 title、summary（一句说明）、cover_text、pages（每张图上的字，第一张是封面）、body、tags、
                                     sources（用到的知识库文件，如 11-产品/白茶饼.md）。
                                     改稿带 --id：同一篇存新版本（也能写到 xhs-topic-add 存的选题下面）。只回标题、一句说明、位置和打开方式（xhs-piece），正文不回
  xhs-topic-add --title 标题 [--angle 角度] [--reason 一句说明] [--account 账号] [--by 助理名字]
                                     存一个选题（挂在账号下：只有一个账号时不用写）（进内容页的灵感池；同助理同账号的同名选题不重复存，回原编号）。回编号和打开方式
  xhs-image-add --id <内容编号> (--from-codex | --file <图片路径> --origin 生成|实拍) [--page 0] [--by 助理名字]
                                     把一张图放进某一篇：--page 0 是封面（默认），1、2…… 是第几张内页（换图）；写成最后一张的下一张就是加一张新的图片页。--from-codex 用 Codex 刚生成的那张（两小时内唯一候选，多个候选请指定 --file）。
                                     图复制进工作台素材，原图不动；存成新的一版
  xhs-cover-styles [--json]          内置封面风格（20 种，推荐的在前）：编号、名字、适合写什么、能放什么照片
  xhs-cover --id <内容编号> --style <编号或风格名> [--text 封面大字] [--extra 补充要求] [--photo 照片路径]… [--by 助理名字]
                                     照内置风格让本机 Codex 整张出封面（字画进图里）。大字不写就用这篇的封面大字（没有用标题），40 字以内；
                                     带人物 / 实物的风格能垫自己的照片（--photo 可写几次，最多 3 张）。命令马上回，后台出图 1—2 分钟，
                                     出好自动存一版、封面换上（标“AI 生成”）；进度和结果在创作页对话里，也能用 xhs-cover-status 看
  xhs-cover-status --id <内容编号> [--json]
                                     这一篇最近一次出封面：在出、出好了（第几版）、出错（为什么）
  xhs-pieces [--q 关键词] [--status 选题|草稿|定稿|已发布] [--by 助理名字] [--account 账号] [--json]
                                     列出、找到某一篇（最近动过的在前，最多 30 条）：编号、账号、标题、阶段、第几版、谁做的、网页地址
  xhs-piece --id <内容编号> [--json]  读回这篇的全文、图片、来源和最新版本，接着改前先读
  xhs-accounts [--json]              小红书账号：知识库里登记的（账号名、小红书号、定位、写给谁看、人设、风格、不碰的东西、文件在哪）
  xhs-account-save --name 账号名 [--handle 小红书号] [--positioning 定位] [--audience 写给谁看] [--persona 人设] [--style 风格] [--avoid "甲、乙"] [--internal "AI、知识库"] [--by 助理名字]
                                     登记或改一个账号（写进知识库，只改给了的几项，正文不动）。--internal 是发出去的稿子里不出现的内部用词，发布前检查按账号拦，没配不拦。写之前先跟老板说清登记什么`

type R = Record<string, unknown>
/** 兼容旧文件式生图：只接受两小时内唯一候选；多图必须明确路径，不能串对话。 */
function latestCodexImage(): string {
  const base = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'generated_images')
  if (!existsSync(base)) throw new Error(`没找到 Codex 生成的图（${base} 不存在）。先在 Codex 里用 image_gen 生成，或用 --file 指定图片`)
  const since = Date.now() - 2 * 3600e3
  const files = readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(base, d.name)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).map((f) => join(base, d.name, f)))
  const recent = files.map((f) => ({ f, t: statSync(f).mtimeMs })).filter((x) => x.t >= since)
  if (recent.length > 1) throw new Error('两小时内有多张图，不能确定哪张属于本轮。请用 --file 指定本轮图片路径，并写 --origin 生成')
  const hit = recent[0]
  if (!hit) throw new Error('两小时内 Codex 没生成过图。先用 image_gen 生成，或用 --file 指定图片')
  return hit.f
}

const line = (xs: R[], f: (x: R) => string) => (xs.length ? xs.map((x) => `- ${f(x)}`).join('\n') : '- （无）')

function run(argv: string[]): number {
  const { values: o, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: { json: { type: 'boolean' }, yes: { type: 'boolean' }, file: { type: 'string' }, date: { type: 'string' }, by: { type: 'string' }, draft: { type: 'string' }, id: { type: 'string' }, title: { type: 'string' }, angle: { type: 'string' }, reason: { type: 'string' }, page: { type: 'string' }, q: { type: 'string' }, 'from-codex': { type: 'boolean' }, origin: { type: 'string' }, account: { type: 'string' }, name: { type: 'string' }, handle: { type: 'string' }, positioning: { type: 'string' }, audience: { type: 'string' }, persona: { type: 'string' }, style: { type: 'string' }, avoid: { type: 'string' }, internal: { type: 'string' }, status: { type: 'string' }, text: { type: 'string' }, extra: { type: 'string' }, photo: { type: 'string', multiple: true }, help: { type: 'boolean', short: 'h' } },
  })
  const print = (data: unknown, text: string) => console.log(o.json ? JSON.stringify(data, null, 2) : text)
  if (o.help) { console.log(HELP); return 0 }
  switch (positionals[0]) {
    case 'xhs': {
      const plan = content.todayPlan()
      const sc = content.schedule() as R[]
      print({ plan, schedule: sc }, [`# 小红书 ${plan.date}`, `粉丝 ${plan.account.followers}（近 7 天 ${plan.account.followers_7d == null ? '—' : `+${plan.account.followers_7d}`}，数据截至 ${plan.account.stats_through ?? '—'}）`,
        '\n## 今天发', line(plan.posts as R[], (p) => `${p.time ?? ''} ${p.title}（${p.status}）`),
        '\n## 今天的选题', line(content.topics() as R[], (x) => `${x.title}（${x.source}）`),
        '\n## 近两周排期', line(sc, (x) => `${x.date} ${x.time ?? ''} ${x.title}（${x.status}）`)].join('\n'))
      return 0
    }
    case 'xhs-topics-add': {
      // 每天早上的选题定时任务用它写回灵感池
      if (!o.file) throw new Error('要用 --file 指定选题文件（JSON 数组，或含 <topics>…</topics> 的回复）')
      const raw = readFileSync(o.file, 'utf8')
      const m = raw.match(/<topics>([\s\S]*?)<\/topics>/)
      const list = JSON.parse((m ? m[1] : raw).trim()) as unknown
      const r = addTopics(Array.isArray(list) ? list : (list as { topics?: unknown[] }).topics ?? [], { date: o.date, by: o.by ?? 'Codex 定时任务', actor: 'Codex' })
      print(r, `已写进灵感池 ${r.added.length} 个选题（${r.date}，${r.by}）${r.skipped.length ? `；跳过同名的 ${r.skipped.length} 个：${r.skipped.join('；')}` : ''}${r.added.length ? `\n${r.added.map((x) => `- ${x.title}`).join('\n')}` : ''}`)
      return 0
    }
    case 'xhs-notes-import': {
      if (!o.yes) throw new Error('这是写入命令：先让老板在“数据源 → 小红书 · 笔记数据导出”里确认过字段对照，再加 --yes')
      const r = reimportNotes('Codex')
      print(r, r.message)
      return 0
    }
    case 'xhs-draft-save': {
      // 内容助理写完一篇用它存：内容页里一篇草稿 + 知识库一份作品。对话里只给标题、一句说明和位置
      const raw = o.draft ?? (o.file ? readFileSync(o.file, 'utf8') : '')
      if (!raw.trim()) throw new Error('要用 --draft 给稿件（JSON），或 --file 指定稿件文件')
      let input: unknown
      try { input = JSON.parse(raw) } catch { throw new Error('稿件不是合法的 JSON：title、summary、cover_text、pages、body、tags') }
      const r = saveWork(input, { id: o.id, by: o.by, actor: 'Codex', account: o.account })
      print({ ...r, path: `/content/studio/${r.id}` }, `存好了：《${r.title}》（草稿，第 ${r.version} 版）\n${r.summary}\n在：${r.where}\n打开预览：workbench_open，kind 写 xhs-piece，id 写 ${r.id}（网页地址 /content/studio/${r.id}）${r.note ? `\n注意：${r.note}` : ''}`)
      return 0
    }
    case 'xhs-topic-add': {
      // 助理存一个选题（约定 11.13）：同名的不重复存，回已有那篇
      const title = (o.title ?? '').trim()
      if (!title) throw new Error('要用 --title 写选题')
      const by = (o.by ?? '').trim() || 'Codex'
      const account = resolveAccount(o.account)
      const r = addTopics([{ title, angle: o.angle, reason: o.reason, source: '自己想的' }], { by, actor: 'Codex', scoped: true, account })
      const hit = r.added[0] ?? r.reused[0]
      if (!hit) throw new Error(`没存上：${r.skipped.join('；')}`)
      if (account && r.added.length) runSql('UPDATE xhs_pieces SET account = :account WHERE id = :id', { id: hit.id, account })
      const data = { id: hit.id, title: hit.title, existed: !r.added.length, by, account: account, open: { kind: 'xhs-piece', id: hit.id }, path: `/content/studio/${hit.id}` }
      print(data, `${data.existed ? '这个选题已经有了' : '存好了选题'}：《${hit.title}》（编号 ${hit.id}）\n写稿：xhs-draft-save --id ${hit.id} --draft …\n打开：workbench_open，kind 写 xhs-piece，id 写 ${hit.id}（网页地址 /content/studio/${hit.id}）`)
      return 0
    }
    case 'xhs-image-add': {
      // 优先确切 --file；--from-codex 仅在近期唯一候选时兼容，不猜并行对话的图。
      const file = o['from-codex'] ? latestCodexImage() : o.file
      if (!o.id || !file) throw new Error('要用 --id 指定哪一篇，--file 指定图片（或 --from-codex 用 Codex 刚生成的那张）')
      // 来源：--from-codex 一定是生成的；--file 要写 --origin 生成|实拍（不默认，免得生成的图被当成实拍）
      const origin = o['from-codex'] ? '生成' : o.origin === '生成' || o.origin === '实拍' ? o.origin : null
      if (!origin) throw new Error('用 --file 放图要写 --origin 生成 或 --origin 实拍（生成的图页面上会标“AI 生成”）')
      const r = addImage(o.id, file, { page: o.page === undefined ? 0 : Number(o.page), by: (o.by ?? '').trim() || 'Codex', what: origin === '生成' ? 'AI 生成的图' : '实拍图', origin })
      print({ ...r, file }, `放好了：《${r.title}》的${r.where}换成了这张${r.origin === '生成' ? ' AI 生成的' : '实拍'}图（${file.split('/').pop()}）${r.origin === '生成' ? '。交稿时提醒发布的人按平台要求标注 AI 生成' : ''}（存成第 ${r.version} 版，旧版留着）\n打开：workbench_open，kind 写 xhs-piece，id 写 ${r.id}（网页地址 ${r.path}）`)
      return 0
    }
    case 'xhs-piece': {
      if (!o.id) throw new Error('要用 --id 指定哪一篇；先用 xhs-pieces 查')
      const piece = pieceRow(o.id)
      const latest = latestDraft(o.id)
      const data = { id: piece.id, title: piece.title, status: piece.status, account: piece.account, summary: piece.reason, sources: piece.ref?.split('、').filter(Boolean) ?? [], version: latest?.version ?? null, draft: latest?.draft ?? null, path: `/content/studio/${piece.id}` }
      print(data, JSON.stringify(data, null, 2))
      return 0
    }
    case 'xhs-cover-styles': {
      const list = coverStyles()
      print(list, list.map((x) => `- ${x.id} ${x.name}${x.pick ? '（推荐）' : ''}｜适合：${x.fit}｜${x.photo ? `能放照片：${x.photo}` : '不用照片'}${x.sample ? '' : '｜样张缺了，先更新模块'}`).join('\n'))
      return 0
    }
    case 'xhs-cover': {
      // 助理叫本机 Codex 出封面（A梦 2026-12-08）：马上回，后台进程出图；出好存新版本，助理过一两分钟用 xhs-cover-status 看
      if (!o.id || !o.style) throw new Error('要用 --id 指定哪一篇、--style 指定风格（编号或名字，xhs-cover-styles 看全部）')
      const by = (o.by ?? '').trim() || 'Codex'
      const photos = (o.photo ?? []).map((f) => savePhotoFile(o.id!, f).asset)
      const r = generateCover(o.id, { style: o.style, text: o.text, extra: o.extra, photos }, 'Codex', by)
      print({ ...r, id: o.id, open: { kind: 'xhs-piece', id: o.id }, path: `/content/studio/${o.id}` },
        `开始出封面了：「${r.style}」，大字“${r.text}”${photos.length ? `，垫了 ${photos.length} 张照片` : ''}。本机 Codex 在后台画，一般 1—2 分钟，画完自己核对字，出好自动存一版、封面换上（标“AI 生成”）。\n看结果：过一两分钟用 xhs-cover-status --id ${o.id}；或打开创作页（workbench_open，kind 写 xhs-piece，id 写 ${o.id}），进度在左边对话里。`)
      return 0
    }
    case 'xhs-cover-status': {
      if (!o.id) throw new Error('要用 --id 指定哪一篇')
      const r = coverStatus(o.id)
      const m = r.run
      const text = !m ? `《${r.title}》还没出过封面。用 xhs-cover --id ${o.id} --style <风格> 出一张`
        : m.status === 'running' ? `《${r.title}》的封面还在出：${m.progress ?? '在画'}（${m.created_at} 开始，一般 1—2 分钟）`
        : m.status === 'done' ? `${m.text}${m.error ? `\n注意：${m.error}` : ''}\n打开看：workbench_open，kind 写 xhs-piece，id 写 ${o.id}（网页地址 ${r.path}）。交稿时提醒发布的人按平台要求标注 AI 生成`
        : `《${r.title}》这次封面没出成：${m.error ?? m.status}。可以换个说法再出一次`
      print(r, text)
      return 0
    }
    case 'xhs-pieces': {
      const list = findPieces({ q: o.q, status: o.status, by: o.by, account: o.account })
      print(list, list.length ? list.map((p) => `- ${p.id}｜${p.account ? `${p.account}｜` : ''}${p.title}｜${p.stage}${p.version ? `（第 ${p.version} 版）` : ''}｜${[...new Set([p.by, ...p.authors])].join('、')}｜${p.day}｜${p.path}`).join('\n') : '没找到（换个关键词，或去掉 --status / --by 再找）')
      return 0
    }
    case 'xhs-accounts': {
      // 小红书账号（约定 11.14）：知识库里登记的，一个账号一份文件
      const accounts = listAccounts()
      print({ accounts }, accounts.length ? accounts.map((a) => `- ${a.name}${a.handle ? `（${a.handle}）` : ''}｜定位：${a.positioning || '—'}｜写给：${a.audience || '—'}｜人设：${a.persona || '—'}｜风格：${a.style || '—'}｜不碰：${a.avoid.join('、') || '—'}｜内部用词：${a.internal.join('、') || '—'}｜${a.path}`).join('\n') : '还没有登记小红书账号。问老板账号名、定位、写给谁看、人设、风格、不碰的东西，用 xhs-account-save 登记')
      return 0
    }
    case 'xhs-account-save': {
      // 写知识库：先把要登记的几项说给老板听，他点头再跑
      const r = saveAccount({ name: o.name, handle: o.handle, positioning: o.positioning, audience: o.audience, persona: o.persona, style: o.style, avoid: o.avoid, internal: o.internal }, (o.by ?? '').trim() || 'Codex')
      print(r, `${r.created ? '登记好了' : '改好了'}小红书账号「${r.name}」：${r.path}`)
      return 0
    }
    default:
      throw new Error(`小红书内容中心没有「${positionals[0]}」这个命令。\n${HELP}`)
  }
}

export const xhsCli: ModuleCli = { help: HELP, run }
