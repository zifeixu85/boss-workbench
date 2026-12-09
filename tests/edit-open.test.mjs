// 改动开关默认放开（2026-12-09 A梦 定：工作台是用户自己的，不用再护着这一层）。
// 守三件事：新搭的默认放开；以前写过“只改内容”的旧工作台升级上来自动放开一次，之后老板自己要锁照样锁得住；
// 程序文件夹里有写给 AI 的改动指南（AGENTS.md，CLAUDE.md 指过去），文档不再教搭建时写 --edit content。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'

const repo = fileURLToPath(new URL('../', import.meta.url))
const template = join(repo, 'template')
const read = (...p) => readFileSync(join(repo, ...p), 'utf8')
const hasDeps = existsSync(join(template, 'node_modules/hono'))

function instance(t) {
  const tmp = mkdtempSync(join(tmpdir(), 'wb-edit-open-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  mkdirSync(join(tmp, '知识库'))
  const db = join(tmp, '数据/workbench.db')
  const env = { ...process.env, WORKBENCH_ROOT: join(tmp, '知识库'), WORKBENCH_DB: db, WORKBENCH_NO_START: '1', DEMO_TODAY: 'off' }
  const cli = (...args) => {
    const r = spawnSync(process.execPath, ['server/cli.ts', ...args], { cwd: template, env, encoding: 'utf8', timeout: 60000 })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    return r.stdout
  }
  const mode = () => JSON.parse(cli('capabilities', '--json')).edit_mode
  return { db, cli, mode }
}

test('新搭的工作台：没写过改动开关就是放开，capabilities 最后一行写着放开改', { skip: !hasDeps }, (t) => {
  const { cli, mode } = instance(t)
  assert.equal(mode(), 'open')
  assert.match(cli('capabilities').trim().split('\n').pop(), /放开改/)
  assert.doesNotMatch(cli('modules', '--on', 'clients'), /只改内容/)
})

test('旧工作台写过“只改内容”：升级上来（新迁移第一次跑）自动放开；之后老板自己锁上不会再被放开', { skip: !hasDeps }, (t) => {
  const { db, cli, mode } = instance(t)
  cli('settings-set', '--edit', 'content')
  // 模拟旧库：放开的那一步迁移还没跑过
  const d = new DatabaseSync(db)
  const gone = d.prepare("DELETE FROM _migrations WHERE name LIKE '%改动开关放开%'").run()
  d.close()
  assert.equal(gone.changes, 1, '模板里要有放开改动开关的迁移')
  assert.equal(mode(), 'open', '旧工作台升级后是放开的')
  cli('settings-set', '--edit', 'content')
  assert.equal(mode(), 'content', '老板自己要锁，照样锁得住')
  assert.equal(mode(), 'content', '迁移只跑一次，不会反复放开')
})

test('程序文件夹里有写给 AI 的改动指南：AGENTS.md 讲清几件事，CLAUDE.md 指过去，指到的文件都在', () => {
  const guide = read('template', 'AGENTS.md')
  for (const must of ['src/app/nav.ts', 'section', 'sub', 'children', 'badge', 'router.tsx', 'gate(', 'module.json', 'scripts/module.mjs', '我关注的', 'server/services/kb.ts', '抽屉', '空状态', 'npm run build', 'npm run doctor', '不要']) {
    assert.ok(guide.includes(must), `改动指南里要讲到 ${must}`)
  }
  assert.ok(guide.split('\n').length <= 160, '改动指南要短：指向已有文档，不重复抄')
  assert.match(read('template', 'CLAUDE.md'), /@AGENTS\.md/)
  // 指南里写到的程序内文件要真的在（反引号里、以这几个文件夹开头的路径）
  const paths = [...guide.matchAll(/`((?:src|server|shared|scripts|规范)\/[^`\s*<>{}…]+)`/g)].map((m) => m[1])
  assert.ok(paths.length >= 10)
  for (const p of paths) assert.ok(existsSync(join(template, p)), `指南里写的 ${p} 在模板里找不到`)
})

test('文档前后一致：搭建不再写 --edit content，SKILL.md 和 references 都说默认放开', () => {
  const build = read('references', '搭建步骤.md')
  assert.doesNotMatch(build, /^\s*node server\/cli\.ts settings-set --edit content\s*$/m, '搭建步骤里不再有这一步')
  assert.match(build, /最后一行是“放开改”/)
  const skill = read('SKILL.md')
  assert.doesNotMatch(skill, /只改内容，默认带上/)
  assert.match(skill, /默认放开/)
  for (const f of [['references', '接进Codex.md'], ['references', '加减模块.md'], ['template', 'scripts', 'codex-plugin-skill.md']]) {
    const s = read(...f)
    assert.doesNotMatch(s, /搭建时默认这样|默认带上/, `${f.join('/')} 还在说默认只改内容`)
    assert.match(s, /AGENTS\.md/, `${f.join('/')} 要指到程序文件夹的 AGENTS.md`)
  }
})
