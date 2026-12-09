// 大客户管理模块的接口：核心挂在 /api/m/accounts/ 下（server/modules.gen.ts）。
// 看板、关怀、提取、应收款这些页读写的是核心的 /api/crm/… 接口；这里只有模块多出来的：按人看、负责人、在等谁、标大客户。
import { moduleApp, ok, body } from '../../module-kit.ts'
import { tx } from '../../db.ts'
import { setKey, setOwner, setWaiting, stuck, whoOf } from './service.ts'

type Patch = { owner?: unknown; waiting_on?: unknown; key?: unknown; reason?: unknown }
export const accountsRoutes = moduleApp()
accountsRoutes.get('/stuck', (c) => c.json(ok(stuck())))
accountsRoutes.get('/who/:id', (c) => c.json(ok(whoOf(c.req.param('id')))))
accountsRoutes.patch('/who/:id', async (c) => {
  const b = (await body(c)) as Patch
  const id = c.req.param('id')
  const out: unknown[] = []
  // 一次改几样放在一个事务里：有一样不行就都不改，不留一半
  tx(() => {
  if (b.owner !== undefined) out.push(setOwner(id, { owner: b.owner, reason: b.reason }, '网页'))
  if (b.waiting_on !== undefined) out.push(setWaiting(id, { waiting_on: b.waiting_on, reason: b.reason }, '网页'))
  if (b.key !== undefined) out.push(setKey(id, { on: b.key, reason: b.reason }, '网页'))
  })
  return c.json(ok({ changed: out, now: whoOf(id) }))
})
