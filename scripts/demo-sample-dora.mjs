// 哆啦示例库（新结构：全局 / 工作 / 规范 / data）的补充内容（课堂虚构）。
// 学员没有自己的知识库时，复制「示例知识库-哆啦的AI工作区」跟课。原来那份只有事项和原件，搭出来的工作台很多页是空的。
// 这份脚本做两件事，人物、日期和数字都沿用 demo-data-dora.mjs、demo-accounts-dora.mjs（和 references/哆啦演示数据.md 一个口径）：
//
//   1) 往示例库里补内容（知识库里该有的都放知识库，工作台现读）：
//      node scripts/demo-sample-dora.mjs --kb /绝对路径/示例知识库-哆啦的AI工作区
//      近期要事（待办 + 未来七天日程）、收件箱待确认、日报周报、各事项的产出、四位大客户、小红书账号、多平台经营样表、一份“每个功能看哪里”。
//      手写的事项页不覆盖；重跑结果一样。
//
//   2) 工作台搭好以后，补只存在工作台自己库里的东西（按装了哪些模块分别补）：
//      node scripts/demo-sample-dora.mjs --instance /绝对路径/示例库 --demo [--team] [--sessions]
//      报告登记、大客户明细（决策人、喜好、日子、商机、应收、关怀）、小红书选题稿件数据、多平台经营（五个渠道 30 天）。
//      --team      知识库里还没有助理时，放五位示例助理（知秋、小满、橙子、砚舟、听风）。课上要现场“招总助”的不要加。
//      --sessions  进展、产出、用量改读一份演示对话清单（会盖住这台电脑上真实的对话，只适合纯演示；带上它等于同时 --team）。
//      灌之前自动备份数据库；同一版重跑不重复写。
import { existsSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs'
import { join, dirname, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { makeSafe, beginBackup, makePut, isolateEnv } from './demo-guard.mjs'
import * as D from './demo-data-dora.mjs'
import * as B from './demo-sample-biz.mjs'
import { accounts, writeDb as writeAccountsDb } from './demo-accounts-dora.mjs'
import { seedXhs, assistantFiles, usage } from './demo-seed-dora.mjs'

export const VERSION = 'dora-sample-v1'
const { DAY, OWNER, assistants, projects } = D
const GROUP = { 客户: '客户项目', 内容: '内容', 产品: '产品', 课程: '课程' }
export const projectDir = (p) => `工作/${GROUP[p.group]}/${p.name}`
export const accountDir = (a) => `工作/客户/${a.name}`
const accountKb = (a) => `${accountDir(a)}/README.md`
const REPORTS = '全局/报告', INBOX = '全局/收件箱', TEAM = '助理'
const fm = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n`
const up = (rel, to) => `${'../'.repeat(rel.split('/').length - 1)}${to}` // 从 rel 这份文件指到知识库根下的 to

// ---------- 知识库里的内容 ----------

function todoMd() {
  const mark = { 待办: ' ', 进行中: '/' }
  const byProject = projects.map((p, i) => [p, D.todos.filter((t) => t[0] === i)]).filter(([, ts]) => ts.length)
  const events = D.events.filter((e) => e[2].slice(0, 10) >= DAY).sort((a, b) => a[2].localeCompare(b[2]))
  const ev = ([, title, start, end, , where]) => `- ${start.slice(0, 10)} ${start.slice(11)}${end.slice(0, 10) === start.slice(0, 10) ? `-${end.slice(11)}` : ''} ${title}${end.slice(0, 10) !== start.slice(0, 10) ? `（到 ${end.slice(5, 10).replace('-', '/')} ${end.slice(11)}）` : ''} · ${where}`
  return `${fm({ 类型: '待办', 更新: DAY, 确认: '已确认', 隐私: '内部', 示例: '是' })}# 近期要事（课堂虚构）

这几周要办的事和未来七天的日程，一行一条。\`[ ]\` 没开始，\`[/]\` 在做，\`[x]\` 做完。工作台搭建时从这里读进“待办”和“日程”。

## 待办
${byProject.map(([p, ts]) => `### ${p.name}\n${ts.map(([, title, owner, due, priority, status]) => `- [${mark[status] ?? ' '}] ${title}（${owner}，${due} 前${priority === '普通' ? '' : `，${priority}`}）`).join('\n')}`).join('\n\n')}

## 未来七天日程
${events.map(ev).join('\n')}
`
}

function inboxFiles() {
  return D.inbox.map(([file, text, pi]) => [`${INBOX}/${file}.md`, `${fm({ 类型: '待确认', 关于: `"[[${projectDir(projects[pi])}/README|${projects[pi].name}]]"`, 确认: '待确认', 隐私: '内部', 示例: '是', 更新: DAY })}# ${file}\n\n${text}\n\n（课堂虚构。等哆啦确认以后，结论再写回对应的事项。）\n`])
}

function reportMd(kind, period, r, rel) {
  const ref = (i) => `（[${projects[i].name}](${encodeURI(up(rel, `${projectDir(projects[i])}/README.md`))})）`
  const list = (items, empty) => (items.length ? items.map(([t, i]) => `- ${t}${ref(i)}`).join('\n') : `- ${empty}`)
  return `${fm({ 类型: kind, 期间: period, 写的人: '知秋', 更新: DAY, 确认: '待确认', 隐私: '内部', 示例: '是' })}# ${r.title}

## 一句话
${kind} ${period}：${r.title}。以下均为课堂虚构。

## 要你定的事
${r.decide.length ? r.decide.map(([t, i], n) => `${n + 1}. ${t}${ref(i)}`).join('\n') : '这一期没有要你定的事。'}

## 这一期的进展（按事项）
${r.progress.map(([i, t]) => `### ${projects[i].name}\n${t}${ref(i)}`).join('\n\n')}

## 卡住的和风险
${list(r.risks, '暂无。')}

## 下一期要做的
${r.next.map((t) => '- ' + t).join('\n')}
`
}
const reportFiles = () => [
  ...Object.entries(D.weekly).map(([period, r]) => [`${REPORTS}/周报/${period}.md`, '周报', period, r]),
  ...Object.entries(D.daily).map(([period, r]) => [`${REPORTS}/日报/${period}.md`, '日报', period, r]),
].map(([rel, kind, period, r]) => [rel, reportMd(kind, period, r, rel)])

function outputFiles() {
  return projects.flatMap((p) => p.outputs.map(([title, ai, day, body]) => [`${projectDir(p)}/产出/${title}.md`,
    `${fm({ 类型: '产出', 关于: `"[[${projectDir(p)}/README|${p.name}]]"`, 写的人: assistants[ai][1], 确认: '待确认', 隐私: '内部', 示例: '是', 更新: day })}# ${title}\n\n${body}\n\n## 对应事项\n[${p.name}](../README.md)\n\n这是课堂虚构产出，不代表真实业务执行。\n`]))
}

const DELIVERING = ['交付中', '合作中', '售后', '维护中', '待复购']
function accountFiles(a) {
  const list = (xs, f) => (xs.length ? xs.map(f).join('\n') : '- 还没有')
  const md = (d) => d.replace(/^--(\d\d)-(\d\d)$/, '每年 $1-$2')
  const readme = `# ${a.name}

> 大客户（课堂虚构）。${a.label}。

## 为什么做
${a.oneLine}。${a.source}来的（${a.source_detail}），${a.since} 开始往来。

## 范围与已确认安排
- 日常对接：${a.contact}（${a.title}）
- 谁拍板：${a.decision}
- 我们这边：${a.owner} 负责

## 当前情况
- 截至日期：${DAY}
- 状态：${DELIVERING.includes(a.stage) ? '合作中' : '在谈'}

跟进到“${a.stage}”这一步。上次联系 ${a.last}，下次跟进 ${a.next}。${a.waiting ? `现在在等：${a.waiting}。` : `该${a.owner}动。`}

## 下一步
${a.step}

## 他们要什么、担心什么
${list(a.facts.filter((f) => f[0] !== '沟通摘要'), (f) => `- ${f[0]}：${f[1]}`)}

## 喜好与忌讳
${list(a.traits, (t) => `- ${t[0]}：${t[1]}（${t[2]}）`)}

## 重要日子
${list(a.dates, (d) => `- ${md(d[0])}｜${d[1]}${d[4] ? `（${d[4]}）` : ''}`)}

## 商机与回款
${list(a.deals, (d) => `- 商机：${d[0]}｜${d[1]}${d[3] ? `｜预计 ${d[3]}` : ''}`)}
${a.receivables.length ? a.receivables.map((r) => `- 回款：${r[0]}｜应到 ${r[2]}｜${r[3] >= r[1] ? '已到账' : '还没到'}${r[4] ? `｜${r[4]}` : ''}`).join('\n') : '- 回款：还没有应收'}

金额不写在知识库里；工作台“应收款”页上的数字是示意。

## 答应过的事
${list(a.promises, (p) => `- ${p[0]}｜${p[1]} 前｜答应${p[2]}（${p[3]} 说的）`)}

## 关怀
${list(a.care, (c) => `- ${c[1]}｜${c[0]}｜${c[2] ?? '送什么还没定'}${c[5] ? `（${c[5]}）` : ''}`)}

## 资料与成果入口
| 内容 | 用途与状态 | 位置 |
|---|---|---|
| 重要变化 | 往来记录，按日期追加 | [查看](动态.md) |
`
  const log = `# 重要变化

新记录按原日期顺序追加；不把拟做写成已做。（课堂虚构）

${a.logs.map((l) => `## ${l[0]} ${l[1]}\n- ${l[0]}｜${l[1]}｜${l[2]}｜${l[3]}`).join('\n\n')}
`
  return [[accountKb(a), readme], [`${accountDir(a)}/动态.md`, log]]
}

const xhsAccountFile = (name) => `全局/小红书账号/${name}.md`

function guideMd() {
  return `# 示例库说明：每个功能看哪里（课堂虚构）

这份示例库是「哆啦 AI 工作室」的资料：一人公司，给中小企业做 AI 落地。人物、公司、日期和数字全部虚构，演示日期 ${DAY}。
用它搭出工作台以后，每个页面的内容从下面这些地方来。

| 工作台的页面 | 能看到什么 | 内容在哪 | 怎么进到工作台 |
|---|---|---|---|
| 驾驶舱、待办、日程 | 今天要办的事、未来七天的日程 | \`工作/近期要事.md\` | 搭建时读进来 |
| 项目、我关注的 | ${projects.length} 件在办的事（客户项目、内容、产品、课程） | \`工作/\` 下每件事一个文件夹 | 搭建时读进来，之后现读 |
| 联系人 | 远山科技、青禾教育、云栖民宿 | \`工作/客户/\` | 搭建时读进来 |
| 大客户管理（可选模块） | ${accounts.map((a) => a.name).join('、')}：谁拍板、喜好忌讳、重要日子、商机、应收、关怀 | \`工作/客户/\` 下这四家的文件夹 | 基础资料搭建时读进来；明细用补数脚本 |
| 收件箱 | ${D.inbox.length} 件等哆啦确认的事 | \`全局/收件箱/\` | 搭建时读进来 |
| 个人助理 › 报告 | ${Object.keys(D.daily).length} 份日报、${Object.keys(D.weekly).length} 份周报 | \`全局/报告/\` | 现读；补数脚本登记进报告页 |
| 个人助理 › 产出 | 每件事两份产出 | 各事项的 \`产出/\` | 现读 |
| 个人助理 › 助理、进展、用量 | 你自己招的助理，和这台电脑上真实的 AI 对话 | 助理在知识库的 \`助理/\`；对话在本机 | 招了助理、用起来就有；纯演示可用补数脚本的 --team、--sessions |
| 小红书（可选模块） | 账号「${D.xhsAccount.name}」、${D.topics.length} 个选题、${D.drafts.length} 篇稿子、3 篇已发的数据 | 账号在 \`全局/小红书账号/\`；选题、稿子、数据在工作台里 | 补数脚本 |
| 经营（多平台经营） | 样例店铺「${B.SHOP}」五个渠道 ${B.FROM} 到 ${B.TO} 的成交、退款、推广、库存 | \`${B.FOLDER}/\` 五份平台导出表 | 补数脚本，或自己把表拖进“数据 › 导入” |
| 行业资讯（可选模块） | 每天的行业消息 | 不在知识库里 | 在页面上打开来源，让 AI 去取 |

## 补数脚本怎么跑
顺序不能乱：先让老板知识库检查一遍这份示例库（做完升级登记），再用它搭工作台，最后补数。没做过检查就补数，小红书那一段会报“没有这个账号”。

工作台搭好以后，跟 AI 说一句“用老板工作台，给示例工作台补上演示数据”，它会在老板工作台的安装目录里运行：

\`\`\`bash
node scripts/demo-sample-dora.mjs --instance <这份示例库的绝对路径> --demo
\`\`\`

灌之前会自动备份工作台的数据；只认这份标了“课堂虚构示例”的示例库，不会动你自己的知识库。

## 几个容易看混的地方
- 哆啦自己不开网店。「${B.SHOP}」是她评估“经营日报助手”时用的教学样表，只为了让“经营”模块有数可看。
- 联系人和大客户的区别：联系人只有基础信息；大客户多了决策人、喜好、重要日子、商机、应收和关怀。
- 金额：知识库里不写金额；工作台“应收款”“商机”上的数字是示意。
`
}

/** 示例库里要补的全部文件：[相对路径, 内容]。只读数据，不碰磁盘 */
export function kbFiles() {
  const daily = B.build().daily
  return [
    ['工作/近期要事.md', todoMd()],
    [`${INBOX}/README.md`, `# 收件箱\n\n等哆啦确认的事先放这里（课堂虚构）。确认以后把结论写回对应的事项，这里的那份就可以删。\n`],
    ...inboxFiles(),
    [`${REPORTS}/README.md`, `# 报告\n\n总助知秋写的日报和周报（课堂虚构）：日报在 \`日报/\`，周报在 \`周报/\`。每份先说要哆啦定的事，再说进展和风险。\n`],
    ...reportFiles(),
    ...outputFiles(),
    ...accounts.flatMap(accountFiles),
    [xhsAccountFile(D.xhsAccount.name), xhsAccountMd()],
    [`${B.FOLDER}/README.md`, B.readme(daily)],
    ...B.csvFiles(daily).map(([, name, text]) => [`${B.FOLDER}/${name}`, text]),
    ['示例库说明-每个功能看哪里.md', guideMd()],
  ]
}

function xhsAccountMd() {
  const acc = D.xhsAccount
  return `${fm({ 类型: '账号', 平台: '小红书', 名称: acc.name, 小红书号: acc.redId, 定位: '讲给中小企业老板听的 AI 落地实话', 写给谁看: '想用 AI、但不知道从哪下手的小老板', 人设: '自己接项目、自己踩坑的一人公司创始人', 风格: '第一人称“我”，口语，句子短，先说结论；案例具体到一件事', 不碰: '真实客户名、金额、编造的实测数据；“赋能、抓手、闭环”这类词', 状态: '在用', 更新: DAY, 确认: '已确认', 隐私: '内部', 示例: '是' })}# ${acc.name}（课堂虚构）

## 四个内容支柱
${D.pillars.map(([, name, description]) => `- ${name}：${description}`).join('\n')}

## 写法卡（橙子每次写之前先读）
- 第一人称“我”，口语，句子短，先说结论。
- 不用“赋能、抓手、闭环”。
- 案例要具体到一件事。
- 客户只写“一家做五金贸易的公司”这类说法，不写客户名。
- 哆啦改过的稿子和“为什么这么改”记在改稿记录里，写之前先读。
`
}

/** 手写的索引页里补几行入口（补过就不重复） */
function patchIndexes(safe, changed) {
  const append = (rel, has, text) => {
    const file = safe(rel)
    if (!existsSync(file)) return
    const s = readFileSync(file, 'utf8')
    if (s.includes(has)) return
    writeFileSync(file, s.replace(/\n*$/, '\n') + text); changed.push(rel)
  }
  append('README.md', '示例库说明-每个功能看哪里', `- [近期要事](工作/近期要事.md)\n- [示例库说明：每个功能看哪里](示例库说明-每个功能看哪里.md)\n`)
  append('工作/客户/README.md', accounts[0].name, accounts.map((a) => `- [${a.name}](${a.name}/README.md)`).join('\n') + '\n')
  append('data/原始资料/README.md', '经营样表', `\n## 经营样表\n[经营样表-${B.SHOP}](经营样表-${B.SHOP}/README.md)：一家虚构小店五个渠道 30 天的平台导出表，给工作台“经营”模块演示用。\n`)
}

function checkSample(root) {
  if ([realpathSync(homedir()), '/'].includes(root) || root.includes('/iCloud~md~obsidian/')) throw new Error('拒绝写进主目录或真实知识库')
  const agents = join(root, 'AGENTS.md')
  if (!existsSync(agents) || !/课堂虚构示例/.test(readFileSync(agents, 'utf8'))) throw new Error('这不是哆啦的示例库（AGENTS.md 里没有“课堂虚构示例”），未写入')
}

export function writeKb(dir) {
  const root = realpathSync(resolve(dir))
  checkSample(root)
  const safe = makeSafe(root)
  const changed = [], skipped = []
  for (const [rel, text] of kbFiles()) {
    const file = safe(rel)
    if (existsSync(file)) {
      const old = readFileSync(file, 'utf8')
      if (old === text) continue
      // 只覆盖自己写的：经营样表，或者开头标了“示例: 是”、正文标了“课堂虚构”的
      if (!rel.startsWith(B.FOLDER) && !/示例:\s*是|课堂虚构/.test(old)) { skipped.push(rel); continue }
    }
    mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); changed.push(rel)
  }
  patchIndexes(safe, changed)
  return { root, changed, skipped }
}

// ---------- 工作台自己库里的内容 ----------

function resolveSampleInstance(args) {
  const root = realpathSync(resolve(args.instance))
  checkSample(root)
  if (root.startsWith(realpathSync(join(homedir(), '.codex')) + sep) || root.startsWith(join(realpathSync(homedir()), '.claude') + sep)) throw new Error('拒绝写进助手自己的目录')
  const app = realpathSync(resolve(args.app || join(root, '工作台/程序')))
  const pkg = join(app, 'package.json')
  if (!existsSync(pkg) || JSON.parse(readFileSync(pkg, 'utf8')).name !== 'boss-workbench') throw new Error('没找到工作台程序：先用这份示例库把工作台搭起来')
  if (!existsSync(join(root, '工作台/数据/workbench.db'))) throw new Error('没找到工作台的数据库：先把工作台搭起来、打开过一次')
  return { root, app }
}

/** 登记里“位置”表补一行（已有就不动） */
function registerPlace(agents, key, path) {
  if (new RegExp(`^\\|\\s*${key}\\s*\\|`, 'm').test(agents)) return agents
  const anchor = agents.match(/^\|\s*关于我\s*\|.*\|\s*$/m)
  return anchor ? agents.replace(anchor[0], `${anchor[0]}\n| ${key} | ${path} |`) : agents
}

function seedBiz({ run, get, tx, app, safe, env }) {
  const { daily, products, traffic, refunds, ads } = B.build()
  const now = `${DAY}T07:20`
  const mine = B.channels.map((c) => `'${c.id}'`).join(',')
  tx(() => {
    for (const t of ['channel_ads', 'channel_refunds', 'channel_products', 'channel_traffic', 'channel_daily']) run(`DELETE FROM ${t} WHERE channel_id IN (${mine})`)
    run("DELETE FROM biz_ops_log WHERE id LIKE 'op_sy_%'")
    run("DELETE FROM inventory WHERE sku_id LIKE 'sku_sy_%'")
    for (const [id, name, note] of B.warehouses) run('INSERT INTO warehouses (id, name, note) VALUES (:id, :name, :note) ON CONFLICT(id) DO UPDATE SET name = :name, note = :note', { id, name, note })
    B.channels.forEach((c, i) => run('INSERT INTO channels (id, name, kind, owner, warehouse_id, sort, note) VALUES (:id, :name, :kind, :owner, :wh, :sort, :note) ON CONFLICT(id) DO UPDATE SET name = :name, kind = :kind, owner = :owner, warehouse_id = :wh, sort = :sort, note = :note', { id: c.id, name: c.name, kind: c.kind, owner: '店长', wh: c.wh, sort: i, note: `样例店铺「${B.SHOP}」（课堂虚构）` }))
    B.skus.forEach(([id, name, category, spec, price], i) => run("INSERT INTO skus (id, name, category, spec, price, status, launch_date, note, sort) VALUES (:id, :name, :category, :spec, :price, '在售', '2026-09-01', '课堂虚构', :sort) ON CONFLICT(id) DO UPDATE SET name = :name, category = :category, spec = :spec, price = :price, sort = :sort", { id, name, category, spec, price, sort: i }))
    for (const [sku, wh, stock, transit] of B.inventory) run('INSERT INTO inventory (sku_id, warehouse_id, stock, in_transit, safety_days, updated_at) VALUES (:sku, :wh, :stock, :transit, 7, :now)', { sku, wh, stock, transit, now })
    for (const [id, at, channel, who, kind, action] of B.ops) run('INSERT INTO biz_ops_log (id, at, channel_id, who, kind, action, note) VALUES (:id, :at, :channel, :who, :kind, :action, :note)', { id, at, channel, who, kind, action, note: '课堂虚构' })
    B.sources.forEach(([id, name, channel], i) => run(`INSERT INTO data_sources (id, name, kind, feeds, method, schedule, owner, status, last_run_at, last_ok_at, next_run_at, data_through, note, sort, channel_id, inbox_dir)
        VALUES (:id, :name, '平台导出', '经营 · 每日成交、退款、推广', :method, '每天 07:20', '店长', '正常', :now, :now, :next, :through, :note, :sort, :channel, :dir)
        ON CONFLICT(id) DO UPDATE SET name = :name, status = '正常', last_run_at = :now, last_ok_at = :now, next_run_at = :next, data_through = :through, note = :note, channel_id = :channel, inbox_dir = :dir`,
      { id, name, method: `店长每天早上从后台导出，放进 ${B.FOLDER}/；也可以直接拖进“数据 › 导入”`, now, next: '2026-12-10T07:20', through: B.TO, note: `样例店铺「${B.SHOP}」（课堂虚构）`, sort: i, channel, dir: B.FOLDER }))
  })
  // 每日汇总走真的导入（导入记录里看得到这五份表）；哪份没认出来就直接写，数字都以样表为准
  // 天猫、小红书店有几列工作台“拿不准”（支付金额含不含退款、万相台这类叫法），门店没有推广：平时要老板点头，这里替示例数据点了
  const confirm = {
    tmall: ['--map', '支付金额=gmv', '--map', '万相台无界花费=ad_spend', '--map', '万相台无界成交金额=ad_gmv', '--map', '支付新买家数=new_buyers', '--map', '支付老买家数=old_buyers'],
    xhs: ['--map', '支付金额(元)=gmv'],
    store: ['--skip-missing', 'ad_spend', '--skip-missing', 'ad_gmv'],
  }
  const imported = []
  for (const [channel, name] of B.csvFiles(daily)) {
    const r = spawnSync(process.execPath, ['server/cli.ts', 'import', safe(`${B.FOLDER}/${name}`), '--yes', '--channel', channel, ...(confirm[channel] ?? [])], { cwd: app, env, encoding: 'utf8' })
    if (r.status === 0) imported.push(channel)
  }
  tx(() => {
    for (const r of daily) run(`INSERT INTO channel_daily (date, channel_id, gmv, orders, visitors, refund_amount, refund_orders, ad_spend, ad_gmv, new_buyers, old_buyers)
        VALUES (:date, :channel_id, :gmv, :orders, :visitors, :refund_amount, :refund_orders, :ad_spend, :ad_gmv, :new_buyers, :old_buyers)
        ON CONFLICT(date, channel_id) DO UPDATE SET gmv = :gmv, orders = :orders, visitors = :visitors, refund_amount = :refund_amount, refund_orders = :refund_orders, ad_spend = :ad_spend, ad_gmv = :ad_gmv, new_buyers = :new_buyers, old_buyers = :old_buyers`, r)
    for (const r of products) run('INSERT INTO channel_products (date, channel_id, sku_id, units, gmv) VALUES (:date, :channel_id, :sku_id, :units, :gmv)', r)
    for (const r of traffic) run('INSERT INTO channel_traffic (date, channel_id, source, visitors) VALUES (:date, :channel_id, :source, :visitors)', r)
    for (const r of refunds) run('INSERT INTO channel_refunds (date, channel_id, reason, sku_id, orders, amount, batch) VALUES (:date, :channel_id, :reason, :sku_id, :orders, :amount, :batch)', r)
    for (const r of ads) run('INSERT INTO channel_ads (date, channel_id, campaign, spend, clicks, gmv, bid) VALUES (:date, :channel_id, :campaign, :spend, :clicks, :gmv, :bid)', r)
  })
  return { channels: B.channels.length, days: daily.length / B.channels.length, imported_tables: imported.length, gmv_total: Math.round(get(`SELECT SUM(gmv) AS n FROM channel_daily WHERE channel_id IN (${mine})`).n) }
}

const CREED = { 知秋: '答应过的事，一件都不掉地上', 小满: '做了的事，要让客户知道', 橙子: '写出来要像哆啦在说话', 砚舟: '先做最小能用的一版', 听风: '讲一个听得懂的例子，胜过十页概念' }
/** 助理（知识库里的文件夹和花名册）；带对话清单时再写派单记录和演示对话 */
function seedTeam({ put, safe, root, withSessions }) {
  const sessions = [], dispatch = []
  const iso = (day, hm = '09:20') => new Date(`${day}T${hm}:00+08:00`).toISOString()
  const at = (stamp) => new Date(`${stamp}:00+08:00`).toISOString()
  const label = (a) => `${a[2]} ${a[1]}`
  const session = (id, title, cwd, status, factor, last, outputs = [], tool = 'codex') => {
    const seed = sessions.length + 1
    const scale = [0.04, 0.15, 0.45, 1.2, 2.6, 5.8, 0.3][seed % 7] * (1 + seed / 47)
    sessions.push({ id: `${tool}:${id}`, tool, title, cwd, status, started_at: iso('2026-11-19', '08:00'), last_at: last, usage: tool === 'workbuddy' ? [] : usage(factor * scale, seed, last.slice(0, 10) <= DAY ? new Date(Date.parse(last) + 8 * 36e5).toISOString().slice(0, 10) : DAY), outputs })
  }
  const dirs = projects.map((p) => safe(projectDir(p)))
  const kb = (p) => `${projectDir(p)}/README.md`
  for (const [i, p] of projects.entries()) for (const [k, [title, ai, day]] of p.outputs.entries()) {
    const a = assistants[ai], sid = `demo-task-${i + 1}-${k + 1}`, seq = sessions.length + 1
    session(sid, `${label(a)}｜${p.name} · ${title}`, dirs[i], k ? '做完未读' : '做完了', 1 + (i % 4), iso(day, `${10 + seq % 9}:${String(seq * 7 % 60).padStart(2, '0')}`), [safe(`${projectDir(p)}/产出/${title}.md`)])
    dispatch.push(`| ${day} | ${p.name} · ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${kb(p)} | 对方说做完了 | 给出可核对的文件 | 演示记录 |`)
  }
  for (const [n, [pi, ai, title, stamp, decide]] of D.waiting.entries()) {
    const a = assistants[ai], sid = `demo-waiting-${n + 1}`
    session(sid, `${label(a)}｜${title}`, dirs[pi], '在等我', 2 + n, at(stamp))
    dispatch.push(`| ${stamp.slice(0, 10)} | ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${kb(projects[pi])} | 等哆啦回 | ${decide ? '哆啦拍板' : '哆啦确认或按建议推进'} | 演示记录 |`)
  }
  for (const [n, [pi, ai, title, stamp]] of D.running.entries()) {
    const a = assistants[ai], sid = `demo-running-${n + 1}`
    session(sid, `${label(a)}｜${title}`, dirs[pi], '进行中', 3 + n, at(stamp))
    dispatch.push(`| ${DAY} | ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${kb(projects[pi])} | 对方已接手 | 交出可核对的文件 | 演示记录 |`)
  }
  const resident = [['进行中', '2026-12-09T09:28'], ['做完未读', '2026-12-09T08:05'], ['做完了', '2026-12-08T22:10'], ['做完未读', '2026-12-08T20:37'], ['做完了', '2026-12-07T21:48']]
  for (const [i, a] of assistants.entries()) {
    // 身份页补上“老板助理团”现在必填的名字、信条，和隐私（少了工作台会标“待补齐”）
    for (const [rel, text] of assistantFiles(a)) put(rel, text.replaceAll('“现在怎样”', '“当前情况”').replace(/^(名称: (.+)\n)(头像: )/m, `$1名字: $2\n信条: ${CREED[a[1]]}\n$3`).replace(/^(确认: 已确认\n)(示例: 是\n---\n## 我是谁)/m, '$1隐私: 内部\n$2'))
    session(`demo-resident-${i + 1}`, `${label(a)}｜${a[3]}常驻`, root, resident[i][0], i + 1.3, at(resident[i][1]))
  }
  put(`${TEAM}/花名册.md`, `# 花名册（课堂虚构）\n\n| 名字 | 头像 | 职责 | 管什么 |${withSessions ? ' 常驻对话 |' : ''}\n|---|---|---|---|${withSessions ? '---|' : ''}\n${assistants.map((a, i) => `| [[${TEAM}/${a[0]}/IDENTITY.md\\|${a[1]}]] | ${a[2]} | ${a[3]} | ${a[4]} |${withSessions ? ` codex:demo-resident-${i + 1} |` : ''}`).join('\n')}\n`)
  if (!withSessions) return { assistants: assistants.length }
  put(`${TEAM}/总助-知秋/派单记录.md`, `# 派单记录（课堂虚构）\n\n| 哪天 | 什么事 | 交给谁 | 助理 | 对话编号 | 项目 | 到哪一档 | 做完怎么算 | 备注 |\n|---|---|---|---|---|---|---|---|---|\n${dispatch.join('\n')}\n`)
  put('工作台/演示/会话计数.json', JSON.stringify({ demo: true, version: 1, sessions }, null, 2) + '\n')
  return { assistants: assistants.length, sessions: sessions.length, dispatch: dispatch.length }
}

export async function seedInstance(args) {
  const { root, app } = resolveSampleInstance(args)
  const safe = makeSafe(root)
  const manifestRel = '工作台/演示/示例库补数.json'
  const previous = existsSync(safe(manifestRel)) ? JSON.parse(readFileSync(safe(manifestRel), 'utf8')) : null
  const want = { team: !!(args.team || args.sessions), sessions: !!args.sessions }
  if (previous?.complete && previous.version === VERSION && previous.team === want.team && previous.sessions === want.sessions) { console.log(JSON.stringify(previous, null, 2)); console.log('已补过同一版，未重复写入。'); return previous }
  const kb = writeKb(root) // 示例库里该有的内容先补齐（已经有的不动）
  const { backup, dbPath } = beginBackup(safe)
  const changed = [...kb.changed]
  const put = makePut(safe, backup, changed)
  if (want.sessions) isolateEnv(safe, root, dbPath, DAY)
  else Object.assign(process.env, { WORKBENCH_ROOT: root, WORKBENCH_DB: dbPath, DEMO_TODAY: DAY })
  const has = (file) => existsSync(join(app, file))
  const imp = (file) => import(pathToFileURL(join(app, file)).href)
  const db = await imp('server/db.ts'); db.open()
  const { run, get, tx } = db
  const setting = (key, value) => run('INSERT INTO settings(key,value) VALUES (:key,:value) ON CONFLICT(key) DO UPDATE SET value=:value', { key, value })
  const on = new Set(String(get("SELECT value FROM settings WHERE key = 'modules'")?.value ?? '').split(/[,，\s]+/).filter(Boolean))
  setting('demo_today', DAY)
  const counts = {}, notes = []

  // 助理：课上要现场招总助，默认不放；知识库里已经有别的助理就不碰
  if (want.team) {
    const roster = safe(`${TEAM}/花名册.md`)
    if (existsSync(roster) && !/课堂虚构|演示/.test(readFileSync(roster, 'utf8'))) notes.push('知识库里已经有你自己招的助理，没有放示例助理')
    else {
      Object.assign(counts, seedTeam({ put, safe, root, withSessions: want.sessions && has('server/modules/pa/demo-fixture.ts') }))
      const agents = readFileSync(safe('AGENTS.md'), 'utf8')
      const next = registerPlace(agents, '助理', TEAM)
      if (next !== agents) put('AGENTS.md', next)
    }
  }

  if (has('server/modules/pa/reports.ts')) {
    const { registerReport } = await imp('server/modules/pa/reports.ts')
    let n = 0
    for (const [rel] of reportFiles()) { try { registerReport(rel, 'Codex'); n++ } catch (err) { notes.push(`报告没登记上：${rel}（${err.message}）`) } }
    counts.reports = n
    if (want.sessions && counts.sessions) {
      setting('pa_demo_fixture', 'demo-v1')
      tx(() => { for (const t of ['pa_marks', 'pa_outputs', 'pa_usage', 'pa_files', 'pa_sessions', 'pa_state']) run(`DELETE FROM ${t}`) })
      const { scan } = await imp('server/modules/pa/scan.ts'); await scan()
    }
  } else notes.push('没装个人助理：报告、助理、进展没有补')

  if (has('server/modules/xhs/works.ts')) {
    await (await imp('server/module-hooks.ts')).loadHooks()
    const { xhsSeed } = await imp('server/modules/xhs/seed/content.ts')
    run("DELETE FROM import_rules WHERE source_id='src_xhs_notes'"); run("DELETE FROM data_sources WHERE id='src_xhs_notes'")
    tx(() => { for (const table of xhsSeed.tables) run(`DELETE FROM ${table}`) })
    setting('xhs_name', D.xhsAccount.name)
    Object.assign(counts, { xhs: await seedXhs({ imp, run, get, put, safe }, { accountFile: xhsAccountFile, sources: [`${projectDir(projects[6])}/README`] }) })
  } else notes.push('没装小红书：选题、稿件、数据没有补')

  // 经营是核心模块里的一块，开了才补
  if (on.has('biz')) counts.biz = seedBiz({ run, get, tx, app, safe, env: { ...process.env } })
  else notes.push('“经营”没打开：多平台经营没有补（设置里打开以后再跑一次）')

  const hasAccounts = new Set(db.all("SELECT name FROM pragma_table_info('clients')").map((r) => r.name)).has('waiting_on')
  if (hasAccounts) {
    // 搭建时按知识库读进来的同名联系人只有基础信息，换成带明细的这一份
    // 挂在旧那一份上的待办（建联系人时自动生成的“跟进某某”）记下来，换完再挂回去
    const moved = accounts.map((a) => [a.id, db.all('SELECT t.id FROM todos t JOIN clients c ON c.id = t.client_id WHERE c.name = :name AND c.id <> :id', { name: a.name, id: a.id }).map((r) => r.id)])
    tx(() => { for (const a of accounts) run('DELETE FROM clients WHERE name = :name AND id <> :id', { name: a.name, id: a.id }) })
    writeAccountsDb(dbPath, accountKb)
    tx(() => { for (const [id, todos] of moved) for (const todo of todos) run('UPDATE todos SET client_id = :id WHERE id = :todo', { id, todo }) })
    counts.accounts = accounts.length
  } else notes.push('没装大客户管理：四位大客户只有知识库里的档案，明细没有补')

  const result = { demo: true, version: VERSION, complete: true, date: DAY, instance: root, backup, ...want, counts, notes, changed_files: changed }
  mkdirSync(dirname(safe(manifestRel)), { recursive: true }); writeFileSync(safe(manifestRel), JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify(result, null, 2))
  return result
}

async function main() {
  const { values } = parseArgs({ options: { kb: { type: 'string' }, instance: { type: 'string' }, app: { type: 'string' }, demo: { type: 'boolean' }, team: { type: 'boolean' }, sessions: { type: 'boolean' } } })
  if (values.kb && !values.instance) {
    const r = writeKb(values.kb)
    console.log(`示例库补好了：写了 ${r.changed.length} 份${r.skipped.length ? `，${r.skipped.length} 份已有别的内容没动（${r.skipped.join('、')}）` : ''}。位置：${r.root}`)
    return 0
  }
  if (!values.instance || !values.demo) {
    console.error('未写入。用法：\n  往示例库补内容：node scripts/demo-sample-dora.mjs --kb /绝对路径/示例知识库-哆啦的AI工作区\n  给搭好的工作台补数：node scripts/demo-sample-dora.mjs --instance /绝对路径/示例库 --demo [--team] [--sessions]')
    return 1
  }
  await seedInstance(values)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().then((code) => process.exit(code), (err) => { console.error(`未完成：${err.message}`); process.exit(1) })
