// 公众号写作的接口：/api/m/gzh/…（模块包的接口都挂在 /api/m/<模块编号>/ 下）。网页上的操作人记“网页”，谁写的记老板的称呼。
// 归属：公众号写作模块。
import { readFileSync } from 'node:fs'
import { moduleApp, ok, body } from '../../module-kit.ts'
import { BadRequest } from '../../services/common.ts'
import { identity } from '../../services/identity.ts'
import { localDate } from '../../db.ts'
import { now } from '../../clock.ts'
import { addTopic, articleDetail, listArticles, moveStatus, restoreVersion, saveVersion, setStyle, versions } from './articles.ts'
import { listAccounts, resolveAccount } from './accounts.ts'
import { syncWork } from './works.ts'
import { assetFile, generatedIds, importUpload, listAssets } from './assets.ts'
import { THEME_LIST, PALETTE_LIST } from '../../../shared/gzh/theme-config.ts'
import { adopt, begin, isRunning, messages, retry, send, stop } from './chat.ts'
import { codexStatus } from './codex.ts'

const WEB = '网页' as const
const owner = () => identity().owner
type Json = Record<string, unknown>
const obj = async (c: Parameters<typeof body>[0]) => { const v = await body(c); return (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Json }

export const gzhRoutes = moduleApp()

gzhRoutes.get('/articles', (c) => c.json(ok(listArticles({ status: c.req.query('status') || undefined, q: c.req.query('q') || undefined, account: c.req.query('account') || undefined }))))
gzhRoutes.post('/articles', async (c) => {
  const b = await obj(c)
  const account = typeof b.account === 'string' && b.account ? resolveAccount(b.account) : resolveAccount(undefined)
  const r = addTopic({ title: b.title, angle: b.angle, reason: b.reason, account }, { by: owner(), actor: WEB })
  return c.json(ok({ id: r.article.id, existed: r.existed }))
})
gzhRoutes.get('/articles/:id', (c) => {
  const id = c.req.param('id')
  const d = articleDetail(id)
  const assets = listAssets(id)
  return c.json(ok({ ...d, generated: generatedIds(assets.map((a) => a.id)), messages: messages(id), running: isRunning(id) }))
})
gzhRoutes.get('/articles/:id/versions', (c) => c.json(ok(versions(c.req.param('id')))))
// 保存：存成新的一版（和上一版一样就不另存）
gzhRoutes.post('/articles/:id/versions', async (c) => {
  const id = c.req.param('id')
  const b = await obj(c)
  const r = saveVersion(id, b.draft, { by: owner(), actor: WEB, origin: '网页修改', note: typeof b.note === 'string' ? b.note : undefined })
  return c.json(ok({ version: r.version, unchanged: r.unchanged }))
})
gzhRoutes.post('/articles/:id/restore', async (c) => {
  const b = await obj(c)
  const v = Number(b.version)
  if (!Number.isInteger(v) || v < 1) throw new BadRequest('要说恢复第几版')
  const r = restoreVersion(c.req.param('id'), v, { by: owner(), actor: WEB })
  return c.json(ok({ version: r.version, unchanged: r.unchanged }))
})
gzhRoutes.put('/articles/:id/style', async (c) => c.json(ok(setStyle(c.req.param('id'), (await obj(c)).style, WEB))))
// 定稿、回去改、标记已发布、撤回发布标记、放弃、恢复：只在网页上由老板点。定稿和发布时把稿件写进知识库（登记了位置才写）
gzhRoutes.post('/articles/:id/status', async (c) => {
  const id = c.req.param('id')
  const b = await obj(c)
  const action = String(b.action ?? '')
  const a = moveStatus(id, action, { published_on: b.published_on, published_url: b.published_url, today: localDate(now()) })
  const kb = action === 'finalize' || action === 'publish' ? syncWork(id) : null
  return c.json(ok({ status: a.status, kb: kb?.kb ?? null, note: kb?.note ?? null }))
})
gzhRoutes.post('/articles/:id/assets', async (c) => {
  const a = importUpload(c.req.param('id'), await obj(c), owner())
  return c.json(ok({ id: a.id, ref: `asset:${a.id}`, origin: a.origin }))
})
gzhRoutes.get('/assets/:id/file', (c) => {
  const f = assetFile(c.req.param('id'))
  return new Response(readFileSync(f.file), { headers: { 'content-type': f.type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } })
})
gzhRoutes.get('/accounts', (c) => c.json(ok(listAccounts())))
gzhRoutes.get('/themes', (c) => c.json(ok({ themes: THEME_LIST, palettes: PALETTE_LIST })))

// 写作页的对话：背后是本机 Codex（只读知识库），写成的稿件存成新的一版
gzhRoutes.get('/codex', (c) => c.json(ok(codexStatus())))
gzhRoutes.post('/start', async (c) => c.json(ok(begin(await obj(c), WEB))))
gzhRoutes.post('/articles/:id/messages', async (c) => c.json(ok(send(c.req.param('id'), { text: (await obj(c)).text }, WEB))))
gzhRoutes.post('/messages/:id/stop', (c) => c.json(ok(stop(c.req.param('id')))))
gzhRoutes.post('/messages/:id/retry', (c) => c.json(ok(retry(c.req.param('id'), WEB))))
gzhRoutes.post('/messages/:id/adopt', async (c) => c.json(ok(adopt(c.req.param('id'), Number((await obj(c)).index), WEB))))
