// 哆啦演示夹具（dora-v1）。由 demo-seed.mjs 调用；保护规则在 demo-guard.mjs。
// 只灌全新或已灌过哆啦的虚构实例；遇到其他演示包的 manifest 一律拒绝，避免两套人物混写。
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { putRegistration, resolveRegistration, legacyProfiles } from '../template/scripts/registration.mjs'
import { resolveInstance, makeSafe, beginBackup, makePut, isolateEnv } from './demo-guard.mjs'
import * as D from './demo-data-dora.mjs'

export const VERSION = 'dora-v1'
const { DAY, OWNER, SOURCE, assistants, projects } = D
const TEAM = '助理'
const iso = (day, hm = '09:20') => new Date(`${day}T${hm}:00+08:00`).toISOString()
const at = (stamp) => new Date(`${stamp}:00+08:00`).toISOString()
const dayAgo = (n) => new Date(Date.parse(DAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10)
const projectPath = (p) => `06-在办的事/${p.group}/${p.name}.md`
const link = (path) => `[项目](/focus/-?o=${encodeURIComponent(path)})`

// 稳定的虚构用量：每条对话独立量级和每日波动，重灌可复现；日桶不越过结束日。
export function usage(factor, seed, lastDay) {
  return Array.from({ length: 21 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 19 + i)).toISOString().slice(0, 10)
    return { day, fresh: Math.round((11000 + ((i + seed) % 4) * 3300) * factor), cached: Math.round((52000 + ((i * seed) % 5) * 12000) * factor), output: Math.round((1600 + ((i + seed) % 3) * 420) * factor) }
  }).filter((u) => u.day <= lastDay)
}

function preflight(args) {
  const { root, app } = resolveInstance(args)
  const safe = makeSafe(root)
  const manifest = safe('工作台/演示/manifest.json')
  const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : null
  if (previous && previous.version !== VERSION) throw new Error(`这个实例已灌过 ${previous.version} 演示包；哆啦夹具请另建独立副本，避免两套人物混写`)
  const oldProfile = resolveRegistration(root).text
  if (oldProfile && !/示例:\s*是|课堂虚构|演示数据/.test(oldProfile)) throw new Error('已有知识库未明确标记为虚构示例，拒绝灌入；请使用专用演示副本')
  for (const a of assistants) {
    const folder = safe(`${TEAM}/${a[0]}`)
    if (existsSync(folder) && !/示例:\s*是/.test(existsSync(join(folder, 'IDENTITY.md')) ? readFileSync(join(folder, 'IDENTITY.md'), 'utf8') : '')) throw new Error('同名助理已有其他资料，请另选演示副本')
  }
  const agents = existsSync(safe('AGENTS.md')) ? readFileSync(safe('AGENTS.md'), 'utf8') : ''
  putRegistration(agents, '') // 先验证标记对，再改数据。
  return { root, app, safe, manifest, previous, agents }
}

function registration() {
  return `---\n类型: 建库档案\n格式: 老板知识库/2\n示例: 是\n演示日期: ${DAY}\n更新: ${DAY}\n确认: 已确认\n---\n# 哆啦的演示知识库\n\n演示数据，全部虚构。一人公司「哆啦 AI 工作室」：三家客户的 AI 落地、自己的内容、黑客松、小产品和两门课程。旧档案及被覆盖文件已备份。\n\n## 位置\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 02-关于我 |\n| 小红书账号 | 02-关于我/小红书账号 |\n| 小红书稿件 | 13-作品 |\n| 助理 | ${TEAM} |\n| 报告 | 90-持续生长 |\n| 原件 | 99-原始材料 |\n| 收件箱 | 演示资料/收件箱 |\n\n## 成果\n| 项目 | 内容 |\n|---|---|\n| 成果文件夹 | output |\n\n## 我关注的\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\n|---|---|---|---|---|---|---|\n| 项目 | 06-在办的事 | 已确认 | */*.md；*/*/*.md | 名称 | 状态 | 进行中=进行中；等待=进行中；收尾=进行中；已完成=已结束 |\n| 客户 | 04-客户 | 已确认 | *.md | 名称 | 阶段 | 方案中=在谈；交付中=合作中 |\n\n## 叫法：项目\n| 标准 | 我的叫法 |\n|---|---|\n| 现在 | 现在怎样 |\n| 下一步 | 下一步 |\n| 往来记录 | 往来记录 |\n\n## 报告\n| 报告 | 开关 | 什么时候出 |\n|---|---|---|\n| 日报 | 开 | 每天18:00 |\n| 周报 | 开 | 每周日18:00 |\n| 月报 | 关 | 月底 |\n`
}

const USER_MD = `---\n类型: 我的档案\n更新: ${DAY}\n确认: 已确认\n示例: 是\n---\n## 我是谁，做什么生意\n哆啦，一人公司「哆啦 AI 工作室」的创始人，在上海，主要给中小企业做 AI 落地。同时在做五条线：三家客户的 AI 落地、自己的内容（公众号「哆啦的 AI 笔记」、小红书「哆啦聊 AI 落地」）、沪上 AI 黑客松、自己的产品「AI 剪辑台」（本地运行、对话驱动的口播视频剪辑台）、两门培训课程。\n## 现在最看重的两三件事\n答应客户的事别掉地上；有进展及时同步客户；内容像我说话。\n## 我的边界：不做什么、哪些不要碰\n报价、合同、对客户的承诺、对外发布，助理只能起草，由我拍板。对客户说的话、报价和交付日期必须我自己过目。\n## 我的说话习惯\n先出最小可用版本，再一点点加。先说结论，句子短，不用“赋能、抓手、闭环”，案例具体到一件事。\n`

function clientMd(c) {
  const links = projects.filter((p) => p.client === c.name).map((p) => `- [[${projectPath(p).replace(/\.md$/, '')}|${p.name}]]`).join('\n')
  const sources = projects.filter((p) => p.client === c.name).map((p) => `  - ${JSON.stringify(`[[${projectPath(p).replace(/\.md$/, '')}]]`)}`).join('\n')
  return `---\n类型: 客户\n名称: ${c.name}\n阶段: ${c.stage}\n联系人: ${c.contact}\n上次联系: ${c.last}\n下次跟进: ${c.next}\n来源:\n${sources}\n更新: ${DAY}\n确认: 已确认\n隐私: 内部\n示例: 是\n---\n# ${c.name}\n\n## 当前判断与下一步\n${c.judge}\n\n## 在办的事\n${links}\n\n## 往来记录\n${c.logs.map(([d, k, t]) => `- ${d}｜${k}｜${t}`).join('\n')}\n`
}

const originalPath = (rel) => `99-原始材料/${rel}`
/** 项目档案：来源写原件（99-原始材料/…），工作文件夹写相对知识库根目录的路径，不写本机绝对路径 */
function projectMd(p, sources, workdir) {
  const client = p.client ? `客户: ${JSON.stringify(`[[04-客户/${p.client}]]`)}\n` : ''
  const src = sources.map(originalPath)
  return `---\n类型: 项目\n名称: ${p.name}\n状态: ${p.status}\n负责人: ${p.owner}\n${client}来源:\n${src.map((r) => `  - ${JSON.stringify(`[[${r}]]`)}`).join('\n')}\n截止: ${p.due}\n更新: ${DAY}\n确认: 已确认\n隐私: 内部\n示例: 是\n工作文件夹:\n  - ${JSON.stringify(workdir)}\n---\n# ${p.name}\n\n## 现在怎样\n${p.current}\n\n## 下一步\n- ${p.next}\n\n## 往来记录\n${p.logs.map(([d, k, t]) => `- ${d}｜${k}｜${t}`).join('\n')}\n\n## 来源\n${src.map((r) => `- [[${r}]]`).join('\n')}\n`
}

export function assistantFiles(a) {
  const [folder, name, emoji, role, scope, lead] = a
  const askFirst = '报价、合同、对客户的承诺、对外发布，我只起草，由哆啦拍板；对客户说的话和交付日期先给哆啦过目。'
  const soul = {
    我怎么想: '先查对应项目和来源，再说结论；没有证据的留待确认。',
    我怎么说话: '先说结论和要哆啦定的事，句子短，不用“赋能、抓手、闭环”。',
    '我会说的，和我绝不说的': '会说：哪件事卡在哪、谁在等。绝不说：没核对过的进度和承诺。',
    什么时候我会反对你: '答应客户的事快过期、或者有进展还没同步客户时，我会直接提醒。',
    每次开始先读什么: '先读 MEMORY、负责项目的“现在怎样”和最近的往来记录。',
    我能自己做的: '读资料、写草稿、整理会议要求、登记进展。',
    要先问你的: askFirst,
    我不做的: '不替哆啦对外发消息、不发布、不写金额。',
  }
  const memory = {
    知秋: ['2026-11-25｜远山二期启动会约定“有进展就同步”王姐，至少一周一次。', '2026-12-02｜青禾会上答应芳芳给新课程咨询话术。', '2026-12-08｜给哆啦的汇总先说要她定的事，再说进展。'],
    小满: ['2026-12-02｜王姐是项目对接人，周总拍板；进展先给哆啦过目再发。', '2026-12-04｜二期用王姐给的 50 条历史问答测，结果记进测试结果摘要。', '2026-12-07｜周报汇总的报价只写“待报价”或“三档方案见草稿”。'],
    橙子: ['2026-12-05｜写之前先读改稿记录。', '2026-12-07｜哆啦删了两处“赋能”：开头先说结论。', '2026-12-08｜对外写客户只写“一家做五金贸易的公司”这类说法，不写客户名。'],
    砚舟: ['2026-12-05｜AI 剪辑台需求池按三类整理；试用反馈待整理，不写下载量和用户数。', '2026-12-07｜青禾 v2 每步交互一句话。', '2026-12-08｜黑客松只留“会后五分钟出待办”。'],
    听风: ['2026-12-04｜江城大学学生想看从零做起的例子。', '2026-12-06｜内训练习题用一期试用里真实问过的问题（已脱敏）。', '2026-12-08｜第 3 讲案例最晚 12/9 定。'],
  }[name]
  const files = {
    'AGENTS.md': `你是${name}，哆啦的${role}。依次读 [身份](./IDENTITY.md)、[做事规则](./SOUL.md)、[记忆](./MEMORY.md)。\n`,
    'IDENTITY.md': `---\n类型: 角色\n名称: ${name}\n头像: ${emoji}\n职责: ${role}\n管什么: ${scope}\n不管什么: 报价、合同、对客户的承诺和对外发布的拍板\n怎么叫: 叫${name}\n能做什么: 读取资料、写草稿、登记进展\n总协调: ${lead}\n更新: ${DAY}\n确认: 已确认\n示例: 是\n---\n## 我是谁\n我是哆啦的${role}${name}。\n## 我怎么称呼你\n哆啦。\n## 我管什么，不管什么\n${scope}；需要哆啦定的先列清楚。\n`,
    'SOUL.md': `---\n类型: 角色\n更新: ${DAY}\n示例: 是\n---\n${Object.entries(soul).map(([h, t]) => `## ${h}\n${t}`).join('\n\n')}\n\n## 定期要做的\n任务由执行方运行，工作台只登记。每次结束用 automation-record 回报实际时间、结果、条数和本次对话编号；改时刻到 Codex 自动化里改。\n`,
    'MEMORY.md': `---\n类型: 记忆\n更新: ${DAY}\n示例: 是\n---\n${memory.map((m) => '- ' + m).join('\n')}\n`,
  }
  if (name === '知秋') files['路由表.md'] = `# 哪类事交给谁（演示）\n\n| 什么事 | 交给谁 |\n|---|---|\n| 远山科技的需求、会议纪要、内训协调 | 小满（她再分给开发和文档） |\n| 公众号、小红书 | 橙子 |\n| AI 剪辑台、黑客松、青禾 v2 交互 | 砚舟 |\n| 江城大学课件、远山内训课件 | 听风 |\n| 报价、合同、对外承诺 | 只起草，交哆啦拍板 |\n`
  if (name === '小满') files['路由表.md'] = `# 远山科技的事怎么分（演示）\n\n小满统筹远山科技全部交付：会议纪要和需求先到小满，再分给下面的开发和文档。上下文都在这里，要微调直接找小满。\n\n| 什么事 | 交给谁 |\n|---|---|\n| 回复模板接入、测试环境 | 开发 |\n| 测试问题清单、常见问题表、进展草稿 | 文档 |\n| 内训课件 | 听风（小满给练习题素材） |\n| 报价、对王姐和周总的承诺 | 只起草，交哆啦拍板 |\n`
  return Object.entries(files).map(([file, text]) => [`${TEAM}/${folder}/${file}`, text])
}

function reportBody(kind, period, r) {
  const ref = (i) => `${link(projectPath(projects[i]))} · [原对话（演示）](/progress?s=codex:demo-task-${i + 1}-1)`
  const list = (items, empty) => items.length ? items.map(([t, i]) => `- ${t} ${ref(i)}`).join('\n') : `- ${empty}`
  return `---\n类型: ${kind}\n期间: ${period}\n写的人: 知秋\n更新: ${DAY}\n确认: 待确认\n隐私: 内部\n示例: 是\n---\n# ${r.title}\n\n## 一句话\n${kind} ${period}：${r.title}。以下均为虚构演示。\n\n## 要你定的事\n${r.decide.length ? r.decide.map(([t, i], n) => `${n + 1}. ${t} ${ref(i)}`).join('\n') : '这一期没有要你定的事。'}\n\n## 这一期的进展（按项目）\n${r.progress.map(([i, t]) => `### ${projects[i].name}\n${t} ${ref(i)}`).join('\n\n')}\n\n## 卡住的和风险\n${list(r.risks, '暂无。')}\n\n## 下一期要做的\n${r.next.map((t) => '- ' + t).join('\n')}\n`
}

export async function seedDora(args) {
  const { root, app, safe, previous, agents } = preflight(args)
  if (previous?.complete && previous.version === VERSION) {
    console.log(readFileSync(safe('工作台/演示/manifest.json'), 'utf8')); console.log('已灌过同一版，未重复写入。'); return
  }
  const { backup, dbPath } = beginBackup(safe)
  const changed = []
  const put = makePut(safe, backup, changed)
  isolateEnv(safe, root, dbPath, DAY)
  const imp = (file) => import(pathToFileURL(join(app, file)).href)
  const db = await imp('server/db.ts'); db.open()
  const { run, get, tx } = db
  const setting = (key, value) => run('INSERT INTO settings(key,value) VALUES (:key,:value) ON CONFLICT(key) DO UPDATE SET value=:value', { key, value })
  // pa_demo_fixture=demo-v1 是 PA 的夹具读取协议（只读 会话计数.json、时钟 12/9 09:30），与人物无关；包版本记在 manifest。
  for (const [key, value] of Object.entries({ demo_today: DAY, pa_demo_fixture: 'demo-v1', owner: OWNER, business: D.BUSINESS, assistant_on: '1', assistant_engine: 'codex', remind_on: '0', calendar_source: 'off', nav_mode: 'dual' })) setting(key, value)
  const { allJobs } = await imp('server/jobs/service.ts')
  const { loadHooks } = await imp('server/module-hooks.ts'); await loadHooks()
  for (const j of await allJobs()) setting(`job_off:${j.id}`, '1')
  run("DELETE FROM import_rules WHERE source_id='src_xhs_notes'")
  run("DELETE FROM data_sources WHERE id='src_xhs_notes'")
  const { xhsSeed } = await imp('server/modules/xhs/seed/content.ts')
  tx(() => { for (const table of xhsSeed.tables) run(`DELETE FROM ${table}`) })
  setting('xhs_name', D.xhsAccount.name)
  run("UPDATE inbox SET done_at=:at,result='演示包灌入：旧待处理条目已收起' WHERE done_at IS NULL", { at: DAY + 'T09:00:00+08:00' })
  put('工作台/演示/manifest.json', JSON.stringify({ demo: true, version: VERSION, complete: false, previous_version: previous?.version ?? null, backup }, null, 2) + '\n')
  put('AGENTS.md', putRegistration(agents, registration()))
  for (const rel of legacyProfiles(root)) {
    const dest = join(backup, '文件', rel)
    mkdirSync(dirname(dest), { recursive: true }); renameSync(safe(rel), dest)
  }
  put('02-关于我/USER.md', USER_MD)
  for (const [rel, text] of Object.entries(D.originals)) put(`${originalPath(rel)}.md`, `---\n类型: 原件\n确认: 已确认\n隐私: 内部\n示例: 是\n更新: ${DAY}\n---\n# ${rel.split('/').pop()}\n\n${text}\n\n（课堂虚构摘录，不对应真实公司或人物。）\n`)
  for (const c of D.clients) put(`04-客户/${c.name}.md`, clientMd(c))

  const { createProject, updateProject } = await imp('server/services/projects.ts')
  const { createTodo, createEvent, updateEvent } = await imp('server/services/schedule.ts')
  const sessions = []; const dispatch = []; const ids = []; const workdirs = []
  const session = (id, title, cwd, status, factor, last, outputs = [], tool = 'codex') => {
    const seed = sessions.length + 1
    const scale = [0.04, 0.15, 0.45, 1.2, 2.6, 5.8, 0.3][seed % 7] * (1 + seed / 47)
    const s = { id: `${tool}:${id}`, tool, title, cwd, status, started_at: iso('2026-11-19', '08:00'), last_at: last, usage: tool === 'workbuddy' ? [] : usage(factor * scale, seed, last.slice(0, 10) <= DAY ? new Date(Date.parse(last) + 8 * 36e5).toISOString().slice(0, 10) : DAY), outputs }
    sessions.push(s); return s
  }
  const label = (a) => `${a[2]} ${a[1]}`

  for (const [i, p] of projects.entries()) {
    const path = projectPath(p)
    const workRel = `演示资料/项目工作/${p.name}`
    const workdir = safe(workRel); mkdirSync(workdir, { recursive: true }); workdirs.push(workdir)
    const outputDir = `${workRel}/output`
    put(path, projectMd(p, D.projectOriginals[i], workRel))
    const existing = get('SELECT id FROM projects WHERE kb_path=:path OR name=:name ORDER BY CASE WHEN kb_path=:path THEN 0 ELSE 1 END LIMIT 1', { path, name: p.name })
    const input = { name: p.name, stage: p.status === '收尾' ? '收尾' : p.status === '等待' ? '进行中' : p.status, owner: p.owner, due: p.due, kb_path: path, next_step: p.next, waiting_on: p.status === '等待' ? OWNER : null, risk: p.status === '等待' ? p.current : null, goal: `把${p.name}推进到下一节点（虚构演示）` }
    const project = existing ? updateProject(existing.id, input, 'Codex').project : createProject(input, 'Codex').project
    ids.push(project.id)
    for (const [k, [title, ai, day, body]] of p.outputs.entries()) {
      const rel = `${outputDir}/${title}.md`
      put(rel, `---\n类型: 产出\n关于: ${JSON.stringify(`[[${path.replace(/\.md$/, '')}]]`)}\n确认: 待确认\n隐私: 内部\n示例: 是\n更新: ${day}\n---\n# ${title}\n\n${body}\n\n## 对应项目\n[[${path.replace(/\.md$/, '')}|${p.name}]]\n\n这是课堂虚构产出，不代表真实业务执行。\n`)
      const a = assistants[ai]; const sid = `demo-task-${i + 1}-${k + 1}`
      const seq = sessions.length + 1; const hm = `${10 + seq % 9}:${String(seq * 7 % 60).padStart(2, '0')}` // 编号不同，时刻就不同
      session(sid, `${label(a)}｜${p.name} · ${title}`, workdir, k ? '做完未读' : '做完了', 1 + (i % 4), iso(day, hm), [safe(rel)])
      dispatch.push(`| ${day} | [[${path.replace(/\.md$/, '')}]] · ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${path} | 对方说做完了 | 给出可核对的文件 | 演示记录 |`)
    }
  }
  for (const [n, [pi, ai, title, stamp, decide]] of D.waiting.entries()) {
    const a = assistants[ai]; const sid = `demo-waiting-${n + 1}`; const p = projects[pi]
    session(sid, `${label(a)}｜${title}`, workdirs[pi], '在等我', 2 + n, at(stamp))
    dispatch.push(`| ${stamp.slice(0, 10)} | ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${projectPath(p)} | 等哆啦回 | ${decide ? '哆啦拍板' : '哆啦确认或按建议推进'} | 演示记录 |`)
  }
  for (const [n, [pi, ai, title, stamp]] of D.running.entries()) {
    const a = assistants[ai]; const sid = `demo-running-${n + 1}`; const p = projects[pi]
    session(sid, `${label(a)}｜${title}`, workdirs[pi], '进行中', 3 + n, at(stamp))
    dispatch.push(`| ${DAY} | ${title} | ${a[1]} | ${a[0]} | codex:${sid} | ${projectPath(p)} | 对方已接手 | 交出可核对的文件 | 演示记录 |`)
  }
  const residentState = [['进行中', '2026-12-09T09:28'], ['做完未读', '2026-12-09T08:05'], ['做完了', '2026-12-08T22:10'], ['做完未读', '2026-12-08T20:37'], ['做完了', '2026-12-07T21:48']]
  for (const [i, a] of assistants.entries()) {
    for (const [rel, text] of assistantFiles(a)) put(rel, text)
    session(`demo-resident-${i + 1}`, `${label(a)}｜${a[3]}常驻`, root, residentState[i][0], i + 1.3, at(residentState[i][1]))
  }
  put(`${TEAM}/花名册.md`, `# 花名册（演示）\n\n| 名字 | 头像 | 职责 | 管什么 | 常驻对话 |\n|---|---|---|---|---|\n${assistants.map((a, i) => `| [[${TEAM}/${a[0]}/IDENTITY.md\\|${a[1]}]] | ${a[2]} | ${a[3]} | ${a[4]} | codex:demo-resident-${i + 1} |`).join('\n')}\n`)
  const mtg = 7, xhs = 6
  session('demo-unclassified', '临时资料整理（尚未归类）', safe('演示资料/临时'), '做完未读', 1, at('2026-12-07T16:42'))
  session('demo-claude-1', 'AI 剪辑台需求池分类', workdirs[mtg], '做完未读', 2, at('2026-12-05T15:31'), [safe(`演示资料/项目工作/${projects[mtg].name}/output/需求池排序建议.md`)], 'claude')
  session('demo-workbuddy-1', '小红书封面素材清单', workdirs[xhs], '做完未读', 1, at('2026-12-08T11:12'), [], 'workbuddy')
  // 另两条 WorkBuddy：一条只靠工作文件夹归到项目、没派单；一条在临时文件夹，没归类。都只有元信息。
  session('demo-workbuddy-2', '远山二期测试记录核对', workdirs[0], '做完未读', 1, at('2026-12-08T15:46'), [], 'workbuddy')
  session('demo-workbuddy-3', '临时文件归整', safe('演示资料/临时'), '做完未读', 1, at('2026-12-07T10:58'), [], 'workbuddy')
  put(`${TEAM}/总助-知秋/派单记录.md`, `# 派单记录（演示）\n\n| 哪天 | 什么事 | 交给谁 | 助理 | 对话编号 | 项目 | 到哪一档 | 做完怎么算 | 备注 |\n|---|---|---|---|---|---|---|---|---|\n${dispatch.join('\n')}\n| 2026-12-05 | AI 剪辑台需求池分类 | 砚舟 | 产品-砚舟 | claude:demo-claude-1 | ${projectPath(projects[mtg])} | 对方说做完了 | 三类需求清单 | 演示 |\n| 2026-12-08 | 小红书封面素材清单 | 橙子 | 内容-橙子 | workbuddy:demo-workbuddy-1 | ${projectPath(projects[xhs])} | 对方说做完了 | 素材清单交给阿杰 | 演示 |\n`)
  put('工作台/演示/会话计数.json', JSON.stringify({ demo: true, version: 1, sessions }, null, 2) + '\n')
  tx(() => { for (const t of ['pa_marks', 'pa_outputs', 'pa_usage', 'pa_files', 'pa_sessions', 'pa_state']) run(`DELETE FROM ${t}`) })
  const { scan } = await imp('server/modules/pa/scan.ts'); await scan()

  for (const [pi, title, owner, due, priority, status] of D.todos) {
    if (!get('SELECT id FROM todos WHERE source=:source AND title=:title', { source: SOURCE, title })) createTodo({ title, project_id: ids[pi], owner, due, priority, status, source: SOURCE, note: '虚构课堂演示' }, 'Codex')
  }
  for (const [pi, title, start, end, kind, location] of D.events) {
    const event = { title, project_id: ids[pi], start, end, kind, location, note: SOURCE }
    const old = get('SELECT id FROM events WHERE title=:title AND note=:note', { title, note: SOURCE })
    if (old) updateEvent(old.id, event, 'Codex'); else createEvent(event, 'Codex')
  }

  const { registerReport } = await imp('server/modules/pa/reports.ts')
  for (const [period, r] of Object.entries(D.weekly)) { const rel = `90-持续生长/周报/${period}.md`; put(rel, reportBody('周报', period, r)); registerReport(rel, 'Codex') }
  for (const [period, r] of Object.entries(D.daily)) { const rel = `90-持续生长/日报/${period}.md`; put(rel, reportBody('日报', period, r)); registerReport(rel, 'Codex') }

  const { registerAutomation, recordAutomation } = await imp('server/jobs/registry.ts')
  const nexts = ['2026-12-10T08:00:00+08:00', '2026-12-10T08:30:00+08:00', '2026-12-09T17:30:00+08:00', '2026-12-09T18:00:00+08:00', '2026-12-10T07:30:00+08:00']
  for (const [i, [key, name, schedule, source, scope]] of D.automations.entries()) {
    const id = `demo.${key}`
    registerAutomation({ id, name, runner: 'Codex 自动化（演示登记）', source, schedule: `${schedule}（Asia/Shanghai）`, scope, stale_hours: 30, next_run_at: nexts[i] })
    if (i === 4) continue // 一条从未运行的登记
    const hm = ['08:00', '08:30', '09:00', '18:00'][i]; const end = ['08:03', '08:33', '09:03', '18:03'][i]
    for (let day = 7; day <= (i === 3 ? 8 : 9); day++) {
      const failed = i === 1 && day >= 8
      recordAutomation(id, { run_key: `demo-${DAY}-${day}`, status: failed ? '失败' : '成功', started_at: iso(`2026-12-0${day}`, hm), finished_at: iso(`2026-12-0${day}`, end), rows_count: failed ? 0 : 4 + i * 6, note: failed ? '演示失败：邮箱连接超时，待执行方重新连接' : '演示回报：已整理新增记录', session_ids: [`codex:demo-task-${i + 1}-1`], next_run_at: nexts[i] })
    }
  }
  for (const [i, [file, text, pi]] of D.inbox.entries()) {
    put(`演示资料/收件箱/${file}.md`, `---\n类型: 待确认\n关于: ${JSON.stringify(`[[${projectPath(projects[pi]).replace(/\.md$/, '')}]]`)}\n确认: 待确认\n隐私: 内部\n示例: 是\n更新: ${DAY}\n---\n${text}\n`)
    run(`INSERT INTO inbox(id,text,source,kind,project_id,created_at) VALUES (:id,:text,:source,'材料',:project,:at)
      ON CONFLICT(id) DO UPDATE SET text=:text,source=:source,project_id=:project,done_at=NULL,result=NULL,created_at=:at`, { id: `demo-inbox-${i + 1}`, text, source: SOURCE, project: ids[pi], at: iso(DAY, `09:0${i}`) })
  }

  const counts = await seedXhs({ imp, run, get, put, safe })
  put('工作台/演示/先读我.md', `# 哆啦演示实例\n\n全部人物、客户、内容与数字虚构，不写金额，固定日期 ${DAY}，演示时钟 09:30。对话和用量来自本目录“会话计数.json”，不读取真实 Codex、Claude Code、WorkBuddy 记录；夹具缺失会报错，不回退。演示对话链接只打开工作台进展。\n\n灌入前备份：${backup}\n\n同一版重跑是空操作；已灌过其他演示包的实例会被拒绝。请在工作台停止时灌入，不要把此实例当生产库。\n`)
  const result = { demo: true, version: VERSION, previous_version: previous?.version ?? null, complete: true, date: DAY, instance: root, app, backup, counts: { projects: projects.length, clients: D.clients.length, todos: D.todos.length, events: D.events.length, weekly_reports: Object.keys(D.weekly).length, daily_reports: Object.keys(D.daily).length, assistants: assistants.length, dispatch: dispatch.length + 2, sessions: sessions.length, waiting: D.waiting.length, automations: D.automations.length, ...counts }, changed_files: changed }
  put('工作台/演示/manifest.json', JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify(result, null, 2))
}

/** 小红书的账号、选题、稿件和数据。哆啦示例库（新结构）也用这一段：账号文件放哪、稿件的来源写哪条，由 opts 传进来 */
export async function seedXhs({ imp, run, get, put, safe }, opts = {}) {
  const accountFile = opts.accountFile ?? ((name) => `02-关于我/小红书账号/${name}.md`)
  const sources = opts.sources ?? ['06-在办的事/内容/小红书-十二月内容计划']
  const { pillars, topics, topicPillars, drafts, xhsAccount: acc } = D
  for (const [i, [id, name, description]] of pillars.entries()) run('INSERT INTO content_pillars(id,name,description,sort) VALUES (:id,:name,:description,:sort)', { id, name, description, sort: i })
  const { listAccounts } = await imp('server/modules/xhs/accounts.ts')
  for (const account of listAccounts()) if (account.name !== acc.name) {
    const text = readFileSync(safe(account.path), 'utf8')
    put(account.path, /^状态:/m.test(text) ? text.replace(/^状态:.*$/m, '状态: 停用') : text.replace(/^---\n/, '---\n状态: 停用\n'))
  }
  put(accountFile(acc.name), `---\n类型: 账号\n平台: 小红书\n名称: ${acc.name}\n小红书号: ${acc.redId}\n定位: 讲给中小企业老板听的 AI 落地实话\n写给谁看: 想用 AI、但不知道从哪下手的小老板\n人设: 自己接项目、自己踩坑的一人公司创始人\n风格: 第一人称“我”，口语，句子短，先说结论；案例具体到一件事\n不碰: 真实客户名、金额、编造的实测数据；“赋能、抓手、闭环”这类词\n状态: 在用\n更新: ${DAY}\n确认: 已确认\n隐私: 内部\n示例: 是\n---\n# ${acc.name}（课堂虚构）\n\n## 四个内容支柱\n${pillars.map(([, name, description]) => '- ' + name + '：' + description).join('\n')}\n\n## 写法卡（橙子每次写之前先读）\n- 第一人称“我”，口语，句子短，先说结论。\n- 不用“赋能、抓手、闭环”。\n- 案例要具体到一件事。\n- 客户只写“一家做五金贸易的公司”这类说法，不写客户名。\n- 哆啦改过的稿子和“为什么这么改”记在改稿记录里，写之前先读。\n`)
  run(`INSERT INTO xhs_account(id,name,red_id,bio,positioning,followers,likes_saves,owner,updated_at) VALUES ('demo-dora',:name,:red,'课堂虚构账号','中小企业 AI 落地',:followers,:likes,:owner,:day) ON CONFLICT(id) DO NOTHING`, { name: acc.name, red: acc.redId, followers: acc.followers, likes: acc.likesSaves, owner: acc.owner, day: DAY })
  const { addTopics } = await imp('server/modules/xhs/topics.ts'); const { saveWork } = await imp('server/modules/xhs/works.ts')
  const added = addTopics(topics.map((title, i) => ({ title, pillar: pillars[topicPillars[i]][1], source: ['复盘建议', '热点和节气', '知识库客户常问', '评论区问题'][topicPillars[i]], reason: '来自哆啦最近做的事（已脱敏）', angle: '先说结论，再讲一件具体的事' })), { date: DAY, by: acc.owner, actor: 'Codex', scoped: true, account: acc.name })
  const pieces = [...added.added, ...added.reused]
  const edits = ['第一版：把要点列清。', '第二版：哆啦改了开头，先说结论。', '第三版：删掉套话，补上一件具体的事。']
  for (const [i, p] of pieces.entries()) {
    if (i >= drafts.length) continue
    const [lead, story] = drafts[i]
    for (let v = 1; v <= 3; v++) {
      if (get('SELECT id FROM xhs_versions WHERE piece_id=:id AND version=:v', { id: p.id, v })) continue
      const body = v === 1 ? `${p.title}。\n\n${story}\n\n${lead}` : `${lead}\n\n${story}${v === 3 ? '\n\n你那边是哪件事每天在重复？' : ''}`
      saveWork({ title: p.title, summary: '虚构演示稿，保留从初稿到改稿的过程', cover_text: p.title, pages: [{ role: '封面', text: p.title }, { role: '内容', text: lead }, { role: '内容', text: edits[v - 1] }], body: `${body}\n\n（${edits[v - 1]}课堂虚构演示文案，不代表真实发布。）`, tags: ['AI落地', '一人公司', pillars[topicPillars[i]][1]], sources }, { id: p.id, by: acc.owner, actor: 'Codex', account: acc.name })
    }
    if (i >= 3) run("UPDATE xhs_pieces SET status='待发布',scheduled_date=:day,scheduled_time='18:00',memo='橙子负责，课堂虚构排期' WHERE id=:id", { id: p.id, day: dayAgo(-(i - 3) * 2) })
    else {
      const note = `demo-note-${i + 1}`; const published = `2026-12-0${3 + i}T18:00`
      run("UPDATE xhs_pieces SET status='已发布',published_at=:published,note_id=:note,memo='虚构演示发布记录，无真实发布链接' WHERE id=:id", { id: p.id, published, note })
      run("INSERT INTO xhs_notes(id,title,kind,published_at,pillar_id,cover_text,summary,tags) VALUES (:id,:title,'图文',:published,:pillar,:title,'课堂虚构数据','[]') ON CONFLICT(id) DO NOTHING", { id: note, title: p.title, published, pillar: pillars[topicPillars[i]][0] })
      run("INSERT OR REPLACE INTO xhs_note_stats(note_id,traffic,impressions,reads,likes,saves,comments,shares,new_followers,spend,stats_date) VALUES (:id,'自然',:impressions,:reads,:likes,:saves,:comments,:shares,:followers,0,:day)", { id: note, impressions: 6800 + i * 4100, reads: 1350 + i * 820, likes: 96 + i * 41, saves: 71 + i * 38, comments: 12 + i * 7, shares: 8 + i * 5, followers: 14 + i * 9, day: DAY })
      for (let d = 1; d <= 4; d++) run("INSERT OR REPLACE INTO xhs_note_daily(note_id,traffic,day,date,impressions,reads,likes,saves,comments,new_followers,spend) VALUES (:id,'自然',:d,:date,:impressions,:reads,:likes,:saves,:comments,:followers,0)", { id: note, d, date: `2026-12-${String(2 + i + d).padStart(2, '0')}`, impressions: (1700 + i * 1020) * d, reads: (340 + i * 205) * d, likes: (24 + i * 10) * d, saves: (18 + i * 9) * d, comments: (3 + i * 2) * d, followers: (3 + i * 2) * d })
    }
  }
  // 第九个选题本周已选待写；第十一个「客户上了知识库助手，第一周没人用」留在灵感池，课上现场让橙子写。
  run("UPDATE xhs_pieces SET status='已选',scheduled_date=:day,scheduled_time='12:00' WHERE id=:id", { id: pieces[8].id, day: dayAgo(-1) })
  return { topics: pieces.length, drafts: drafts.length, versions: drafts.length * 3, published: 3 }
}
