// /api 写请求的把关（server/index.ts 的全局中间件用 api-guard.ts）：内测反馈 DELETE /api/events/:id 空包、不带 JSON 头回 415。
// DELETE 没有请求体时不要求 Content-Type: application/json；有体又不是 JSON 照样拒；POST / PATCH 照旧要 JSON。运行：npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hono } from 'hono'
import { writeRejection } from './api-guard.ts'

const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/
const app = new Hono()
app.use('/api/*', async (c, next) => {
  const no = writeRejection(c.req.method, (k) => c.req.header(k), (h) => LOCAL.test(h))
  if (no) return c.json({ ok: false, error: no.error }, no.status)
  await next()
})
app.delete('/api/events/:id', (c) => c.json({ ok: true, id: c.req.param('id') }))
app.post('/api/events', (c) => c.json({ ok: true }))

const req = (method: string, init: { headers?: Record<string, string>; body?: string } = {}) =>
  app.request(method === 'POST' ? '/api/events' : '/api/events/e_dora1', { method, body: init.body,
    // 真的从网络上来的请求，有请求体就带 Content-Length（app.request 不会自己补）
    headers: { host: '127.0.0.1:4517', ...(init.body ? { 'content-length': String(Buffer.byteLength(init.body)) } : {}), ...init.headers } })

test('DELETE 空包、不带 Content-Type：放行（原来回 415）', async () => {
  const r = await req('DELETE')
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { ok: true, id: 'e_dora1' })
  const zero = await req('DELETE', { headers: { 'content-length': '0' } })
  assert.equal(zero.status, 200, 'Content-Length: 0 也算没有请求体')
})

test('DELETE 带 JSON 照样能用；带了别的格式的请求体仍然拒（415）', async () => {
  assert.equal((await req('DELETE', { headers: { 'content-type': 'application/json' }, body: '{}' })).status, 200)
  const form = await req('DELETE', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=1' })
  assert.equal(form.status, 415)
  assert.match((await form.json() as { error: string }).error, /请用 JSON 提交/)
})

test('POST 还是要 JSON（空包也不放行）；跨站来源一律 403', async () => {
  assert.equal((await req('POST')).status, 415)
  assert.equal((await req('POST', { headers: { 'content-type': 'text/plain' }, body: 'x' })).status, 415)
  assert.equal((await req('POST', { headers: { 'content-type': 'application/json' }, body: '{}' })).status, 200)
  assert.equal((await req('DELETE', { headers: { origin: 'https://evil.example' } })).status, 403)
})

test('GET 不管格式；分块传的 DELETE 算有请求体', () => {
  assert.equal(writeRejection('GET', () => undefined, () => true), null)
  assert.equal(writeRejection('DELETE', () => undefined, () => true), null)
  assert.equal(writeRejection('DELETE', (k) => (k === 'transfer-encoding' ? 'chunked' : undefined), () => true)?.status, 415, '分块传的算有请求体')
})
