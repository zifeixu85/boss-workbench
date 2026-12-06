import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
const dir = mkdtempSync(join(tmpdir(), 'wb-automations-'))
process.env.WORKBENCH_ROOT = dir
process.env.WORKBENCH_DB = join(dir, 'workbench.db')
process.env.DEMO_TODAY = 'off'
const { open, all } = await import('../db.ts'); open()
const { registerAutomation, recordAutomation, automationList } = await import('./registry.ts')
const { allJobs } = await import('./service.ts')
after(() => { try { rmSync(dir, { recursive: true, force: true }) } catch { /* Windows 上数据库文件还开着，临时文件夹删不掉（EPERM）：不算测试失败，留给系统清理 */ } })
const rule = { id: 'demo.wechat', name: '微信聊天读取', runner: 'Codex 自动化', source: '本机微信', schedule: '每天 09:00 Asia/Shanghai', scope: { people: ['芳芳'], groups: ['山野小铺运营'], folders: [] }, stale_hours: 24 }
const report = (key: string, status: string, at: string) => ({ run_key: key, status, started_at: at, finished_at: at, rows_count: 5, session_ids: ['codex:demo'], next_run_at: '2030-03-06T01:00:00Z' })
test('登记、改规则只影响展示，不进入执行器；没跑过不会显示成功', async () => {
  registerAutomation(rule)
  let task = (await automationList(new Date('2030-03-05T03:00:00Z'))).find((t) => t.id === rule.id)!
  assert.equal(task.status, '还没跑过'); assert.equal(task.last, null)
  assert.deepEqual(task.scope.people, ['芳芳'])
  assert.ok(!(await allJobs()).some((t) => t.id === rule.id))
  assert.equal(registerAutomation({ ...rule, schedule: '每天 10:00' }).execution_changed, false)
  task = (await automationList()).find((t) => t.id === rule.id)!
  assert.equal(task.schedule, '每天 10:00'); assert.match(task.edit_note, /到 Codex 自动化 里改/)
})
test('运行回报去重、按实际时间排序，连续失败与很久没跑置顶', async () => {
  const r = report('r2', '失败', '2030-03-05T02:00:00Z')
  assert.equal(recordAutomation(rule.id, r).duplicate, false)
  assert.equal(recordAutomation(rule.id, r).duplicate, true)
  recordAutomation(rule.id, report('r1', '失败', '2030-03-04T02:00:00Z'))
  registerAutomation({ ...rule, id: 'demo.empty' })
  let list = await automationList(new Date('2030-03-05T03:00:00Z'))
  assert.equal(list[0].id, rule.id); assert.equal(list[0].status, '连续失败 2 次')
  assert.equal(list[0].runs.length, 2); assert.equal(list[0].last?.key, 'r2')
  assert.equal(list[0].next_run_at, '2030-03-06T01:00:00.000Z')
  recordAutomation(rule.id, report('r3', '成功', '2030-03-06T02:00:00Z'))
  list = await automationList(new Date('2030-03-09T03:00:00Z'))
  assert.equal(list[0].status, '很久没跑'); assert.equal(list[0].failures, 0)
  assert.equal(list[0].last?.rows_count, 5)
})
test('非法时间、负条数、未登记任务、无效来源均拒绝，不留下半笔记录', () => {
  assert.throws(() => recordAutomation('missing', report('r', '成功', '2030-03-05T00:00:00Z')), /还没登记/)
  assert.throws(() => registerAutomation({ ...rule, source_id: 'missing' }), /没有对应/)
  const before = all('SELECT * FROM job_runs').length
  assert.throws(() => recordAutomation(rule.id, { ...report('bad', '成功', '2030-03-05T01:00:00+08:00'), finished_at: '2030-03-05T00:00:00+08:00' }), /结束/)
  assert.throws(() => recordAutomation(rule.id, { ...report('bad', '成功', '2030-03-05T00:00:00Z'), rows_count: -1 }))
  assert.equal(all('SELECT * FROM job_runs').length, before)
})
test('CLI 可登记查回；capabilities 可发现读写命令和页面', () => {
  const file = join(dir, 'rule.json'); writeFileSync(file, JSON.stringify({ ...rule, id: 'cli.demo' }))
  const cli = (...args: string[]) => spawnSync(process.execPath, ['server/cli.ts', ...args], { env: process.env, encoding: 'utf8' })
  const registered = cli('automation-register', '--file', file); assert.equal(registered.status, 0, registered.stderr)
  const listed = cli('automations', '--json'); assert.equal(listed.status, 0, listed.stderr)
  assert.ok(JSON.parse(listed.stdout).some((t: { id: string }) => t.id === 'cli.demo'))
  const cap = cli('capabilities', '--json'); assert.equal(cap.status, 0, cap.stderr)
  const c = JSON.parse(cap.stdout)
  assert.ok(c.read.some((x: { command: string }) => x.command === 'automations'))
  assert.ok(c.write.some((x: { command: string }) => x.command === 'automation-record'))
  assert.ok(c.pages.some((x: { key: string }) => x.key === 'automations'))
})
