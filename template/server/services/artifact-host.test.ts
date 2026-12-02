import test from 'node:test'
import assert from 'node:assert/strict'
import { Hono } from 'hono'
import { artifactOrigin, artifactHostRoutes } from '../artifact-origin.ts'

test('成果地址只把 GET 成果请求交给模块，工作台页面与接口仍在原地址', async () => {
  const app = new Hono()
  app.use('*', artifactHostRoutes(async request => new Response(new URL(request.url).pathname)))
  app.all('*', c => c.text('工作台'))
  const path = '/api/m/pa/artifacts/key/网页/index.html'
  assert.equal((await app.request(artifactOrigin + path)).status, 200)
  assert.equal(await (await app.request(artifactOrigin + path)).text(), encodeURI(path))
  for (const url of ['/', '/api/live', '/api/m/pa/focus']) {
    assert.equal((await app.request(artifactOrigin + url)).status, 404)
    assert.equal(await (await app.request('http://127.0.0.1:4517' + url)).text(), '工作台')
  }
  assert.equal((await app.request(artifactOrigin + path, {method:'POST'})).status, 404)
})
