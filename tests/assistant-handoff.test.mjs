// 从无关目录，经真实 stdio MCP 验证助理、模块、草稿和图片。不开端口、不调用模型、不用真实配置。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const template = join(repo, 'template')
const put = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }

test('无关项目：只改内容拦安装 → 配模块 → 自定义叫法与新助理档案 → 存稿放图 → 找回原篇改字不丢图', { skip: !existsSync(join(template, 'node_modules/hono')) }, async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'wb-handoff-'))
  const app = join(temp, '程序'), kb = join(temp, '哆啦的资料'), elsewhere = join(temp, '无关项目'), codex = join(temp, 'codex')
  for (const p of [app, kb, elsewhere, codex]) mkdirSync(p, { recursive: true })
  cpSync(template, app, { recursive: true, filter: (p) => !/[\/](node_modules|dist|\.vite|Codex插件|数据)([\/]|$)/.test(p.slice(template.length)) })
  symlinkSync(join(template, 'node_modules'), join(app, 'node_modules'), 'junction')
  const env = { ...process.env, HOME: join(temp, 'home'), USERPROFILE: join(temp, 'home'), CODEX_HOME: codex, PA_CODEX_HOME: codex, PA_WORKBUDDY_HOME: '', PA_CLAUDE_HOME: join(temp, 'claude'), WORKBENCH_ROOT: kb, WORKBENCH_DB: join(temp, '数据/workbench.db'), WORKBENCH_NO_START: '1', NO_COLOR: '1', DEMO_TODAY: 'off' }
  let stop = async () => {}
  t.after(async () => { try { await stop() } finally { rmSync(temp, { recursive: true, force: true }) } })
  put(join(kb, 'AGENTS.md'), '# 哆啦的资料\n助理看 团队/花名册.md。\n')
  put(join(kb, '知识库档案.md'), '## 位置\n\n| 用途 | 位置 |\n|---|---|\n| 关于我 | 关于我 |\n| 助理 | 团队 |\n| 你是谁这一页 | 关于我/USER.md |\n| 报告 | 报告 |\n| 小红书账号 | 关于我/小红书账号 |\n\n## 我关注的\n\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 学员 | 学员 | 已确认 |\n| 案子 | 案子 | 已确认 |\n| 作品 | 作品 | 已确认 |\n')
  for (const type of ['学员', '案子']) put(join(kb, type, '演练.md'), `---\n类型: ${type}\n名称: 演练${type}\n状态: 进行中\n---\n\n## 现在\n待核对。\n`)
  put(join(kb, '团队/花名册.md'), '| 头像 | 名字 | 职责 | 管什么 | 不管什么 | 怎么叫 | 常驻对话 |\n|---|---|---|---|---|---|---|\n| ✍️ | [[团队/内容助理-橙子/IDENTITY\\|橙子]] | 内容助理 | 写稿 | 发布 | 叫橙子 | 还没有 |\n')
  put(join(kb, '团队/内容助理-橙子/IDENTITY.md'), '---\n类型: 角色\n名称: 橙子\n名字: 橙子\n头像: ✍️\n职责: 内容助理\n总协调: 否\n---\n\n## 我是谁\n先核事实。\n## 我怎么称呼你\n哆啦。\n## 我管什么，不管什么\n写稿，不发布。\n')
  put(join(kb, '团队/内容助理-橙子/SOUL.md'), ['我怎么想', '我怎么说话', '我会说的，和我绝不说的', '什么时候我会反对你', '每次开始先读什么', '我能自己做的', '要先问你的', '我不做的', '定期要做的'].map((s) => `## ${s}\n${'具体行为。\n'.repeat(15)}`).join('\n'))
  put(join(kb, '团队/内容助理-橙子/MEMORY.md'), '---\n类型: 角色\n---\n')
  put(join(kb, '团队/内容助理-橙子/参考/办事手册.md'), '## 看家本领\n1. **事实核对**。什么时候用：写稿。\n## 行业门道\n不编规格。\n## 示范\n先看产品资料。\n')
  put(join(kb, '团队/内容助理-橙子/招募记录/画像.md'), '# 招募历史\n')
  put(join(kb, '团队/分身-镜子/IDENTITY.md'), '---\n类型: 角色\n名称: 镜子\n---\n')
  put(join(kb, '团队/分身-镜子/招募记录/底稿.md'), '# 虚构的分身底稿\n判断前先核来源。\n')
  const sh = (...args) => spawnSync(process.execPath, args, { cwd: app, env, encoding: 'utf8' })
  const cli = (...args) => { const r = sh('server/cli.ts', ...args, '--json'); assert.equal(r.status, 0, r.stdout + r.stderr); return JSON.parse(r.stdout) }
  cli('settings-set', '--edit', 'content')
  const locked = sh('scripts/module.mjs', 'add', 'xhs', '--from', join(repo, 'modules/xhs'), '--no-build')
  assert.notEqual(locked.status, 0)
  assert.match(locked.stdout + locked.stderr, /工作台放开改页面/)
  cli('settings-set', '--edit', 'open') // 虚构老板已给出放开原话，执行安装阶段。
  for (const mod of ['pa', 'xhs']) {
    const r = sh('scripts/module.mjs', 'add', mod, '--from', join(repo, 'modules', mod), '--no-build')
    assert.equal(r.status, 0, r.stdout + r.stderr)
  }
  cli('settings-set', '--edit', 'content')
  const built = sh('scripts/codex-plugin.mjs', 'build')
  assert.equal(built.status, 0, built.stderr)
  const config = JSON.parse(readFileSync(join(app, 'Codex插件/plugins/boss-workbench/.mcp.json'), 'utf8')).mcpServers['boss-workbench']
  assert.equal(config.env.WORKBENCH_ROOT, kb)
  assert.equal(config.env.WORKBENCH_DB, env.WORKBENCH_DB)
  const child = spawn(config.command, config.args, { cwd: elsewhere, env: { ...env, ...config.env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const closed = new Promise((resolve) => child.once('close', resolve))
  stop = async () => { child.stdin.end(); await closed }
  let seq = 0, errors = ''
  child.stderr.on('data', (b) => { errors += b })
  const pending = new Map()
  createInterface({ input: child.stdout }).on('line', (line) => { const m = JSON.parse(line); pending.get(m.id)?.(m); pending.delete(m.id) })
  const send = (method, params) => new Promise((done, fail) => {
    const id = ++seq, timer = setTimeout(() => fail(new Error(errors || 'MCP 超时')), 20000)
    pending.set(id, (m) => { clearTimeout(timer); done(m) })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  const call = async (name, args = {}) => {
    const m = await send('tools/call', { name, arguments: args })
    assert.ok(!m.error && !m.result.isError, JSON.stringify(m))
    const text = m.result.content[0].text
    try { return JSON.parse(text) } catch { return text }
  }
  await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
  const caps = await call('workbench_capabilities')
  assert.equal(caps.edit_mode, 'content')
  for (const word of ['学员', '案子']) assert.ok(caps.terms.some((x) => x.word === word), JSON.stringify(caps.terms))
  assert.ok(caps.read.some((x) => x.command === 'xhs-piece'))
  const read = (command, args = []) => call('workbench_read', { command, args })
  const write = (command, args = []) => call('workbench_write', { command, args })
  assert.match(await call('kb_read', { path: '团队/花名册.md' }), /橙子/)
  const roles = await read('pa-roles')
  assert.ok(!roles.roles[0].files.find((f) => f.name === 'SOUL').problems.some((p) => /太长/.test(p)))
  const twin = roles.roles.find((r) => r.name === '镜子').files.find((f) => f.name === '底稿')
  assert.equal(twin.path, '团队/分身-镜子/招募记录/底稿.md')
  assert.equal(twin.exists, true)
  assert.equal(twin.optional, true)
  const detail = sh('--input-type=module', '-e', "import { loadHooks } from './server/module-hooks.ts'; await loadHooks(); const { assistantDetail } = await import('./server/modules/pa/assistants.ts'); console.log(JSON.stringify(assistantDetail('内容助理-橙子')))")
  assert.equal(detail.status, 0, detail.stderr)
  const assistant = JSON.parse(detail.stdout)
  assert.deepEqual(assistant.skills, ['事实核对'])
  for (const path of ['参考/办事手册.md', '招募记录/画像.md']) assert.ok(assistant.files.some((f) => f.path.endsWith(path)))
  const reportPath = '报告/日报/2026-11-30.md'
  put(join(kb, reportPath), '---\n类型: 日报\n期间: 2026-11-30\n写的人: 知秋\n确认: 待确认\n隐私: 内部\n---\n\n## 做了什么\n- 助理档案移入参考和招募记录，原报告保持原期。\n')
  await write('pa-report-add', [reportPath])
  await write('pa-report-add', [reportPath])
  const reports = await read('pa-reports', ['--kind', '日报', '--period', '2026-11-30'])
  assert.equal(reports.report.path, reportPath)
  assert.ok(reports.report.registered_at)
  assert.equal(reports.counts['日报'], 1, '重复登记不新建一期')
  await write('xhs-account-save', ['--name', '山野小铺', '--audience', '买礼盒的人', '--by', '橙子'])
  const topic = await write('xhs-topic-add', ['--title', '礼盒怎么选', '--by', '橙子'])
  const again = await write('xhs-topic-add', ['--title', '礼盒怎么选', '--by', '橙子'])
  assert.equal(again.id, topic.id)
  const other = await write('xhs-topic-add', ['--title', '礼盒怎么选', '--by', '橙子糖'])
  assert.notEqual(other.id, topic.id, '别的助理同名题不覆盖')
  const draft = { title: '礼盒怎么选', body: '先看送给谁。', pages: ['礼盒怎么选', '先看规格'], sources: ['产品资料.md'] }
  const saved = await write('xhs-draft-save', ['--id', topic.id, '--draft', JSON.stringify(draft), '--by', '橙子'])
  assert.equal(saved.version, 1)
  assert.ok(saved.kb.startsWith('作品/'))
  // PNG 是测试夹具，不是真实生图。
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8ff1f0003030200efa3a5c70000000049454e44ae426082', 'hex')
  const image = join(codex, 'generated_images/本轮/cover.png')
  put(image, png)
  const cover = await write('xhs-image-add', ['--id', topic.id, '--from-codex', '--by', '橙子'])
  const page = await write('xhs-image-add', ['--id', topic.id, '--file', image, '--origin', '生成', '--page', '1', '--by', '橙子'])
  const previous = await read('xhs-piece', ['--id', topic.id])
  assert.equal(previous.version, 3)
  assert.equal(previous.draft.cover.pad, cover.asset)
  assert.equal(previous.draft.pages[1].pad, page.asset)
  const revised = await write('xhs-draft-save', ['--id', topic.id, '--draft', JSON.stringify({ body: '改成先核规格。' }), '--by', '橙子'])
  assert.equal(revised.version, 4)
  const current = await read('xhs-piece', ['--id', topic.id])
  assert.equal(current.draft.body, '改成先核规格。')
  assert.equal(current.draft.cover.pad, cover.asset)
  assert.equal(current.draft.pages[1].pad, page.asset)
  assert.deepEqual(current.sources, ['产品资料.md'])
  const mine = await read('xhs-pieces', ['--by', '橙子'])
  assert.deepEqual(mine.map((p) => p.id), [topic.id], '橙子不匹配橙子糖')
  await write('xhs-account-save', ['--name', '山野小铺二号', '--by', '橙子'])
  const second = await write('xhs-topic-add', ['--title', '礼盒怎么选', '--account', '山野小铺二号', '--by', '橙子'])
  assert.notEqual(second.id, topic.id, '同助理不同账号同名题也要分开')
  assert.equal((await read('xhs-pieces', ['--by', '橙子', '--account', '山野小铺二号']))[0].id, second.id)
  const dates = sh('--input-type=module', '-e', `import { run } from './server/db.ts'; run('UPDATE xhs_pieces SET updated_at = :at WHERE id = :id', {at: '2026-11-29T00:00:00Z', id: ${JSON.stringify(second.id)}}); run('UPDATE xhs_pieces SET updated_at = :at WHERE id = :id', {at: '2026-11-30T00:00:00Z', id: ${JSON.stringify(topic.id)}})`)
  assert.equal(dates.status, 0, dates.stderr)
  assert.deepEqual((await read('xhs-pieces', ['--by', '橙子'])).map((p) => p.id), [topic.id, second.id], '按修改时间排序，多个候选供老板选择')
  put(join(codex, 'generated_images/另一个对话/other.png'), png)
  const ambiguous = sh('server/cli.ts', 'xhs-image-add', '--id', topic.id, '--from-codex', '--by', '橙子')
  assert.notEqual(ambiguous.status, 0)
  assert.match(ambiguous.stderr + ambiguous.stdout, /多张图/)
  assert.equal((await read('xhs-piece', ['--id', topic.id])).version, 4)
  const opened = await call('workbench_open', { target: { kind: 'xhs-piece', id: topic.id } })
  assert.equal(opened.open.args.placement, 'right')
  assert.equal(opened.open.args.target.url, opened.url)
  assert.equal(opened.running, 'not-checked', '只核打开指令，不冒充桌面渲染验收')
  const before = await read('xhs-pieces', ['--by', '橙子'])
  assert.equal(before[0].version, 4)
  await write('xhs-draft-save', ['--id', topic.id, '--draft', JSON.stringify({ sources: [] }), '--by', '橙子'])
  const cleared = await read('xhs-piece', ['--id', topic.id])
  assert.deepEqual(cleared.sources, [], '显式清空来源后不返回空字符串条目')
  assert.equal(cleared.version, 5)
  assert.equal(cleared.draft.cover.pad, cover.asset)
  child.stdin.end()
  await closed
})
