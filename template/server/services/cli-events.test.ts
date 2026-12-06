// 命令行（server/cli.ts）的日程和项目写入：event-add 同名同时间不重复建、event-del 删除日程、project-set 的下一步两种写法。
// Windows 10 内测反馈（0.9.1/0.9.2）。起一个新进程跑命令行，临时数据库里测。运行：npm test
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { spawnSync } from 'node:child_process'

const dir = mkdtempSync(join(os.tmpdir(), 'wb-cli-events-'))
process.env.WORKBENCH_ROOT = dir
process.env.WORKBENCH_DB = join(dir, 'workbench.db')
process.env.DEMO_TODAY = 'off'
const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'cli.ts')
const db = await import('../db.ts')
const schedule = await import('./schedule.ts')
const projects = await import('./projects.ts')
const { revertChange } = await import('./revert.ts')
const { SYNCED_EVENT_SOURCE } = await import('../../shared/schema.ts')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })

const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { env: process.env, encoding: 'utf8' })
const count = (sql: string, p = {}) => Number(db.get<{ n: number }>(sql, p)?.n ?? 0)

test('event-add：命令行同名同时间不重复建（和网页、清单走同一处 schedule.createEvent），回执说已经有了', () => {
  const a = cli('event-add', '哆啦和大雄试吃铜锣烧', '--start', '2030-12-09T15:00', '--json')
  assert.equal(a.status, 0, a.stderr)
  const first = JSON.parse(a.stdout) as { id: string; existed?: boolean }
  assert.ok(!first.existed)
  const b = cli('event-add', '哆啦和大雄试吃铜锣烧', '--start', '2030-12-09T15:00')
  assert.equal(b.status, 0, b.stderr)
  assert.match(b.stdout, /这条日程已经有了，没有重复建/)
  assert.match(b.stdout, new RegExp(first.id))
  assert.equal(count("SELECT COUNT(*) AS n FROM events WHERE title = '哆啦和大雄试吃铜锣烧'"), 1)
  // 网页那边（schedule.createEvent）再建一次，也认出是同一条
  const c = schedule.createEvent({ title: '哆啦和大雄试吃铜锣烧', start: '2030-12-09T15:00' }, '网页') as { id: string; existed?: boolean }
  assert.equal(c.id, first.id)
  assert.equal(c.existed, true)
})

test('event-del：删一条日程，和网页删除一样记进“最近改动”、能撤回；日程列表带上 id 方便删', () => {
  const e = schedule.createEvent({ title: '哆啦去静香家修任意门', start: '2030-12-10T10:00' }, '网页') as { id: string }
  const listed = cli('events', '--from', '2030-12-10', '--to', '2030-12-11')
  assert.equal(listed.status, 0, listed.stderr)
  assert.match(listed.stdout, new RegExp(`\\[${e.id}\\] 2030-12-10 10:00 哆啦去静香家修任意门`))

  const r = cli('event-del', e.id)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /已删除日程 2030-12-10 10:00 哆啦去静香家修任意门/)
  assert.match(r.stdout, /最近改动/)
  assert.equal(count('SELECT COUNT(*) AS n FROM events WHERE id = :id', { id: e.id }), 0)
  const change = db.get<{ id: number; actor: string; action: string; summary: string }>("SELECT * FROM changes WHERE entity = 'event' AND entity_id = :id ORDER BY id DESC LIMIT 1", { id: e.id })!
  assert.deepEqual([change.actor, change.action, change.summary], ['Codex', '删除', '删除日程「哆啦去静香家修任意门」'])
  // 撤回（对话栏结果卡、最近改动里的“撤回”）：日程回来
  revertChange(change.id, '网页')
  assert.equal(count('SELECT COUNT(*) AS n FROM events WHERE id = :id', { id: e.id }), 1)
})

test('event-del：没写 id、找不到、从老板日历同步来的，都说人话不删', () => {
  const none = cli('event-del')
  assert.equal(none.status, 1)
  assert.match(none.stderr, /没办成：要写日程 ID/)
  const missing = cli('event-del', 'e_没有这条')
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /没办成：找不到这个日程/)
  db.run(`INSERT INTO events (id, title, start, all_day, kind, source, created_at, updated_at)
    VALUES ('e_synced_dora', '哆啦的牙医预约', '2030-12-11T09:00', 0, '个人', :src, '2030-12-01T00:00:00', '2030-12-01T00:00:00')`, { src: SYNCED_EVENT_SOURCE })
  const synced = cli('event-del', 'e_synced_dora')
  assert.equal(synced.status, 1)
  assert.equal(count("SELECT COUNT(*) AS n FROM events WHERE id = 'e_synced_dora'"), 1)
})

test('event-del 登记在 capabilities 的写入命令里（归待办与日程，只改内容时照常能用）', () => {
  const cap = cli('capabilities', '--json')
  assert.equal(cap.status, 0, cap.stderr)
  const w = (JSON.parse(cap.stdout) as { write: { command: string; module?: string }[] }).write.find((x) => x.command === 'event-del')
  assert.ok(w, 'capabilities 里有 event-del')
  const help = cli('--help')
  assert.match(help.stdout, /event-del <日程ID>/)
  // 只改内容（edit content）锁的是工作台本身，日程是内容，照常能删
  assert.equal(cli('settings-set', '--edit', 'content').status, 0)
  const e = schedule.createEvent({ title: '哆啦只改内容时的日程', start: '2030-12-12T09:00' }, '网页') as { id: string }
  const r = cli('event-del', e.id)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(cli('settings-set', '--edit', 'open').status, 0)
})

test('project-set：下一步写 --step 或 --next-step 都认（和清单里的 step / next_step 对上）', () => {
  projects.createProject({ name: '哆啦时光机保养', stage: '进行中' }, '网页')
  const a = cli('project-set', '哆啦时光机保养', '--next-step', '周三前换好时光机的电池')
  assert.equal(a.status, 0, a.stderr)
  assert.equal(projects.getProject('哆啦时光机保养').project.next_step, '周三前换好时光机的电池')
  const b = cli('project-set', '哆啦时光机保养', '--step', '等大雄把钥匙送回来')
  assert.equal(b.status, 0, b.stderr)
  assert.equal(projects.getProject('哆啦时光机保养').project.next_step, '等大雄把钥匙送回来')
  const both = cli('project-set', '哆啦时光机保养', '--step', '甲', '--next-step', '乙')
  assert.equal(both.status, 1)
  assert.match(both.stderr, /--step 和 --next-step 是同一个意思/)
})
