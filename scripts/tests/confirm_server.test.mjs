// 确认页服务（scripts/confirm_ui/server.mjs）的测试。在仓库根目录（boss-workbench 文件夹）运行：node --test scripts/tests/confirm_server.test.mjs
// 每个用例在临时文件夹里起一次确认页（--daemon --no-open，不开浏览器），用完 --shutdown 关掉，不留进程。
// 安装 Skill 时不带 tests/。
import { request } from 'node:http'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, copyFileSync, existsSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const UI = join(HERE, '..', 'confirm_ui')
const SERVER = join(UI, 'server.mjs')
const run = (...args) => spawnSync(process.execPath, [SERVER, ...args], { encoding: 'utf8', timeout: 20_000 })

// 浏览器（Chrome、Edge、Safari、Firefox）一律拒绝打开的端口（1024 以上的那些），开在这上面老板根本看不到页面
const BROWSER_BLOCKED = [1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]

function workDir() {
  const dir = mkdtempSync(join(tmpdir(), 'boss-workbench-confirm-'))
  copyFileSync(join(UI, 'example', 'recommendations.json'), join(dir, 'recommendations.json'))
  return dir
}

const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
function waitGone(pid) {
  const until = Date.now() + 5000
  while (alive(pid) && Date.now() < until) spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 100)'])
  return !alive(pid)
}

/** 起一次确认页，返回它实际用的端口；不管成败最后都关掉，并等进程真的退出 */
function startAndStop(extra) {
  const dir = workDir()
  let pid = null
  try {
    const r = run(dir, '--daemon', '--no-open', ...extra)
    assert.equal(r.status, 0, r.stderr || r.stdout)
    pid = JSON.parse(readFileSync(join(dir, '.confirm_ui.lock'), 'utf8')).pid
    const m = r.stdout.match(/http:\/\/127\.0\.0\.1:(\d+)\//)
    assert.ok(m, `没打印网址：${r.stdout}`)
    return Number(m[1])
  } finally {
    run(dir, '--shutdown')
    assert.ok(!existsSync(join(dir, '.confirm_ui.lock')), '关掉以后不该留下锁文件')
    if (pid) assert.ok(waitGone(pid), `确认页进程 ${pid} 关不掉`)
    rmSync(dir, { recursive: true, force: true })
  }
}

test('确认页不开在浏览器拒绝的端口上（5060、5061 这类）：跳到下一个能打开的', () => {
  for (const p of [5060, 6665]) {
    const port = startAndStop(['--port', String(p)])
    assert.ok(!BROWSER_BLOCKED.includes(port), `从 ${p} 起，结果开在了浏览器打不开的 ${port}`)
    assert.ok(port > p && port < p + 25, `从 ${p} 起，应该就近往后找，结果是 ${port}`)
  }
})

test('不写 --port 时，默认端口浏览器能打开', () => {
  const port = startAndStop([])
  assert.ok(!BROWSER_BLOCKED.includes(port), `默认开在了浏览器打不开的 ${port}`)
})

const manual = () => ({ schema: 'boss-workbench-confirm/2', status: 'confirmed', modules: [{ id: 'today' }], theme: 'jade', schedule: { mode: 'manual', notifications_enabled: false, autostart_enabled: false, boot: null, view: null, prepare_at: null, notify_at: null } })
const reminders = () => ({ ...manual(), schedule: { ...manual().schedule, mode: 'reminders', notifications_enabled: true, view: '0830', notify_at: '08:30' } })
function post(url, body) {
  return new Promise((resolve, reject) => {
    const req = request(url + 'api/result', { method: 'POST', agent: false, headers: { 'Content-Type': 'application/json', Connection: 'close' } }, res => {
      let body = ''; res.on('data', x => { body += x }); res.on('end', () => resolve({ status: res.statusCode, body }))
    })
    req.on('error', reject); req.end(JSON.stringify(body))
  })
}
async function withPage(fn, setup) {
  const dir = workDir(); let lock
  try {
    if (setup) setup(dir)
    const r = run(dir, '--daemon', '--no-open', '--port', '47720')
    assert.equal(r.status, 0, r.stderr || r.stdout)
    lock = JSON.parse(readFileSync(join(dir, '.confirm_ui.lock'), 'utf8'))
    await fn(dir, lock.url)
  } finally {
    run(dir, '--shutdown')
    if (lock) assert.ok(waitGone(lock.pid), '确认服务器必须退出')
    rmSync(dir, { recursive: true, force: true })
  }
}
for (const [name, make] of [['手动', manual], ['提醒但不自启', reminders]]) {
  test('真实 HTTP 回执：' + name, async () => withPage(async (dir, url) => {
    const body = make()
    assert.equal((await post(url, body)).status, 200)
    const saved = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
    assert.deepEqual(saved.schedule, body.schedule)
    assert.equal(saved.schema, body.schema)
    assert.ok(saved.saved_at)
  }))
}
test('拒绝模糊旧回执和互相矛盾的开关；拒绝后没有 result 文件', async () => withPage(async (dir, url) => {
  const variants = [
    { status: 'confirmed', modules: [], theme: 'jade', schedule: { notify_at: null } },
    { ...manual(), schema: 'boss-workbench-confirm/1' },
    { ...manual(), schedule: { ...manual().schedule, notifications_enabled: true } },
    { ...manual(), schedule: { ...manual().schedule, autostart_enabled: true } },
    { ...manual(), schedule: { ...manual().schedule, autostart_enabled: 'false' } },
    { ...manual(), schedule: { ...manual().schedule, notify_at: '08:30' } },
    { ...manual(), schedule: { ...manual().schedule, prepare_at: '08:15' } },
    { ...reminders(), schedule: { ...reminders().schedule, notifications_enabled: false } },
    { ...reminders(), schedule: { ...reminders().schedule, notify_at: null } },
  ]
  for (const body of variants) {
    assert.equal((await post(url, body)).status, 400, JSON.stringify(body))
    assert.equal(existsSync(join(dir, 'result.json')), false)
  }
}))
test('旧 result 按原字节留存；旧推荐仍可打开，新确认不迁移旧授权', async () => {
  const legacy = '{"status":"confirmed","schedule":{"notify_at":null},"auto":[{"label":"提醒","value":"都开"}]}\n'
  await withPage(async (dir, url) => {
    const archive = readdirSync(dir).find(n => n.startsWith('result-上次-'))
    assert.ok(archive)
    assert.equal(readFileSync(join(dir, archive), 'utf8'), legacy)
    assert.equal((await post(url, manual())).status, 200)
    assert.equal(readFileSync(join(dir, archive), 'utf8'), legacy)
  }, dir => writeFileSync(join(dir, 'result.json'), legacy))
})

// ── 2026-12-01：配色只写编号；boss、profile 空着不让开；交上来的配色要认得出；回执里带 result.json 在哪
test('推荐里不写 themes 也能开；theme 写错、称呼或复述空着：启动时就说清缺什么', () => {
  const bad = [
    [(r) => { r.theme = '不存在的配色' }, /不是现有配色/],
    [(r) => { r.boss.call = '' }, /boss\.call/],
    [(r) => { r.profile = [] }, /profile/],
  ]
  for (const [change, msg] of bad) {
    const dir = workDir()
    try {
      const r = JSON.parse(readFileSync(join(dir, 'recommendations.json'), 'utf8'))
      change(r)
      writeFileSync(join(dir, 'recommendations.json'), JSON.stringify(r))
      const out = run(dir, '--daemon', '--no-open', '--port', '47740')
      assert.equal(out.status, 1, out.stdout)
      assert.match(out.stderr, msg)
    } finally { run(dir, '--shutdown'); rmSync(dir, { recursive: true, force: true }) }
  }
})
// ── 2026-12-06 Windows 内测：wants 传成字符串数组（照回执的写法），第二步顶上出 3 个空白胶囊 → 启动时就说清
test('wants 写成字符串、缺 id 或 label、编号重复、module 不是推荐里的模块：启动时报中文错，说清该怎么写', () => {
  const bad = [
    [(r) => { r.wants = ['昨天各平台卖得怎么样', '今天先做什么', '客户谁该跟'] }, /wants 第 1 项要写成 \{ "id"[\s\S]*"label"/],
    [(r) => { r.wants = 'x' }, /wants 要是一个列表/],
    [(r) => { r.wants = [{ id: 'a', label: '' }] }, /wants 第 1 项缺 label/],
    [(r) => { r.wants = [{ id: 'a', label: '甲' }, { id: 'a', label: '乙' }] }, /wants 里的编号“a”重复了/],
    [(r) => { r.wants = [{ id: 'a', label: '甲', module: '没有这个模块' }] }, /wants 第 1 项的 module “没有这个模块”不是 modules 里的模块/],
  ]
  for (const [change, msg] of bad) {
    const dir = workDir()
    try {
      const r = JSON.parse(readFileSync(join(dir, 'recommendations.json'), 'utf8'))
      change(r)
      writeFileSync(join(dir, 'recommendations.json'), JSON.stringify(r))
      const out = run(dir, '--daemon', '--no-open', '--port', '47741')
      assert.equal(out.status, 1, out.stdout)
      assert.match(out.stderr, msg)
    } finally { run(dir, '--shutdown'); rmSync(dir, { recursive: true, force: true }) }
  }
})

test('交上来的配色：现有编号、旧编号能收；认不出的拒收；收下后告诉页面存在哪', async () => withPage(async (dir, url) => {
  assert.equal((await post(url, { ...manual(), theme: '随便写的' })).status, 400)
  assert.equal(existsSync(join(dir, 'result.json')), false)
  const ok = await post(url, { ...manual(), theme: 'cosmic-night' })
  assert.equal(ok.status, 200)
  assert.equal(JSON.parse(ok.body).path, join(dir, 'result.json'))
}))

// ── 2026-12-06 外测 B5：每次启动一个编号；旧页面交上来的编号对不上不收；老板贴回来的选择先对编号再存
function getJson(url) {
  return new Promise((resolve, reject) => {
    request(url, { agent: false, headers: { Connection: 'close' } }, res => { let b = ''; res.on('data', x => { b += x }); res.on('end', () => resolve(JSON.parse(b))) }).on('error', reject).end()
  })
}
test('启动编号：页面、回执、result.json 都带；编号对不上的提交不存；--check-run 对上才放行', async () => withPage(async (dir, url) => {
  const lock = JSON.parse(readFileSync(join(dir, '.confirm_ui.lock'), 'utf8'))
  assert.match(lock.run_id, /^\d{8}-[0-9a-f]{8}$/)
  assert.equal((await getJson(url + 'api/health')).run_id, lock.run_id)
  assert.equal((await getJson(url + 'api/recommendations')).run_id, lock.run_id)
  const stale = await post(url, { ...manual(), run_id: '20261201-deadbeef' })
  assert.equal(stale.status, 409)
  assert.match(JSON.parse(stale.body).error, /这一页已过期，请回 Codex 说“重新打开确认页”/)
  assert.equal(existsSync(join(dir, 'result.json')), false, '旧页面的选择不存')
  const okRun = run(dir, '--check-run', lock.run_id)
  assert.equal(okRun.status, 0, okRun.stdout)
  const bad = run(dir, '--check-run', '20261201-deadbeef')
  assert.equal(bad.status, 3)
  assert.match(bad.stdout, /重新打开确认页/)
  assert.equal(run(dir, '--check-run', '').status, 3, '没带编号（旧版页面贴回来的）也不存')
  const done = await post(url, { ...manual(), run_id: lock.run_id })
  assert.equal(done.status, 200)
  assert.equal(JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8')).run_id, lock.run_id)
}))
