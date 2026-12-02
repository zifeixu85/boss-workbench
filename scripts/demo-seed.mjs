#!/usr/bin/env node
// 必须显式 --instance <演示知识库根> --demo；无参数不做任何写入。
import { parseArgs } from 'node:util'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, realpathSync, lstatSync, readdirSync } from 'node:fs'
import { resolve, join, dirname, relative, sep } from 'node:path'
import { homedir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { putRegistration, resolveRegistration, legacyProfiles } from '../template/scripts/registration.mjs'
import { renameSync } from 'node:fs'
import { DAY, assistants, projects, topics, pillars, topicPillars } from './demo-data.mjs'
const { values: args } = parseArgs({ options: { instance: { type: 'string' }, app: { type: 'string' }, demo: { type: 'boolean' } } })
if (!args.instance || !args.demo) { console.log('未写入。仅演示实例：node scripts/demo-seed.mjs --instance /绝对路径/然姐演示库 --demo [--app /绝对路径/程序]'); process.exit(0) }
const root = realpathSync(resolve(args.instance))
const app = realpathSync(resolve(args.app || join(root, '工作台/程序')))
const home = realpathSync(homedir())
if ([home, '/', resolve(home, 'Workspace')].includes(root) || root.includes('/iCloud~md~obsidian/') || root === join(home, '.codex') || root.startsWith(join(home, '.codex') + sep) || root === join(home, '.claude') || root.startsWith(join(home, '.claude') + sep)) throw new Error('拒绝把演示数据写进主目录、真实知识库或真实助手目录')
const packageFile = join(app, 'package.json')
if (!existsSync(packageFile) || JSON.parse(readFileSync(packageFile, 'utf8')).name !== 'boss-workbench') throw new Error('--app 不是工作台实例')
if (app === resolve(import.meta.dirname, '../template')) throw new Error('不能给仓库模板灌数据，请先创建演示实例')
for (const file of ['server/jobs/registry.ts', 'server/modules/pa/demo-fixture.ts', 'server/modules/xhs/works.ts', 'server/modules/codex-chat/hooks.ts']) if (!existsSync(join(app, file))) throw new Error(`先升级并安装 pa、xhs、codex-chat：缺少 ${file}`)
// 内容路径不允许符号链接；依赖目录只读，不遍历。
function checkTree(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, e.name)
    if (file === app || e.name === 'node_modules' || e.name === '.git' || e.name === '备份') continue
    if (e.isSymbolicLink()) throw new Error(`演示实例的内容目录含符号链接，请先改用独立副本：${file}`)
    if (e.isDirectory()) checkTree(file)
  }
}
checkTree(root)
const safe = (rel) => {
  const p = resolve(root, rel)
  if (!p.startsWith(root + sep)) throw new Error('路径越界')
  for (let q = p; q !== root; q = dirname(q)) if (existsSync(q) && lstatSync(q).isSymbolicLink()) throw new Error(`拒绝写符号链接：${q}`)
  return p
}
const manifest = safe('工作台/演示/manifest.json')
const VERSION = 'ranjie-v6'
const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : null
if (previous && !['ranjie-v1', 'ranjie-v2', 'ranjie-v3', 'ranjie-v4', 'ranjie-v5', VERSION].includes(previous.version)) throw new Error('已有其他版本演示包，请另建独立副本，避免混写')
if (previous?.complete && previous.version === VERSION) {
  console.log(readFileSync(manifest, 'utf8')); console.log('已灌过同一版，未重复写入。'); process.exit(0)
}
const oldProfile = resolveRegistration(root).text
if (oldProfile && !/示例:\s*是|课堂虚构|演示数据/.test(oldProfile)) throw new Error('已有知识库未明确标记为虚构示例，拒绝灌入；请使用专用演示副本')
// 老演示包按原登记续写。全新的演示库把助理放在根目录。
const team = oldProfile.match(/^\|\s*助理\s*\|\s*([^|]+?)\s*\|/m)?.[1] || (existsSync(safe('演示资料/助理')) ? '演示资料/助理' : '助理')
if (!team.split('/').every(s => s && !s.startsWith('.') && !/[\\:]/.test(s))) throw new Error('演示助理登记位置无效')
for (const a of assistants) {
  const folder = safe(team + '/' + a[0])
  if (existsSync(folder) && !/示例:\s*是/.test(existsSync(join(folder,'IDENTITY.md')) ? readFileSync(join(folder,'IDENTITY.md'),'utf8') : '')) throw new Error('同名助理已有其他资料，请另选演示副本')
}
const agents = existsSync(safe('AGENTS.md')) ? readFileSync(safe('AGENTS.md'), 'utf8') : ''
putRegistration(agents, '') // Validate the marker pair before changing demo data.
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const backup = safe(`工作台/备份/演示灌入前-${stamp}`)
mkdirSync(backup, { recursive: true })
const dbPath = safe('工作台/数据/workbench.db')
if (existsSync(dbPath)) { const d = new DatabaseSync(dbPath); try { d.prepare('VACUUM INTO ?').run(join(backup, 'workbench.db')) } finally { d.close() } }
const changed = []
function put(rel, text) {
  const file = safe(rel)
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return
  if (existsSync(file)) { const dst = join(backup, '文件', rel); mkdirSync(dirname(dst), { recursive: true }); if (!existsSync(dst)) copyFileSync(file, dst) }
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); changed.push(rel)
}
process.env.WORKBENCH_ROOT = root
process.env.WORKBENCH_DB = dbPath
process.env.DEMO_TODAY = DAY
// 就算配置漏读，脚本内也只指向实例里的空目录，绝不扫描真实 HOME。
process.env.PA_CODEX_HOME = safe('工作台/演示/空Codex')
process.env.PA_WORKBUDDY_HOME = safe('工作台/演示/空WorkBuddy')
process.env.PA_CLAUDE_HOME = safe('工作台/演示/空Claude')
process.env.PA_CLAUDE_APP_DIR = safe('工作台/演示/空ClaudeApp')
process.env.PA_IMAGE_DIRS = safe('工作台/演示/空图片')
const imp = (file) => import(pathToFileURL(join(app, file)).href)
const db = await imp('server/db.ts'); db.open()
const { run, get, all, tx } = db
const setting = (key, value) => run('INSERT INTO settings(key,value) VALUES (:key,:value) ON CONFLICT(key) DO UPDATE SET value=:value', { key, value })
for (const [key, value] of Object.entries({ demo_today: DAY, pa_demo_fixture: 'ranjie-v1', owner: '然姐', business: '山野小铺 · 麦穗烘焙', assistant_on: '1', assistant_engine: 'codex', remind_on: '0', calendar_source: 'off', nav_mode: 'dual' })) setting(key, value)
const { allJobs } = await imp('server/jobs/service.ts')
// 模块 jobs 依赖已加载的 hooks；同时关闭数据源登记和导入规则。
const { loadHooks } = await imp('server/module-hooks.ts'); await loadHooks()
for (const j of await allJobs()) setting(`job_off:${j.id}`, '1')
run("DELETE FROM import_rules WHERE source_id='src_xhs_notes'")
run("DELETE FROM data_sources WHERE id='src_xhs_notes'")
// 明确的虚构演示包拥有整套小红书样例；先备份再重建，避免 ABC 茶社与山野小铺混用。
const { xhsSeed } = await imp('server/modules/xhs/seed/content.ts')
tx(() => { for (const table of xhsSeed.tables) run(`DELETE FROM ${table}`) })
setting('xhs_name', '山野小铺')
// 旧开放收件箱收起，保留历史记录；新演示条目在后面幂等写入。
run("UPDATE inbox SET done_at=:at,result='演示包升级：旧待处理条目已收起' WHERE done_at IS NULL", { at: DAY+'T09:00:00+08:00' })
// 先记未完成状态；中断后可重跑，不能误认为旧 v1 仍然完整。
put('工作台/演示/manifest.json', JSON.stringify({ demo:true, version:VERSION, complete:false, previous_version:previous?.version ?? null, backup },null,2)+'\n')
put('AGENTS.md', putRegistration(agents, `---\n类型: 建库档案\n格式: 老板知识库/2\n示例: 是\n演示日期: ${DAY}\n更新: ${DAY}\n确认: 已确认\n---\n# 然姐的演示知识库\n\n演示数据，全部虚构。两摊生意：山野小铺与麦穗烘焙。旧档案及被覆盖文件已备份。\n\n## 位置\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 02-关于我 |\n| 小红书账号 | 02-关于我/小红书账号 |\n| 小红书稿件 | 13-作品 |\n| 助理 | ${team} |\n| 报告 | 90-持续生长 |\n| 原件 | 99-原始材料 |\n| 收件箱 | 演示资料/收件箱 |\n\n## 成果\n| 项目 | 内容 |\n|---|---|\n| 成果文件夹 | output |\n\n## 我关注的\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\n|---|---|---|---|---|---|---|\n| 项目 | 06-在办的事 | 已确认 | */*.md；*/*/*.md | 名称 | 状态 | 进行中=进行中；等待=进行中；收尾=进行中；已完成=已结束 |\n| 客户 | 04-客户 | 已确认 | *.md | 名称 | 阶段 | 方案中=在谈 |\n\n## 叫法：项目\n| 标准 | 我的叫法 |\n|---|---|\n| 现在 | 现在怎样 |\n| 下一步 | 下一步 |\n| 往来记录 | 往来记录 |\n\n## 报告\n| 报告 | 开关 | 什么时候出 |\n|---|---|---|\n| 日报 | 开 | 每天18:00 |\n| 周报 | 开 | 每周日18:00 |\n| 月报 | 关 | 月底 |\n`))
for (const rel of legacyProfiles(root)) {
  const dest = join(backup, '文件', rel)
  mkdirSync(dirname(dest), { recursive: true }); renameSync(safe(rel), dest)
}
put('02-关于我/USER.md', `---\n类型: 我的档案\n更新: ${DAY}\n确认: 已确认\n示例: 是\n---\n## 我是谁，做什么生意\n然姐（许然），同时经营山野小铺和麦穗烘焙。\n## 现在最看重的两三件事\n知道哪些事等我决定；让两边团队各有负责人。\n## 我的边界：不做什么、哪些不要碰\n不把待确认需求写成对外承诺。\n## 我的说话习惯\n先说结果和需要我决定的事，语气自然。\n`)
put('04-客户/远山科技.md', `---\n类型: 客户\n名称: 远山科技\n阶段: 方案中\n联系人: 王姐\n更新: ${DAY}\n确认: 已确认\n示例: 是\n---\n## 当前判断与下一步\n80份年货团购需求已提出，预算与交期待确认，尚未签约。\n## 往来记录\n- 2026-12-08｜电话｜王姐询问少糖曲奇能否搭配。\n`)
const { createProject, updateProject } = await imp('server/services/projects.ts')
const { createTodo, createEvent } = await imp('server/services/schedule.ts')
const sessions = []; const dispatch = []; const ids = []
const iso = (day, hm = '09:20') => new Date(`${day}T${hm}:00+08:00`).toISOString()
// 稳定的虚构差异：每条对话有独立量级和每日波动，重灌可复现。
const usage = (factor, seed) => Array.from({ length: 21 }, (_, i) => {
  const day = new Date(Date.UTC(2026, 10, 19 + i)).toISOString().slice(0,10)
  return { day, fresh: Math.round((12000 + ((i+seed)%4)*3500)*factor), cached: Math.round((60000 + ((i*seed)%5)*13000)*factor), output: Math.round((1800 + ((i+seed)%3)*450)*factor) }
})
const dayAgo = (n) => new Date(Date.parse(DAY+'T12:00:00Z') - n*864e5).toISOString().slice(0,10)
const session = (id, title, cwd, state, factor, outputs = [], tool = 'codex', explicitDay) => {
  const seed = sessions.length + 1
  const day = explicitDay ?? (state === '进行中' ? DAY : dayAgo([0,1,2,4][seed%4]))
  // 进行中的对话在今天最近 10 分钟；其他对话分散到不同日期和时刻。
  const time = day === DAY ? state === '进行中' ? `09:${22+seed%8}` : `08:${String(seed*7%60).padStart(2,'0')}` : `${10+seed%9}:${String(seed*11%60).padStart(2,'0')}`
  const scale = [0.035,0.13,0.42,1.1,2.7,6.4,0.28][seed%7] * (1+seed/53)
  return { id: `${tool}:${id}`, tool, title, cwd, status: state, started_at: iso('2026-11-19','08:00'), last_at: iso(day,time), usage: usage(factor*scale,seed).filter(u => u.day <= day), outputs }
}
for (const [i, p] of projects.entries()) {
  const [team, name, status, owner, due, current, next, logs, out1, out2] = p
  const path = `06-在办的事/${team}/${name}.md`; const workdir = safe(`演示资料/项目工作/${name}`)
  mkdirSync(workdir, { recursive: true })
  const oldOutputs = [out1,out2].some(title => existsSync(join(workdir,title+'.md')))
  const outputDir = '演示资料/项目工作/' + name + (oldOutputs ? '' : '/output')
  put(path, `---\n类型: 项目\n名称: ${name}\n状态: ${status}\n负责人: ${owner}\n来源:\n  - ${JSON.stringify('[['+outputDir+'/'+out1+']]')}\n  - ${JSON.stringify('[['+outputDir+'/'+out2+']]')}\n截止: ${due}\n更新: ${DAY}\n确认: 已确认\n隐私: 内部\n示例: 是\n工作文件夹:\n  - ${JSON.stringify(workdir)}\n---\n# ${name}\n\n## 现在怎样\n${current}\n\n## 下一步\n- ${next}\n\n## 往来记录\n${logs.map((l,k) => `- 2026-12-${String(3+k*2).padStart(2,'0')}｜团队沟通｜${l}`).join('\n')}\n\n## 来源\n- [[${outputDir}/${out1}]]\n- [[${outputDir}/${out2}]]\n`)
  const existing = get('SELECT id FROM projects WHERE kb_path=:path OR name=:name ORDER BY CASE WHEN kb_path=:path THEN 0 ELSE 1 END LIMIT 1', {path,name})
  const input = { name, stage: ['等待','收尾'].includes(status) ? status === '收尾' ? '收尾' : '进行中' : status, owner, due, kb_path: path, next_step: next, waiting_on: status === '等待' ? owner : null, risk: status === '等待' ? current : null, goal: `把${name}推进到下一节点（虚构演示）` }
  const project = existing ? updateProject(existing.id,input,'Codex').project : createProject(input,'Codex').project; ids.push(project.id)
  for (const [k, output] of [out1, out2].entries()) {
    const rel = `${outputDir}/${output}.md`
    put(rel, `---\n类型: 产出\n示例: 是\n更新: ${dayAgo(20-i*2-k)}\n---\n# ${output}\n\n${current}\n\n## 已核对的内容\n${logs.slice(0,3).map((l) => '- '+l).join('\n')}\n\n## 下一步\n${next}\n\n这是课堂虚构产出，尚不代表真实业务执行。\n`)
    const a = assistants[(i+k)%4]; const sid = `demo-task-${i+1}-${k+1}`
    sessions.push(session(sid, `${a[2]} ${a[1]}｜${name} · ${output}`, workdir, k ? '做完未读' : '做完了', 1+(i%5), [safe(rel)], 'codex', dayAgo(20-i*2-k)))
    dispatch.push(`| ${dayAgo(20-i*2-k)} | [[${path.replace(/\.md$/,'')}]] · ${output} | ${a[1]} | ${a[0]} | codex:${sid} | ${path} | 对方说做完了 | 给出可核对的文件 | 演示记录 |`)
    const todoTitle = `${name}：${k ? '核对'+output : next.replace(/[。，].*$/,'')}`
    if (!get('SELECT id FROM todos WHERE source=:source AND title=:title', { source:'然姐演示包 v1', title:todoTitle })) createTodo({ title:todoTitle, project_id:project.id, owner:k ? '然姐' : owner, due:`2026-12-${String(10+(i%10)).padStart(2,'0')}`, priority:i<3?'重要':'普通', status:['待办','进行中','等别人'][i%3], source:'然姐演示包 v1', note:'虚构课堂演示' },'Codex')
  }
  const title = `${name} · 进度碰头`
  const event = { title, project_id:project.id, start:`${i<3?DAY:dayAgo(-(i-2))}T${i<3?['10:00','14:00','16:00'][i]:'10:00'}`, end:`${i<3?DAY:dayAgo(-(i-2))}T${i<3?['10:30','14:30','16:30'][i]:'10:30'}`, kind:'内部', location:team==='实体店'?'麦穗烘焙后场':'线上', note:'然姐演示包 v1' }
  const oldEvent = get('SELECT id FROM events WHERE title=:title AND note=:note', { title, note:event.note })
  if (oldEvent) { const { updateEvent } = await imp('server/services/schedule.ts'); updateEvent(oldEvent.id,event,'Codex') }
  else createEvent(event,'Codex')
  // 近期跟进独立于已做完的历史产出；历史用量不延伸到会话结束之后。
  if (i<7) {
    const a=assistants[i%4], sid=`demo-followup-${i+1}`
    sessions.push(session(sid, `${a[2]} ${a[1]}｜${name} · 后续核对`,workdir,i%2?'在等我':'进行中',i+1))
    dispatch.push(`| ${DAY} | ${name}后续核对 | ${a[1]} | ${a[0]} | codex:${sid} | ${path} | 对方已接手 | 核对下一步 | 演示记录 |`)
  }
}
for (const [i,a] of assistants.entries()) {
  const base = `${team}/${a[0]}`
  put(`${base}/AGENTS.md`, `你是${a[1]}，然姐的${a[3]}。依次读 [身份](./IDENTITY.md)、[做事规则](./SOUL.md)、[记忆](./MEMORY.md)。\n`)
  put(`${base}/IDENTITY.md`, `---\n类型: 角色\n名称: ${a[1]}\n头像: ${a[2]}\n职责: ${a[3]}\n管什么: ${a[4]}\n不管什么: 未确认的商务承诺\n怎么叫: 叫${a[1]}\n能做什么: 读取资料、写草稿、登记进展\n总协调: ${a[5]}\n更新: ${DAY}\n确认: 已确认\n示例: 是\n---\n## 我是谁\n我是然姐的${a[3]}${a[1]}。\n## 我怎么称呼你\n然姐。\n## 我管什么，不管什么\n${a[4]}；需要然姐定的先列清楚。\n`)
  put(`${base}/SOUL.md`, `---\n类型: 角色\n更新: ${DAY}\n示例: 是\n---\n${['我怎么想','我怎么说话','我会说的，和我绝不说的','什么时候我会反对你','每次开始先读什么','我能自己做的','要先问你的','我不做的'].map((x)=>`## ${x}\n先查对应项目和来源，再说结论；没有证据的留待确认。`).join('\n\n')}\n\n## 定期要做的\n任务由执行方运行，工作台只登记。每次结束用 automation-record 回报实际时间、结果、条数和本次对话编号；改时刻到 Codex 自动化里改。\n`)
  put(`${base}/MEMORY.md`, `---\n类型: 记忆\n更新: ${DAY}\n示例: 是\n---\n- 2026-12-03｜电商先找阿杰，门店先找芳芳。\n- 2026-12-06｜礼盒需求要写清数量与交期是否已确认。\n- 2026-12-08｜给然姐的汇总先说待定事项。\n`)
  sessions.push(session(`demo-resident-${i+1}`,`${a[2]} ${a[1]}｜${a[3]}常驻`,root,i%2?'做完未读':'在等我',i+1))
}
put(`${team}/花名册.md`, `# 花名册（演示）\n\n| 名字 | 头像 | 职责 | 管什么 | 常驻对话 |\n|---|---|---|---|---|\n${assistants.map((a,i)=>`| [[${team}/${a[0]}/IDENTITY.md\\|${a[1]}]] | ${a[2]} | ${a[3]} | ${a[4]} | codex:demo-resident-${i+1} |`).join('\n')}\n`)
put(`${team}/总助-知秋/派单记录.md`, `# 派单记录（演示）\n\n| 哪天 | 什么事 | 交给谁 | 助理 | 对话编号 | 项目 | 到哪一档 | 做完怎么算 | 备注 |\n|---|---|---|---|---|---|---|---|---|\n${dispatch.join('\n')}\n| ${DAY} | 店庆海报素材清单 | 青禾 | 内容-青禾 | workbuddy:demo-workbuddy-1 | | 对方说做完了 | 素材清单 | 演示 |\n| ${dayAgo(8)} | 黄油规格复核 | 砚舟 | 采购-砚舟 | claude:demo-claude-1 | 06-在办的事/实体店/黄油与面粉补货.md | 对方说做完了 | 规格清单 | 演示 |\n`)
sessions.push(session('demo-unclassified','临时资料整理（尚未归类）',safe('演示资料/临时'),'做完未读',1))
sessions.push(session('demo-claude-1','黄油规格复核',safe('演示资料/项目工作/黄油与面粉补货'),'做完未读',2,[safe('演示资料/项目工作/黄油与面粉补货/供应商询价记录.md')],'claude',dayAgo(8)))
for (const [i, title] of ['店庆海报素材清单', '黄油到货核对', '临时文件归整'].entries()) {
  const s = session(`demo-workbuddy-${i+1}`, title, i === 1 ? safe('演示资料/项目工作/黄油与面粉补货') : safe('演示资料/临时'), '做完未读', 1, [], 'workbuddy')
  s.usage = []; sessions.push(s)
}
put('工作台/演示/会话计数.json', JSON.stringify({ demo:true, version:1, sessions },null,2)+'\n')
// 演示实例只展示夹具；已有索引已随数据库备份，可恢复，真实源文件不动。
tx(()=>{ for (const t of ['pa_marks','pa_outputs','pa_usage','pa_files','pa_sessions','pa_state']) run(`DELETE FROM ${t}`) })
const { scan } = await imp('server/modules/pa/scan.ts'); await scan()
const { registerReport } = await imp('server/modules/pa/reports.ts')
const reportBody = (kind,period,index) => {
  const path=(i)=>`06-在办的事/${projects[i][0]}/${projects[i][1]}.md`
  const links=(i)=>`[项目](/focus/-?o=${encodeURIComponent(path(i))}) · [原对话（演示）](/progress?s=codex:demo-task-${i+1}-1)`
  const summary=['先把两摊生意的负责人和下一步理清','礼盒和圣诞预订都有了第一批可核对的材料','三件事还差然姐拍板，其余按各自负责人推进'][index%3]
  return `---\n类型: ${kind}\n期间: ${period}\n写的人: 知秋\n更新: ${DAY}\n确认: 待确认\n隐私: 内部\n示例: 是\n---\n# ${summary}\n\n## 一句话\n${kind} ${period}：${summary}。以下均为虚构演示。\n\n## 要你定的事\n1. 双12活动价：备货表已齐，需要然姐定两档价格。${links(0)}\n2. 周末兼职：时薪和试班时段待定。${links(5)}\n\n## 这一期的进展（按项目）\n${[0,1,2,3,6,8].map((i)=>`### ${projects[i][1]}\n${index===0?'这一期先明确负责人，整理现有资料和待核对事项。':index===1?'已做出第一版资料，正在根据团队反馈核对。':projects[i][5]} ${links(i)}`).join('\n\n')}\n\n## 卡住的和风险\n- 包装盒到货日期未确认，可能影响礼盒拍摄。${links(1)}\n- 续租维修责任还没谈清。${links(4)}\n\n## 下一期要做的\n- 阿杰复核活动价与库存，芳芳核对圣诞取件安排。\n- 青禾继续改两篇礼盒稿，砚舟追黄油到货日。\n`
}
for (const [i,period] of ['2026-W47','2026-W48','2026-W49'].entries()) { const rel=`90-持续生长/周报/${period}.md`;put(rel,reportBody('周报',period,i));registerReport(rel,'Codex') }
for (let n=3;n<=9;n++) { const period=`2026-12-${String(n).padStart(2,'0')}`;const rel=`90-持续生长/日报/${period}.md`;put(rel,reportBody('日报',period,n-3));registerReport(rel,'Codex') }
const { registerAutomation, recordAutomation } = await imp('server/jobs/registry.ts')
const automations=[['lark','飞书日程和妙记','每天 08:00','飞书日程与妙记',{folders:['门店排班','团队周会']}],['mail','邮件整理','每天 08:30','演示邮箱',{folders:['采购报价','订单通知']}],['wechat','微信聊天读取','每天 09:00、17:30','本机微信快照',{people:['阿杰','芳芳','王姐','周总'],groups:['山野小铺运营','麦穗门店班组']}],['report','日报周报','每天 18:00；周日 18:30 周报','项目、派单与报告',{folders:['06-在办的事',team]}],['news','行业资讯','每天 07:30','零售与烘焙资讯',{note:'虚构资讯来源，未联网采集'}]]
for(const [i,[key,name,schedule,source,scope]] of automations.entries()) {
 const id=`demo.${key}`;const next=['2026-12-10T08:00:00+08:00','2026-12-10T08:30:00+08:00','2026-12-09T17:30:00+08:00','2026-12-09T18:00:00+08:00','2026-12-10T07:30:00+08:00'][i]
 registerAutomation({id,name,runner:'Codex 自动化（演示登记）',source,schedule:`${schedule}（Asia/Shanghai）`,scope,stale_hours:30,next_run_at:next})
 if(i===4) continue // 明确展示一条从未运行的登记
 const hm=['08:00','08:30','09:00','18:00'][i]; const end=['08:03','08:33','09:03','18:03'][i]
 for(let day=7;day<=(i===3?8:9);day++) recordAutomation(id,{run_key:`demo-${DAY}-${day}`,status:i===1&&day>=8?'失败':'成功',started_at:iso(`2026-12-0${day}`,hm),finished_at:iso(`2026-12-0${day}`,end),rows_count:i===1&&day>=8?0:5+i*7,note:i===1&&day>=8?'演示失败：邮箱连接超时，待执行方重新连接':'演示回报：已整理新增记录',session_ids:[`codex:demo-task-${i+1}-1`],next_run_at:next})
}
// 首页三件待确认事项均对应当前人物和项目。
for (const [i,text] of ['知秋：双12两档活动价等然姐确认，阿杰已补齐备货表。','青禾：山野小铺今天的送同事礼物稿已排18:00，等然姐看第三版。','砚舟：黄油规格对照已整理，请然姐确认采购范围。'].entries()) {
  put(`演示资料/收件箱/${['双12活动价待确认','山野小铺今日稿待看','黄油采购范围待确认'][i]}.md`, `---\n类型: 待确认\n示例: 是\n更新: ${DAY}\n---\n${text}\n`)
  run(`INSERT INTO inbox(id,text,source,kind,project_id,created_at) VALUES (:id,:text,'然姐演示包 v2','材料',:project,:at)
    ON CONFLICT(id) DO UPDATE SET text=:text,project_id=:project,done_at=NULL,result=NULL,created_at=:at`, { id:`demo-inbox-${i+1}`,text,project:ids[[0,8,7][i]],at:iso(DAY,`09:0${i}`) })
}
for (const [i,[id,name,description]] of pillars.entries()) run('INSERT INTO content_pillars(id,name,description,sort) VALUES (:id,:name,:description,:sort)',{id,name,description,sort:i})
const { listAccounts } = await imp('server/modules/xhs/accounts.ts')
for (const account of listAccounts()) if (account.name !== '山野小铺') {
  const text=readFileSync(safe(account.path),'utf8')
  put(account.path,/^状态:/m.test(text) ? text.replace(/^状态:.*$/m,'状态: 停用') : text.replace(/^---\n/,'---\n状态: 停用\n'))
}
put('02-关于我/小红书账号/山野小铺.md', `---\n类型: 账号\n平台: 小红书\n名称: 山野小铺\n小红书号: shanye_demo_only\n定位: 把伴手礼和日常零食挑得明白\n写给谁看: 准备年末礼物的上班族\n人设: 小铺里愿意把细节说清的人\n风格: 自然聊天，具体，不夸大\n不碰: 虚假功效、编造实测、冒充真实用户\n状态: 在用\n更新: ${DAY}\n确认: 已确认\n隐私: 内部\n示例: 是\n---\n# 山野小铺（课堂虚构）\n\n## 四个内容支柱\n${pillars.map(([,name,description])=>'- '+name+'：'+description).join('\n')}\n`)
run(`INSERT INTO xhs_account(id,name,red_id,bio,positioning,followers,likes_saves,owner,updated_at) VALUES ('demo-ranjie','山野小铺','shanye_demo_only','课堂虚构账号','伴手礼与日常零食',3268,18240,'青禾',:day) ON CONFLICT(id) DO NOTHING`,{day:DAY})
const { addTopics }=await imp('server/modules/xhs/topics.ts');const { saveWork }=await imp('server/modules/xhs/works.ts')
const added=addTopics(topics.map((title,i)=>({title,pillar:pillars[topicPillars[i]][1],source:['知识库客户常问','评论区问题','复盘建议','热点和节气'][topicPillars[i]],reason:'来自课堂虚构小铺的常见问题',angle:'用具体场景讲清楚'})),{date:DAY,by:'青禾',actor:'Codex',scoped:true,account:'山野小铺'})
const pieces=[...added.added,...added.reused]
for(const [i,p] of pieces.entries()) {
 if(i>=6) continue
 for(let v=1;v<=3;v++) {
  if(get('SELECT id FROM xhs_versions WHERE piece_id=:id AND version=:v',{id:p.id,v}))continue
  saveWork({title:p.title,summary:'虚构演示稿，保留从初稿到改稿的过程',cover_text:p.title,pages:[{role:'封面',text:p.title},{role:'内容',text:'先想清楚送给谁，再看怎么分、怎么带。'},{role:'内容',text:v===1?'列出选择清单。':v===2?'把清单换成三个日常问题。':'补上收纳与物流提醒，语气再轻一点。'}],body:`最近小铺常遇到一个问题：${p.title}。\n\n我们会先问，你准备放在哪里、和几个人一起吃、有没有需要单独照顾的口味。想清这三件事，再挑规格就省心很多。\n\n${v===1?'第一版先把要点列清。':v===2?'第二版：减少产品介绍，多讲办公室分装的例子。':'第三版：补充小包装的收纳提醒；照片和具体规格发布前还需核对。'}\n\n课堂虚构演示文案，不代表真实发布。`,tags:['年货礼盒','小铺日常','伴手礼'],sources:['06-在办的事/电商/年货坚果礼盒上新']},{id:p.id,by:'青禾',actor:'Codex',account:'山野小铺'})
 }
 if(i>=3) run("UPDATE xhs_pieces SET status='待发布',scheduled_date=:day,scheduled_time='18:00',memo='青禾负责，课堂虚构排期' WHERE id=:id",{id:p.id,day:dayAgo(-(i-3)*2)})
 if(i<3) {
  const note=`demo-note-${i+1}`;const published=`2026-12-0${3+i}T18:00`
  run("UPDATE xhs_pieces SET status='已发布',published_at=:published,note_id=:note,memo='虚构演示发布记录，无真实发布链接' WHERE id=:id",{id:p.id,published,note})
  run("INSERT INTO xhs_notes(id,title,kind,published_at,pillar_id,cover_text,summary,tags) VALUES (:id,:title,'图文',:published,:pillar,:title,'课堂虚构数据','[]') ON CONFLICT(id) DO NOTHING",{id:note,title:p.title,published,pillar:pillars[topicPillars[i]][0]})
  run("INSERT OR REPLACE INTO xhs_note_stats(note_id,traffic,impressions,reads,likes,saves,comments,shares,new_followers,spend,stats_date) VALUES (:id,'自然',:impressions,:reads,:likes,:saves,:comments,:shares,:followers,0,:day)",{id:note,impressions:12000+i*8600,reads:2400+i*1750,likes:142+i*86,saves:89+i*70,comments:17+i*12,shares:11+i*8,followers:23+i*14,day:DAY})
  for(let d=1;d<=4;d++)run("INSERT OR REPLACE INTO xhs_note_daily(note_id,traffic,day,date,impressions,reads,likes,saves,comments,new_followers,spend) VALUES (:id,'自然',:d,:date,:impressions,:reads,:likes,:saves,:comments,:followers,0)",{id:note,d,date:`2026-12-${String(2+i+d).padStart(2,'0')}`,impressions:(3000+i*2100)*d,reads:(600+i*430)*d,likes:(35+i*21)*d,saves:(22+i*17)*d,comments:(4+i*3)*d,followers:(5+i*3)*d})
 }
}
// 第四篇本周排期仍处于选题阶段，和三篇已有稿的待发布状态区分。
run("UPDATE xhs_pieces SET status='已选',scheduled_date=:day,scheduled_time='12:00' WHERE id=:id",{id:pieces[8].id,day:dayAgo(-1)})
put('工作台/演示/先读我.md',`# 然姐演示实例\n\n全部内容与数字虚构，固定日期 ${DAY}。对话和用量来自本目录“会话计数.json”，不读取真实 Codex、Claude Code、WorkBuddy 记录；不存在的夹具会报错，不回退。演示对话链接只打开工作台进展，不进入真实 Codex。内嵌 Codex 只保留入口，未生成对话。\n\n灌入前备份：${backup}\n\nv1、v2、v3 可直接升级到 v4，同一版重跑是空操作。小红书样例整体重建，旧收件箱收起，旧小红书数据源与规则移除；数据库和文件先备份。请在工作台停止时灌入。恢复请先停服务，用备份中的数据库和文件替换，并移除 manifest 后再重新准备；不要把此实例当生产库。\n`)
const result={demo:true,version:VERSION,previous_version:previous?.version ?? null,complete:true,date:DAY,instance:root,app,backup,counts:{projects:projects.length,todos:20,events:10,weekly_reports:3,daily_reports:7,assistants:assistants.length,dispatch:dispatch.length+2,sessions:sessions.length,automations:automations.length,topics:pieces.length,drafts:6,versions:18,published:3},changed_files:changed}
put('工作台/演示/manifest.json',JSON.stringify(result,null,2)+'\n')
console.log(JSON.stringify(result,null,2))
