// 确认页滚动的真机回归（2026-12-01）：无界面 Chrome 里派发真的滚轮事件，从页面各处都要能把页面滚到底、列表最后一项不被底栏挡住。
// 本机没有 Chrome 时跳过。用完关掉 Chrome 和确认页服务，临时文件夹删掉。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const UI = fileURLToPath(new URL('../confirm_ui/', import.meta.url))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function chrome(profile) {
  const port = 9700 + Math.floor(Math.random() * 200)
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--hide-scrollbars', '--force-prefers-reduced-motion', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  let t = []
  for (let i = 0; i < 50 && !t.length; i++) { await sleep(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((x) => x.type === 'page') } catch { /* 还没起来 */ } }
  if (!t.length) { proc.kill(); throw new Error('无界面 Chrome 没起来') }
  const ws = new WebSocket(t[0].webSocketDebuggerUrl)
  await Promise.race([new Promise((r) => ws.addEventListener('open', r)), sleep(10_000).then(() => { proc.kill(); throw new Error('连不上无界面 Chrome') })])
  let id = 0; const pending = new Map()
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } })
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value
  return { send, ev, close: () => { try { ws.close() } catch { /* 已关 */ } proc.kill() } }
}

test('确认页第二步、第三步：窗口很矮（1024×640）、很窄（480×800）时，鼠标在列表、预览、顶栏上滚轮都能滚到底，最后一项不被底栏挡住', { skip: !existsSync(CHROME) && '本机没有 Chrome', timeout: 120_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wb-confirm-scroll-'))
  copyFileSync(join(UI, 'example', 'recommendations.json'), join(dir, 'recommendations.json'))
  const run = (...a) => spawnSync(process.execPath, [join(UI, 'server.mjs'), dir, ...a], { encoding: 'utf8', timeout: 20000 })
  const started = run('--daemon', '--no-open', '--port', '47790')
  assert.equal(started.status, 0, started.stderr)
  const url = started.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
  const c = await chrome(join(dir, 'chrome'))
  try {
    await c.send('Page.enable')
    for (const [w, h] of [[1024, 640], [480, 800]]) {
      await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
      for (const step of [1, 2]) {
        for (const [x, y] of [[Math.min(200, w * 0.4), h * 0.6], [w * 0.7, h * 0.55], [w * 0.5, 20]]) {
          await c.send('Page.navigate', { url: `${url}?step=${step}&active=pa` }); await sleep(1200)
          for (let i = 0; i < 30; i++) { await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.round(x), y: Math.round(y), deltaX: 0, deltaY: 300 }); await sleep(30) }
          await sleep(200)
          const s = await c.ev(`(() => { const se = document.scrollingElement; const list = document.getElementById(${step === 1 ? "'modList'" : "'themes'"}); const rows = list.querySelectorAll('.mrow,.trow'); const foot = document.querySelector('.footbar').getBoundingClientRect().top; return { at: se.scrollTop, max: se.scrollHeight - innerHeight, inner: list.scrollHeight - list.clientHeight, last: rows[rows.length - 1].getBoundingClientRect().bottom - foot } })()`)
          const where = `${w}×${h} 第${step + 1}步 鼠标在 (${Math.round(x)},${Math.round(y)})`
          assert.ok(s.at >= s.max - 2, `${where}：页面停在 ${s.at}/${s.max}`)
          assert.ok(s.inner <= 2, `${where}：列表自己还能滚 ${s.inner}px，鼠标不在上面时后几项看不到`)
          assert.ok(s.last <= 0, `${where}：最后一项被底栏挡住 ${Math.round(s.last)}px`)
        }
      }
    }
  } finally {
    c.close()
    run('--shutdown')
    await sleep(300)
    rmSync(dir, { recursive: true, force: true })
  }
})
