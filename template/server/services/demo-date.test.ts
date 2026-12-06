// 演示日期从知识库来（内测反馈：today 不会自动用示例库里写的演示日期，要手动传 DEMO_TODAY=2026-12-09）。
// 顺序：环境变量 DEMO_TODAY（含 off）> 知识库里写的演示日期（demo_date）> 示例数据存在数据库里的 demo_today > 真实日期。
// 老板自己的库没写演示日期：和原来完全一样。运行：npm test
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { kbDemoDate } from './demo-date.ts'

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'cli.ts')
const roots: string[] = []
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }) })
const kb = (files: Record<string, string>) => {
  const root = mkdtempSync(join(os.tmpdir(), 'wb-demo-date-'))
  roots.push(root)
  for (const [name, body] of Object.entries(files)) writeFileSync(join(root, name), body, 'utf8')
  return root
}
const DORA = { 'AGENTS.md': '# 哆啦的知识库\n\n> 演示日期：2026-12-09。这份示例里的“今天”按这一天算。\n' }
const localDay = () => { const d = new Date(); const p = (x: number) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }

/** 起一个命令行进程：DEMO_TODAY 不传就是没写环境变量 */
function cli(root: string, args: string[], demoToday?: string) {
  const env: NodeJS.ProcessEnv = { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: join(root, 'workbench.db') }
  delete env.DEMO_TODAY
  if (demoToday !== undefined) env.DEMO_TODAY = demoToday
  return spawnSync(process.execPath, [CLI, ...args], { env, encoding: 'utf8' })
}

test('认得出知识库里写的演示日期：AGENTS.md、README.md、知识库档案.md 开头（和搭建时的扫描一个写法）', () => {
  assert.deepEqual(kbDemoDate(kb(DORA)), { date: '2026-12-09', from: 'AGENTS.md' })
  assert.deepEqual(kbDemoDate(kb({ 'README.md': '演示日期: 2026-12-9\n' })), { date: '2026-12-09', from: 'README.md' })
  assert.deepEqual(kbDemoDate(kb({ '知识库档案.md': '---\n示例: 是\n演示日期: 2026-12-09\n---\n# 哆啦的知识库档案\n' })), { date: '2026-12-09', from: '知识库档案.md' })
  assert.deepEqual(kbDemoDate(kb({ 'AGENTS.md': '---\ndemo_date: 2026-12-09\n---\n# 哆啦\n' })), { date: '2026-12-09', from: 'AGENTS.md' })
  // 正文里只是提到某个日期、没写演示日期：不算；写了不存在的日子也不算
  assert.equal(kbDemoDate(kb({ 'AGENTS.md': '2026-12-09 哆啦和大雄开会\n' })), null)
  assert.equal(kbDemoDate(kb({ 'AGENTS.md': '演示日期：2026-02-30\n' })), null)
  assert.equal(kbDemoDate(kb({})), null)
})

test('today：没写环境变量时用知识库里的演示日期，开头标一句；JSON 里带 demo_date、today_source、today_note 给页面用', () => {
  const root = kb(DORA)
  const r = cli(root, ['today'])
  assert.equal(r.status, 0, r.stderr)
  const lines = r.stdout.split('\n')
  assert.equal(lines[0], '（演示日期 2026-12-09，按知识库里的 demo_date）')
  assert.equal(lines[1], '# 2026-12-09 今日')
  const j = cli(root, ['today', '--json'])
  assert.equal(j.status, 0, j.stderr)
  const v = JSON.parse(j.stdout) as Record<string, unknown>
  assert.equal(v.date, '2026-12-09')
  assert.equal(v.demo_date, '2026-12-09')
  assert.equal(v.today_source, 'kb')
  assert.equal(v.today_note, '演示日期 2026-12-09，按知识库里的 demo_date')
  // 别的命令的“今天”也跟着（events 默认从今天起 7 天）
  assert.equal(cli(root, ['event-add', '哆啦给大雄讲作业', '--start', '2026-12-09T19:00']).status, 0)
  assert.match(cli(root, ['events']).stdout, /2026-12-09 19:00 哆啦给大雄讲作业/)
})

test('环境变量优先：DEMO_TODAY=日期 用它（标明按环境变量），DEMO_TODAY=off 用真实日期、不标', () => {
  const root = kb(DORA)
  const env = cli(root, ['today'], '2026-12-01')
  assert.equal(env.status, 0, env.stderr)
  assert.deepEqual(env.stdout.split('\n').slice(0, 2), ['（演示日期 2026-12-01，按环境变量 DEMO_TODAY）', '# 2026-12-01 今日'])
  const off = cli(root, ['today', '--json'], 'off')
  const v = JSON.parse(off.stdout) as Record<string, unknown>
  assert.equal(v.date, localDay())
  assert.equal(v.demo_date, null)
  assert.equal(v.today_source, null)
  assert.doesNotMatch(cli(root, ['today'], 'off').stdout, /演示日期/)
})

test('老板自己的库（没写演示日期）：和原来一样按真实日期，不标演示日期', () => {
  const root = kb({ 'AGENTS.md': '# 哆啦工作室\n\n2026-12-09 和静香开会\n' })
  const r = cli(root, ['today'])
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout.split('\n')[0], `# ${localDay()} 今日`)
  const v = JSON.parse(cli(root, ['today', '--json']).stdout) as Record<string, unknown>
  assert.deepEqual([v.demo_date, v.today_source, v.today_note], [null, null, null])
})
