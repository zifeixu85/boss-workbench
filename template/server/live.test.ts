// /api/live（live.ts）：老页面限时、新页面按 ttl 到点说 bye、notify=on 计入提醒的浏览器数。
import test from 'node:test'
import assert from 'node:assert/strict'
import { Hono } from 'hono'
import { createLive, parseTtl } from './live.ts'

const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/
const setup = (o: { legacyTtlMs?: number; heartbeatMs?: number } = {}) => {
  const live = createLive({ isLocal: (h) => LOCAL.test(h), ...o })
  const app = new Hono()
  live.mount(app)
  return { live, app }
}
const readAll = async (res: Response) => await res.text()

test('ttl 限在 5～600 秒，不带就不限时', () => {
  assert.equal(parseTtl(undefined), null)
  assert.equal(parseTtl('abc'), null)
  assert.equal(parseTtl('1'), 5000)
  assert.equal(parseTtl('30'), 30_000)
  assert.equal(parseTtl('99999'), 600_000)
})

test('老页面（不带 v）：告诉浏览器 60 秒后再重连，连一会儿就断', async () => {
  const { app, live } = setup({ legacyTtlMs: 50 })
  const res = await app.request('/api/live')
  assert.equal(res.headers.get('content-type'), 'text/event-stream')
  const text = await readAll(res)
  assert.match(text, /retry: 60000/)
  assert.match(text, /"reason":"hello"/)
  assert.match(text, /event: bye/)
  assert.equal(live.size(), 0)
})

test('新页面不带 ttl 一直连着、收得到推送；带 notify=on 算一个能弹浏览器通知的页面', async () => {
  const { app, live } = setup({ heartbeatMs: 20 })
  const ac = new AbortController()
  const res = await app.request('/api/live?v=2&notify=on', { signal: ac.signal })
  const reader = res.body!.getReader()
  const dec = new TextDecoder()
  let text = ''
  while (!text.includes('hello')) text += dec.decode((await reader.read()).value)
  assert.doesNotMatch(text, /retry:/)
  assert.equal(live.size(), 1)
  assert.equal(live.notifyBrowsers(), 1)
  live.broadcast({ popups: [] }, 'reminder')
  while (!text.includes('event: reminder')) text += dec.decode((await reader.read()).value)
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(live.size(), 1, '不限时的连接过了几次心跳还在')
  await reader.cancel()
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(live.notifyBrowsers(), 0)
})

test('别的网站来的连接带 notify=on 也不算', async () => {
  const { app, live } = setup({ legacyTtlMs: 30 })
  const res = await app.request('/api/live?notify=on', { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } })
  const reader = res.body!.getReader()
  await reader.read()
  assert.equal(live.notifyBrowsers(), 0)
  await reader.cancel()
})
