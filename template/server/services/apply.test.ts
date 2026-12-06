// 一张清单一次写入（apply）、模块开关、待办“谁做”：临时数据库里测。运行：npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'

const dir = mkdtempSync(join(os.tmpdir(), 'wb-apply-'))
process.env.WORKBENCH_ROOT = dir
process.env.WORKBENCH_DB = join(dir, 'workbench.db')
process.env.DEMO_TODAY = 'off'
const clients = await import('./clients.ts')
const schedule = await import('./schedule.ts')
const projects = await import('./projects.ts')
const modules = await import('./modules.ts')
const { applyPlan } = await import('./apply.ts')
const { all, get } = await import('../db.ts')

const count = (sql: string, p = {}) => Number(get<{ n: number }>(sql, p)?.n ?? 0)

test('预演：照样检查、什么都不留；加 yes 才写，待办带上谁做和来源', () => {
  const c = clients.createClient({ name: '云杉物流', stage: '需求确认' }, '网页')
  const plan = {
    material: '00-收件箱/2030-10-28-云杉物流-电话.md',
    steps: [
      { do: 'log', client: '云杉物流', text: '王总要两套年会礼盒报价', date: '2030-10-28', channel: '电话' },
      { do: 'todo', title: '做两套报价方案', owner: '小周', due: '2030-10-30', client: '云杉物流' },
      { do: 'promise', client: '云杉物流', text: '10/30 前发两套方案', to: '王总', due: '2030-10-30' },
      { do: 'stage', client: '云杉物流', stage: '方案中', reason: '王总要两套方案' },
    ],
  }
  const dry = applyPlan(plan, { yes: false, actor: 'Codex' })
  assert.equal(dry.done, false)
  assert.equal(dry.steps.length, 4)
  assert.equal(count('SELECT COUNT(*) AS n FROM todos WHERE client_id = :id', { id: c.id }), 0, '预演不留待办')
  assert.equal(count('SELECT COUNT(*) AS n FROM interactions WHERE client_id = :id', { id: c.id }), 0, '预演不留往来')
  assert.equal(clients.findClient(c.id).stage, '需求确认', '预演不改阶段')

  const done = applyPlan(plan, { yes: true, actor: 'Codex' })
  assert.equal(done.done, true)
  const todo = all<{ owner: string; source: string }>("SELECT owner, source FROM todos WHERE client_id = :id AND title = '做两套报价方案'", { id: c.id })[0]
  assert.equal(todo.owner, '小周')
  assert.equal(todo.source, '00-收件箱/2030-10-28-云杉物流-电话.md')
  assert.equal(clients.findClient(c.id).stage, '方案中')
  assert.equal(count("SELECT COUNT(*) AS n FROM client_promises WHERE client_id = :id AND status = '待兑现'", { id: c.id }), 1)
})

test('中间一步不行：整张都不写，报第几步、说人话', () => {
  clients.createClient({ name: '禾木瑜伽', stage: '方案中' }, '网页')
  const before = count('SELECT COUNT(*) AS n FROM todos')
  assert.throws(() => applyPlan({ steps: [
    { do: 'todo', title: '这条不该留下', owner: '小周' },
    { do: 'stage', client: '禾木瑜伽', stage: '成交了', reason: '测试' },
  ] }, { yes: true, actor: 'Codex' }), (e: Error) => /第 2 步.*阶段只能是/.test(e.message) && !e.message.includes('"code"'))
  assert.equal(count('SELECT COUNT(*) AS n FROM todos'), before)
})

test('项目：下一步、在等谁、里程碑一起写', () => {
  projects.createProject({ name: '年底企业团购', stage: '进行中' }, '网页')
  applyPlan({ steps: [
    { do: 'project', project: '年底企业团购', next_step: '等云杉定预算', waiting_on: '云杉财务' },
    { do: 'milestone', project: '年底企业团购', date: '2030-12-20', title: '云杉年会' },
  ] }, { yes: true, actor: 'Codex' })
  const p = projects.getProject('年底企业团购')
  assert.equal(p.project.waiting_on, '云杉财务')
  assert.equal(p.milestones.length, 1)
})

test('待办“谁做”空着就是老板自己（存成空，不存空字符串）', () => {
  const t = schedule.createTodo({ title: '自己的事', owner: '  ' }, '网页') as { owner: string | null }
  assert.equal(t.owner, null)
})

test('通用接口改阶段要写原因；阶段没变照常保存别的字段', () => {
  const c = clients.createClient({ name: '南屿精品酒店', stage: '合作中' }, '网页')
  assert.throws(() => clients.updateClient(c.id, { stage: '暂停' }, '网页'), /改阶段要写一句原因/)
  const after = clients.updateClient(c.id, { stage: '合作中', note: '月结' }, '网页')
  assert.equal(after.stage, '合作中')
})

test('模块开关：整组设、打开、收起，关依赖要先关用它的', () => {
  assert.equal(modules.list().all_on, true)
  modules.setModules('kb', 'Codex')
  assert.deepEqual(modules.enabled(), ['today', 'projects', 'inbox', 'kb', 'settings']) // 基础版自动带上；待办与日程可选（2026-12-01）
  modules.setModules('kb,tasks', 'Codex')
  assert.deepEqual(modules.enabled(), ['today', 'tasks', 'projects', 'inbox', 'kb', 'settings'])
  modules.toggleModules(['biz'], [], 'Codex')
  assert.ok(modules.isOn('data'))
  assert.throws(() => modules.toggleModules([], ['data'], 'Codex'), /还在被经营用着/)
  assert.throws(() => modules.toggleModules([], ['today'], 'Codex'), /一定要开着/)
  assert.throws(() => modules.toggleModules([], ['inbox'], 'Codex'), /一定要开着/)
  assert.throws(() => modules.setModules('tasks,money', 'Codex'), /模板里没有这些模块：money/)
  modules.setModules('all', 'Codex')
  assert.equal(modules.list().all_on, true)
})

test('外测 B10：同一批写入里的承诺挂到这次电话上，说的日期用电话那天（不是写进工作台那天）；单独加的承诺说的日期留空，显示退回往来或创建日', async () => {
  const { profile } = await import('../modules/crm/service.ts')
  const { addPromise } = await import('../modules/crm/actions.ts')
  const c = clients.createClient({ name: '哆啦铜锣烧铺', stage: '需求确认' }, '网页')
  applyPlan({ steps: [
    { do: 'log', client: '哆啦铜锣烧铺', text: '大雄问年会要 50 盒铜锣烧', date: '2030-12-09', channel: '电话' },
    { do: 'promise', client: '哆啦铜锣烧铺', text: '周五前给两档报价', to: '大雄' },
  ] }, { yes: true, actor: 'Codex' })
  const talk = get<{ id: string }>("SELECT id FROM interactions WHERE client_id = :id AND date = '2030-12-09'", { id: c.id })!
  const p = get<{ interaction_id: string | null; said_date: string | null }>("SELECT interaction_id, said_date FROM client_promises WHERE client_id = :id AND text = '周五前给两档报价'", { id: c.id })!
  assert.equal(p.interaction_id, talk.id, '承诺带上这次电话的编号')
  assert.equal(p.said_date, '2030-12-09', '说的日期是电话那天')
  const shown = (profile(c.id).promises as unknown as { text: string; said_on: string }[]).find((x) => x.text === '周五前给两档报价')!
  assert.equal(shown.said_on, '2030-12-09')
  // 写清了说的日期就用写的
  applyPlan({ steps: [{ do: 'promise', client: '哆啦铜锣烧铺', text: '下周补一张试吃券', said: '2030-12-08' }] }, { yes: true, actor: 'Codex' })
  assert.equal(get<{ said_date: string }>("SELECT said_date FROM client_promises WHERE text = '下周补一张试吃券'")!.said_date, '2030-12-08')
  // 旧数据 / 手动加、没写日期：said_date 为空，显示退回创建日
  const loose = addPromise({ client_id: c.id, text: '记得问口味' }, '网页') as { id: string; said_date: string | null; created_at: string }
  assert.equal(loose.said_date, null)
  assert.equal((profile(c.id).promises as unknown as { id: string; said_on: string }[]).find((x) => x.id === loose.id)!.said_on, loose.created_at.slice(0, 10))
  // 挂到别的客户的往来上：不收
  const other = clients.createClient({ name: '静香烘焙', stage: '需求确认' }, '网页')
  assert.throws(() => addPromise({ client_id: other.id, text: '挂错了', interaction_id: talk.id }, '网页'), /不是静香烘焙的/)
})

test('外测 B9：同名同时间的日程不重复建，回原来那条；回执说清提醒开没开', async () => {
  const { eventRemindText } = await import('../reminders/settings.ts')
  const { run } = await import('../db.ts')
  const a = schedule.createEvent({ title: '和大雄试吃铜锣烧', start: '2030-12-10T15:00' }, 'Codex') as { id: string; existed?: boolean }
  const b = schedule.createEvent({ title: '和大雄试吃铜锣烧', start: '2030-12-10T15:00' }, 'Codex') as { id: string; existed?: boolean }
  assert.equal(b.id, a.id)
  assert.equal(b.existed, true)
  assert.equal(count("SELECT COUNT(*) AS n FROM events WHERE title = '和大雄试吃铜锣烧'"), 1)
  assert.notEqual((schedule.createEvent({ title: '和大雄试吃铜锣烧', start: '2030-12-11T15:00' }, 'Codex') as { id: string }).id, a.id, '换了时间是另一条')
  const r = applyPlan({ steps: [{ do: 'event', title: '和大雄试吃铜锣烧', start: '2030-12-10T15:00' }] }, { yes: true, actor: 'Codex' })
  assert.match(r.steps[0].text, /已经有了，没有重复建/)
  run("INSERT INTO settings (key, value) VALUES ('remind_on', '0') ON CONFLICT(key) DO UPDATE SET value = '0'")
  assert.match(eventRemindText(false), /提醒现在关着：到时候不会弹提醒.*说“打开提醒”/)
  run("UPDATE settings SET value = '1' WHERE key = 'remind_on'")
  assert.match(eventRemindText(false), /提醒开着：开始前 15 分钟会弹一条提醒/)
  assert.match(eventRemindText(true), /全天的日程不单独弹/)
})

test('内测反馈：project 一步 next_step 和 step 两种写法都认（和命令行 project-set --step 对上）；两个都写又不一样就报错', () => {
  projects.createProject({ name: '哆啦任意门二期', stage: '进行中' }, '网页')
  applyPlan({ steps: [{ do: 'project', project: '哆啦任意门二期', step: '周五前和大雄对一遍门框尺寸' }] }, { yes: true, actor: 'Codex' })
  assert.equal(projects.getProject('哆啦任意门二期').project.next_step, '周五前和大雄对一遍门框尺寸')
  applyPlan({ steps: [{ do: 'project', project: '哆啦任意门二期', next_step: '等静香回门的颜色' }] }, { yes: true, actor: 'Codex' })
  assert.equal(projects.getProject('哆啦任意门二期').project.next_step, '等静香回门的颜色')
  assert.throws(() => applyPlan({ steps: [{ do: 'project', project: '哆啦任意门二期', step: '甲', next_step: '乙' }] }, { yes: false, actor: 'Codex' }),
    /第 1 步（project）.*step 和 next_step 是同一个意思/)
})

test('内测反馈：清单里写了不认识的字段要报中文错（列出不认识的和认得的），预演也报，整张都不写', () => {
  projects.createProject({ name: '哆啦竹蜻蜓', stage: '进行中' }, '网页')
  const before = count('SELECT COUNT(*) AS n FROM todos')
  const plan = { steps: [
    { do: 'todo', title: '这条不该留下' },
    { do: 'project', project: '哆啦竹蜻蜓', nextstep: '写错了字段名', owner: '大雄' },
  ] }
  for (const yes of [false, true]) {
    assert.throws(() => applyPlan(plan, { yes, actor: 'Codex' }), (e: Error) =>
      /第 2 步（project）没办成：不认识的字段 nextstep、owner/.test(e.message) && /认得的字段：.*next_step.*step/.test(e.message) && /整张清单都没写入/.test(e.message))
  }
  assert.equal(count('SELECT COUNT(*) AS n FROM todos'), before, '预演、正式写都没留下第 1 步的待办')
  assert.equal(projects.getProject('哆啦竹蜻蜓').project.next_step, null)
  // 别的步骤种类也查（日程写成 time 不认）
  assert.throws(() => applyPlan({ steps: [{ do: 'event', title: '哆啦试飞竹蜻蜓', start: '2030-12-12', time: '10:00' }] }, { yes: false, actor: 'Codex' }),
    /不认识的字段 time/)
})
