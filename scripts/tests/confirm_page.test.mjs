// 确认页（scripts/confirm_ui/page/）的测试。在仓库根目录（boss-workbench 文件夹）运行：node --test scripts/tests/confirm_page.test.mjs
// 不开浏览器、不起服务：用 node:vm 加一个极简的假页面，把 previews.js 和 app.js 原样跑一遍，看它们往页面里写了什么。
// 安装 Skill 时不带 tests/。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
const UI = join(HERE, '..', 'confirm_ui')
const PAGE = join(UI, 'page')
const read = (f) => readFileSync(f, 'utf8')
const EXAMPLE = JSON.parse(read(join(UI, 'example', 'recommendations.json')))
const copy = (x) => JSON.parse(JSON.stringify(x))

function fakeElement(id) {
  const handlers = {}
  return {
    handlers,
    id, hidden: false, innerHTML: '', textContent: '', value: '', disabled: false, style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(type, fn) { handlers[type] = fn }, focus() {}, querySelector: () => null, querySelectorAll: () => [],
  }
}

/** 按 rec 把确认页跑起来；search 是地址栏的 ?step=… 这类参数。返回 el(id) 取页面上的元素。 */
async function openPage(rec, search = '') {
  const els = new Map()
  const timers = []
  const posted = []
  const document = {
    getElementById: (id) => { if (!els.has(id)) els.set(id, fakeElement(id)); return els.get(id) },
    querySelectorAll: () => [], querySelector: () => null,
  }
  const ctx = {
    document, console, URLSearchParams, navigator: {},
    location: { protocol: 'http:', search },
    fetch: (url, opts) => { if (opts?.method === 'POST') { posted.push(JSON.parse(opts.body)); return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, path: '/知识库/工作台/搭建确认/result.json' }) }) } return Promise.resolve({ ok: true, json: () => Promise.resolve(copy(rec)) }) },
    setInterval: (fn) => { timers.push(fn); return timers.length }, clearInterval() {},
    setTimeout: () => 0, clearTimeout() {}, scrollTo() {},
  }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(read(join(PAGE, 'themes.js')), ctx, { filename: 'themes.js' })
  vm.runInContext(read(join(PAGE, 'previews.js')), ctx, { filename: 'previews.js' })
  vm.runInContext(read(join(PAGE, 'app.js')), ctx, { filename: 'app.js' })
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)) // 等 fetch → init
  timers.forEach((fn) => fn()) // 地址栏带 ?step= 时，等推荐读完再跳到那一步
  const el = (id) => document.getElementById(id)
  const click = async (id, dataset = {}) => {
    const target = { dataset, closest: (sel) => sel.startsWith('[data-') ? target : null }
    el(id).handlers.click({ target })
    for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r))
  }
  return { el, ctx, click, posted }
}

/** 空白起步写的 recommendations.json：没有 kb、没有 wants，复述只有两块 */
function blankRec() {
  const r = copy(EXAMPLE)
  delete r.kb
  delete r.wants
  r.profile = [
    { id: 'who', title: '你是谁、做什么', text: '王姐，开一家社区烘焙店，3 个人。', sources: ['这次对话'] },
    { id: 'cares', title: '你每天最在意的', text: '早上先看今天要交的订单。', sources: ['这次对话'] },
  ]
  r.notes = [{ id: 'nokb', level: 'info', text: '还没有知识库：先用起来，以后说“工作台接上我的知识库”。', sources: ['这次对话'] }]
  return r
}

test('有知识库：第一步那句开场白不动（还是“从你的知识库里读到的”），第二步显示“最想先看到”', async () => {
  const html = read(join(PAGE, 'index.html'))
  assert.match(html, /<p class="lead" id="lead0">下面是我从你的知识库里读到的/)
  assert.match(html, /<div class="wants" id="wantsBox">/)
  const { el } = await openPage(EXAMPLE)
  assert.equal(el('lead0').textContent, '', '有知识库时不改这句')
  assert.match(el('readSide').innerHTML, /资料概览/)
  assert.match(el('readSide').innerHTML, /个文件/)
  assert.doesNotMatch(el('readSide').innerHTML, /分钟/)
  assert.doesNotMatch(el('readSide').innerHTML, /我读了什么|分钟/)
  assert.equal(el('wantsBox').hidden, false)
  assert.match(el('wants').innerHTML, /data-want="follow"/)
})

test('空白起步（没有 kb）：开场白改成“你刚才在对话里说的”；没有 wants 时不显示“最想先看到”那一行', async () => {
  const { el } = await openPage(blankRec())
  assert.match(el('lead0').textContent, /^下面是你刚才在对话里说的/)
  assert.ok(!/知识库里读到/.test(el('lead0').textContent))
  assert.match(el('readSide').innerHTML, /还没有知识库/)
  assert.equal(el('wantsBox').hidden, true)
  assert.equal(el('wants').innerHTML, '')
})

test('空白起步但写了 wants（用四句话的第 3 句生成）：照样显示', async () => {
  const r = blankRec()
  r.wants = [{ id: 'orders', label: '今天要交的订单', selected: true, module: 'tasks' }]
  const { el } = await openPage(r)
  assert.equal(el('wantsBox').hidden, false)
  assert.match(el('wants').innerHTML, /今天要交的订单/)
})

test('要接数据的模块标“稍后接数据”，不按课程节奏写“明天”', async () => {
  // 示例里的经营看板、内容中心 2026-10-13 起不在搭建时选（以后走立项对焦加），这里自己造一个要接数据的模块
  const r = copy(EXAMPLE)
  Object.assign(r.modules.find((m) => m.id === 'projects'), { status: 'later', needs: '项目表格' })
  const { el } = await openPage(r, '?step=1&active=projects')
  assert.match(el('modList').innerHTML, /稍后接数据/)
  assert.ok(!/明天接数据/.test(el('modList').innerHTML))
  assert.match(el('modDetail').innerHTML, /稍后接数据/)
})

test('旧推荐的时间和自动开关不能授权：新确认默认手动，无需回答时间', async () => {
  const r = copy(EXAMPLE)
  r.schedule.boot = { question: '你的电脑一般几点开着？', options: [{ id: 'random', label: '不一定' }], default: 'random' } // 旧推荐里有这一问
  r.schedule.mode = 'reminders'
  r.schedule.autostart_enabled = true
  r.auto.push({ label: '提醒', value: '浏览器和系统通知都开' }, { label: '开机自动启动', value: '自动启动' })
  const { el, click, posted } = await openPage(r)
  assert.equal(el('qView').hidden, true)
  assert.equal(el('qAutostart').hidden, true)
  assert.ok(!/系统通知都开|自动启动/.test(el('auto').innerHTML))
  for (let i = 0; i < 4; i++) await click('next')
  assert.equal(posted.length, 1)
  assert.equal(posted[0].schema, 'boss-workbench-confirm/2')
  assert.deepEqual(posted[0].schedule, { mode: 'manual', notifications_enabled: false, autostart_enabled: false, boot: null, view: null, prepare_at: null, notify_at: null, plan: '手动打开、不提醒、不自启' })
  assert.deepEqual(posted[0].modules.map(m => m.id), r.modules.filter(m => m.selected || m.locked).map(m => m.id))
  assert.equal(posted[0].theme, r.theme)
  assert.match(el('doneOpen').textContent, /不需要允许通知/)
})

test('实际选择开启提醒保留自启关闭，并保留模块、配色和补充', async () => {
  const { el, click, posted } = await openPage(EXAMPLE)
  el('extra').value = '周末先不导入数据'
  await click('modList', { toggle: 'clients' })   // 业务模块能取消
  await click('modList', { toggle: 'projects' })  // 基础版点了也不取消
  await click('themes', { theme: 'vintage-paper' })
  for (let i = 0; i < 3; i++) await click('next')
  await click('qMode', { mode: 'reminders' })
  await click('qView', { view: '0900' })
  assert.equal(el('qView').hidden, false)
  assert.equal(el('qAutostart').hidden, false)
  assert.match(el('plan').innerHTML, /工作台服务正在运行/)
  assert.ok(!/开机后会自动补|每天.*整理好/.test(el('plan').innerHTML))
  await click('next')
  assert.equal(posted[0].schedule.notifications_enabled, true)
  assert.equal(posted[0].schedule.autostart_enabled, false)
  assert.equal(posted[0].schedule.notify_at, '09:00')
  assert.equal(posted[0].schedule.prepare_at, null)
  assert.equal(posted[0].theme, 'vintage-paper')
  assert.equal(posted[0].extra, '周末先不导入数据')
  assert.ok(!posted[0].modules.some(m => m.id === 'clients'))
  assert.ok(posted[0].modules.some(m => m.id === 'projects'), '基础版（项目）一定在')
})

test('只有单独点击才开自启；改回手动后再次开启提醒不会恢复旧自启', async () => {
  const { click, posted } = await openPage(EXAMPLE, '?step=3')
  await click('qMode', { mode: 'reminders' })
  await click('qAutostart', { autostart: 'on' })
  await click('next')
  assert.equal(posted[0].schedule.autostart_enabled, true)
  const second = await openPage(EXAMPLE, '?step=3')
  await second.click('qMode', { mode: 'reminders' })
  await second.click('qAutostart', { autostart: 'on' })
  await second.click('qMode', { mode: 'manual' })
  await second.click('qMode', { mode: 'reminders' })
  await second.click('qView', { view: 'boot' })
  await second.click('next')
  assert.equal(second.posted[0].schedule.autostart_enabled, false)
  assert.equal(second.posted[0].schedule.notify_at, null)
  assert.equal(second.posted[0].schedule.notifications_enabled, true, '空时间是服务启动后提醒，不能作为关闭')
})

test('内容模块预览：创作对话那两句是通用的，不带示例店的茶', () => {
  const ctx = { console }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(read(join(PAGE, 'previews.js')), ctx)
  const mod = { id: 'content', name: '内容', preview: { kind: 'content', topics: ['今天做什么面包'], phone: { cover: '早上 7 点', title: '出炉', text: '…', tags: '#面包' } } }
  const html = ctx.Previews.render(mod, [mod], { palette: {} }, { boss: '王姐' })
  assert.match(html, /今天做什么面包/)
  assert.ok(!/岩茶|白茶|泡茶/.test(html), '固定的对话示例里不该有示例店的茶')
})

test('页面源码里没有课程说法', () => {
  for (const f of ['app.js', 'previews.js', 'index.html']) {
    const src = read(join(PAGE, f))
    for (const w of ['课程', '课上', '课后', '讲师', '学员', '明天讲', '明天接数据']) assert.ok(!src.includes(w), `${f} 里还有“${w}”`)
  }
})

test('示例 recommendations.json：kb 一节一个数都不变（示例库对账要比），确认页需要的几块都在', () => {
  assert.deepEqual(EXAMPLE.kb, {
    files: 98, minutes: 2, entry: 'AGENTS.md',
    layers: [
      { name: '02-关于我', count: 5 }, { name: '03-生意', count: 12 }, { name: '04-客户（10 位）', count: 13 },
      { name: '05-方法与判断', count: 14 }, { name: '06-项目（3 个）', count: 5 }, { name: '10-渠道与经营', count: 8 },
      { name: '11-内容与作品', count: 17 }, { name: '00-收件箱（待整理）', count: 4 },
    ],
  })
  for (const k of ['boss', 'profile', 'modules', 'theme', 'schedule']) assert.ok(EXAMPLE[k], `缺 ${k}`)
  assert.equal(EXAMPLE.themes, undefined, '配色不用写在推荐里：预设在 themes.json，只写推荐哪一套')
  assert.ok(!JSON.stringify(EXAMPLE).includes('课程'), '例子里不该有“课程”')
})


// ── 2026-12-01：必选模块、待办与日程可选、勾选框、配色预设、确认后回 Codex 说一句
test('今日、项目、收件箱、知识库、我的助理必选：标“必选”、点不掉；待办与日程可选，没勾就不交', async () => {
  const r = copy(EXAMPLE)
  Object.assign(r.modules.find((m) => m.id === 'tasks'), { status: 'optional', selected: false, locked: false })
  const { el, click, posted } = await openPage(r, '?step=1&active=pa')
  const list = el('modList').innerHTML
  for (const id of ['today', 'projects', 'inbox', 'pa', 'kb']) assert.match(list, new RegExp(`data-toggle="${id}"[^>]*>|aria-label="[^"]*（必选）" data-toggle="${id}"`), id)
  assert.match(list, /aria-disabled="true"[^>]*data-toggle="pa"/)
  assert.match(list, /role="checkbox" aria-checked="false" aria-label="待办与日程" data-toggle="tasks"/)
  assert.match(el('modDetail').innerHTML, /必选，一定放进来/)
  assert.match(el('modDetail').innerHTML, /class="md-note"/, '我的助理的那行小字')
  await click('modList', { toggle: 'pa' })
  for (let i = 0; i < 3; i++) await click('next')
  const ids = posted[0].modules.map((m) => m.id)
  assert.ok(ids.includes('pa'), '我的助理点不掉')
  assert.ok(!ids.includes('tasks'), '待办与日程没勾就不交')
})

test('勾选框不用“✓”字符：样式里用画出来的对勾，方块里居中，按钮内边距清零，有键盘焦点样式', () => {
  const css = read(join(PAGE, 'style.css'))
  const box = css.match(/\.mrow \.box\{[^}]*\}/)[0]
  assert.match(box, /padding:0/)
  assert.match(box, /place-items:center/)
  assert.doesNotMatch(css, /\.mrow\.on \.box::after\{content:"✓"\}/)
  assert.match(css, /\.mrow \.box:focus-visible\{outline/)
})

test('配色：不写颜色也有 12—16 套预设，一行一套（四个色点 + 英文原名，不写中文名和“适合谁”）；浅色深色能切，预览跟着变；推荐写编号；旧编号能认；旧推荐自己写的颜色照旧能用', async () => {
  const { el, ctx, click, posted } = await openPage(EXAMPLE, '?step=2')
  const n = ctx.BossThemes.themes.length
  assert.ok(n >= 12 && n <= 16, `现在 ${n} 套`)
  const list = el('themes').innerHTML
  assert.equal((list.match(/class="trow"/g) || []).length, n)
  assert.equal((list.match(/<span class="dots"[^>]*>(<i [^>]*><\/i>){4}<\/span>/g) || []).length, n, '每行四个色点')
  assert.match(list, /<b>Jade <span class="tag t-rec">推荐<\/span><\/b>/)
  assert.doesNotMatch(list, /松石|原木|<small/, '不写中文名、不写“适合谁”')
  assert.ok(list.indexOf('data-theme="jade"') < list.indexOf('data-theme="wood"') && list.indexOf('data-theme="wood"') < list.indexOf('data-theme="default"'), '松石、原木排最前')
  const light = el('themePreview').innerHTML
  assert.match(light, /--p-radius:0\.625rem/)
  await click('looks', { look: 'dark' })
  const dark = el('themePreview').innerHTML
  assert.match(dark, /class="pv dark/)
  assert.match(dark, /--p-bg:#131a17/, '松石的深色 = 原来的夜墨')
  await click('themes', { theme: 'mono' })
  assert.match(el('themePreview').innerHTML, /--p-radius:0rem/, 'Mono 是直角：圆角也跟着换')
  for (let i = 0; i < 2; i++) await click('next')
  assert.equal(posted[0].theme, 'mono')
  assert.equal(posted[0].appearance, 'dark')
  const legacy = copy(EXAMPLE); legacy.theme = 'night'
  const lg = await openPage(legacy, '?step=2')
  assert.match(lg.el('footSum').innerHTML, /Jade.*深色/, '旧推荐写 night = 松石 + 深色')
  const own = copy(EXAMPLE); delete own.theme
  own.themes = [{ id: 'mine', name: '我的绿', fit: '自己写的', recommended: true, palette: { background: '#fff', sidebar: '#eee', card: '#fff', primary: '#060', primaryFg: '#fff', fg: '#111', muted: '#555', border: '#ddd', accent: '#efe', accentFg: '#030' } }]
  const o = await openPage(own, '?step=2')
  assert.equal((o.el('themes').innerHTML.match(/class="trow"/g) || []).length, 1)
  assert.match(o.el('footSum').innerHTML, /我的绿/)
})

test('确认后：不说“已经交给 Codex”，请老板回 Codex 发一句能复制的话，并说选择存在哪', async () => {
  const html = read(join(PAGE, 'index.html'))
  assert.doesNotMatch(html, /已经交给 Codex|它会接着把工作台搭起来/)
  assert.match(html, /id="copySay"/)
  const { el, click, posted } = await openPage(EXAMPLE)
  for (let i = 0; i < 4; i++) await click('next')
  assert.equal(posted.length, 1)
  assert.equal(el('sayText').textContent, '确认好了，接着搭工作台')
  assert.match(el('savedAt').textContent, /result\.json/)
  assert.doesNotMatch(read(join(PAGE, 'app.js')), /已经交给 Codex/)
})

test('今日预览：没放待办与日程时，不画“今天的安排”“今天要做”（和工作台一样）', () => {
  const ctx = { console }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(read(join(PAGE, 'previews.js')), ctx)
  const today = EXAMPLE.modules.find((m) => m.id === 'today')
  const pal = { palette: {} }
  const without = ctx.Previews.render(today, EXAMPLE.modules.filter((m) => m.id !== 'tasks'), pal, { boss: '林总' })
  assert.doesNotMatch(without, /今天的安排|打勾就算完成/)
  assert.match(ctx.Previews.render(today, EXAMPLE.modules, pal, { boss: '林总' }), /今天的安排/)
})

// ── 2026-12-06 外测 B5：断开或换了启动编号，这一页就过期：不给复制选择，只请老板回 Codex 重开
async function pageWith(fetchImpl) {
  const els = new Map(); const timers = []
  const fakeEl = (id) => { const h = {}; return { handlers: h, id, hidden: false, innerHTML: '', textContent: '', value: '', disabled: false, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener(t, fn) { h[t] = fn }, focus() {}, querySelector: () => null, querySelectorAll: () => [] } }
  const document = { getElementById: (id) => { if (!els.has(id)) els.set(id, fakeEl(id)); return els.get(id) }, querySelectorAll: () => [], querySelector: () => null }
  const ctx = { document, console, URLSearchParams, navigator: {}, location: { protocol: 'http:', search: '' }, fetch: fetchImpl, setInterval: (fn) => { timers.push(fn); return timers.length }, clearInterval() {}, setTimeout: () => 0, clearTimeout() {}, scrollTo() {} }
  ctx.window = ctx
  vm.createContext(ctx)
  for (const f of ['themes.js', 'previews.js', 'app.js']) vm.runInContext(read(join(PAGE, f)), ctx, { filename: f })
  const tick = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)) }
  await tick()
  return { el: (id) => document.getElementById(id), tick, timers }
}
const withRun = (run) => ({ ...copy(EXAMPLE), run_id: run })

test('交的时候连不上：显示“这一页已过期”，不给复制选择', async () => {
  const p = await pageWith((url, opts) => (opts?.method === 'POST' ? Promise.reject(new Error('断开')) : Promise.resolve({ ok: true, json: () => Promise.resolve(withRun('20261206-aaaaaaaa')) })))
  for (let i = 0; i < 3; i++) { p.el('next').handlers.click({ target: { dataset: {}, closest: () => null } }); await p.tick() }
  p.el('next').handlers.click({ target: { dataset: {}, closest: () => null } }); await p.tick()
  assert.equal(p.el('sendFail').hidden, false)
  assert.equal(p.el('sendFail').textContent, '这一页已过期，请回 Codex 说“重新打开确认页”')
  assert.doesNotMatch(p.el('sendFail').innerHTML, /textarea|copyResult|复制/)
  assert.equal(p.el('offline').hidden, false)
  assert.equal(p.el('next').disabled, true)
})

test('服务换了一次启动（编号对不上）或连不上：心跳一到就提示过期；交上去被 409 拒也一样', async () => {
  let health = { ok: true, run_id: '20261206-aaaaaaaa' }
  const p = await pageWith((url, opts) => {
    if (opts?.method === 'POST') return Promise.resolve({ ok: false, status: 409, json: () => Promise.resolve({ error: '这一页已过期，请回 Codex 说“重新打开确认页”', expired: true }) })
    if (String(url).includes('health')) return Promise.resolve({ ok: true, json: () => Promise.resolve(health) })
    return Promise.resolve({ ok: true, json: () => Promise.resolve(withRun('20261206-aaaaaaaa')) })
  })
  p.timers.forEach((fn) => fn()); await p.tick()
  assert.equal(p.el('offline').hidden, true, '编号对得上：不提示')
  health = { ok: true, run_id: '20261206-bbbbbbbb' }
  p.timers.forEach((fn) => fn()); await p.tick()
  assert.equal(p.el('offline').hidden, false)
  assert.equal(p.el('offline').textContent, '这一页已过期，请回 Codex 说“重新打开确认页”')
  const p2 = await pageWith((url, opts) => (opts?.method === 'POST' ? Promise.resolve({ ok: false, status: 409, json: () => Promise.resolve({ expired: true }) }) : Promise.resolve({ ok: true, json: () => Promise.resolve(withRun('20261206-aaaaaaaa')) })))
  for (let i = 0; i < 4; i++) { p2.el('next').handlers.click({ target: { dataset: {}, closest: () => null } }); await p2.tick() }
  assert.equal(p2.el('sendFail').textContent, '这一页已过期，请回 Codex 说“重新打开确认页”')
})
