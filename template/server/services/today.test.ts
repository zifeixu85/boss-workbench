// 驾驶舱“今天要做”的口径：今天到期、过了截止日的，加上标成“进行中”的（2026-11-26 A梦 实测：移到进行中首页还是 0 件）。临时数据库里测。运行：npm test
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'

const dir = mkdtempSync(join(os.tmpdir(), 'wb-today-'))
process.env.WORKBENCH_ROOT = dir
process.env.WORKBENCH_DB = join(dir, 'workbench.db')
process.env.DEMO_TODAY = 'off'
const schedule = await import('./schedule.ts')
const { overview } = await import('./today.ts')
const { today, addDays } = await import('./common.ts')
const db = await import('../db.ts')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })

test('权限改动逐条记录方向，混合设置不丢其他项；不合并开关顺序', async () => {
  const { saveSettings, recentChanges } = await import('./today.ts')
  for (const edit_mode of ['open', 'content', 'open', 'content']) saveSettings({ edit_mode }, 'Codex')
  assert.deepEqual(recentChanges(4).map((r) => r.summary), ['设置：回到只改内容', '设置：放开改页面', '设置：回到只改内容', '设置：放开改页面'])
  saveSettings({ edit_mode: 'open', owner: '虚构老板' }, '网页')
  assert.equal(recentChanges(1)[0].summary, '设置：放开改页面；改了称呼')
})

test('今天要做：今天到期、过期的，和标成进行中的（没写截止日、截止日在以后的也算）；这周还要做不重复列；等别人的不算', () => {
  const t = today()
  const mk = (title: string, status: string, due?: string) => schedule.createTodo({ title, status, ...(due ? { due } : {}) }, '网页')
  mk('今天交报价', '待办', t)
  mk('昨天该回的', '待办', addDays(t, -1))
  mk('在做的海报', '进行中')
  mk('在做的方案', '进行中', addDays(t, 3))
  mk('下周的事', '待办', addDays(t, 3))
  mk('等供应商回', '等别人')
  const o = overview()
  assert.deepEqual(o.todos.today.map((x) => x.title).sort(), ['今天交报价', '昨天该回的', '在做的方案', '在做的海报'].sort())
  assert.deepEqual(o.todos.week.map((x) => x.title), ['下周的事'])
  const stat = o.home_stats.find((s) => s.label === '今天的待办')!
  assert.equal(stat.value, 4)
})

test('首页预览截断前保留总量：7 个风险项目仍返回总数 7，等待/应收/跟进数不按预览算', async () => {
  const { createProject } = await import('./projects.ts')
  const { createReceivable } = await import('./money.ts')
  const { createClient } = await import('./clients.ts')
  const before = overview()
  for (let i = 0; i < 7; i++) {
    createProject({ name: `风险项目${i}`, risk: '尚未拿到图纸', due: addDays(today(), -1), waiting_on: '对方', stage: '进行中' }, '网页')
    createReceivable({ milestone: `尾款${i}`, amount: 100, due: addDays(today(), -1) }, '网页')
    createClient({ name: `回访客户${i}`, next_follow: today(), kind: '客户', stage: '新线索' }, '网页')
  }
  const o = overview()
  assert.equal(o.risks.length, 5)
  assert.equal(o.risks_count, before.risks_count + 7)
  assert.equal(o.risks_count - 3, 4)
  assert.equal(o.follow.waitingOn.length, 5)
  assert.equal(o.follow.waitingCount, before.follow.waitingCount + 7)
  assert.equal(o.cash.overdueList.length, 4)
  assert.equal(o.cash.attentionCount, before.cash.attentionCount + 7)
  assert.equal(o.follow.dueCount, before.follow.dueCount + 7)
  assert.equal(o.follow.otherDueCount, o.follow.dueCount - o.key_clients.slice(0, 5).filter(c => c.next_follow && c.next_follow <= addDays(today(), 2)).length)
})

test('外测 B8：答应客户但没定日期的事单列“没定日期的承诺”；定了日期的、已兑现的不进这组；客户模块关着不列', async () => {
  const { createClient } = await import('./clients.ts')
  const { addPromise } = await import('../modules/crm/actions.ts')
  const modules = await import('./modules.ts')
  const c = createClient({ name: '哆啦铜锣烧铺' }, '网页')
  addPromise({ client_id: c.id, text: '给大雄留两盒试吃', to_whom: '大雄', said_on: '2026-12-01' }, '网页')
  addPromise({ client_id: c.id, text: '周五前发报价', due: addDays(today(), 3) }, '网页')
  const done = addPromise({ client_id: c.id, text: '已经寄了样品' }, '网页') as { id: string }
  db.run("UPDATE client_promises SET status = '已兑现' WHERE id = :id", { id: done.id })
  modules.setModules('all', '网页')
  const o = overview()
  assert.deepEqual(o.follow.undatedPromises.map((p) => [p.client_name, p.text, p.to_whom, p.said_on]), [['哆啦铜锣烧铺', '给大雄留两盒试吃', '大雄', '2026-12-01']])
  assert.equal(o.follow.undatedCount, 1)
  modules.toggleModules([], ['clients'], '网页')
  assert.equal(overview().follow.undatedCount, 0)
  modules.setModules('all', '网页')
})
