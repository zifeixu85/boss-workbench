// 小红书复盘“存进知识库”写到哪：全局/待确认.md 优先，旧手册库、旧编号库路径兼容回退。只用临时目录。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const pack = resolve('modules/xhs')
const template = resolve('template')
test('复盘经验存进知识库：优先 全局/待确认.md，旧路径回退，链接按深度回到根目录', () => {
  const root = mkdtempSync(join(tmpdir(), 'wb-xhs-findings-'))
  const app = join(root, '程序')
  const kb = join(root, '知识库')
  mkdirSync(kb)
  cpSync(template, app, { recursive: true, filter: src => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(template.length)) })
  symlinkSync(join(template, 'node_modules'), join(app, 'node_modules'), 'junction')
  const env = { ...process.env, WORKBENCH_ROOT: kb, WORKBENCH_DB: join(root, '数据', 'workbench.db'), DEMO_TODAY: 'off' }
  const run = args => {
    const result = spawnSync(process.execPath, args, { cwd: app, env, encoding: 'utf8' })
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
    return result.stdout
  }
  run(['scripts/module.mjs', 'add', 'xhs', '--from', pack, '--no-build'])
  const put = (base, rel) => { mkdirSync(join(base, rel, '..'), { recursive: true }); writeFileSync(join(base, rel), '# 待确认\n') }
  const kbs = {}
  for (const [name, files, dirs] of [['new', ['全局/待确认.md', '全局/报告/待确认的发现.md'], []], ['manual', ['全局/报告/待确认的发现.md', '90-持续生长/待确认的发现.md'], []], ['numbered', ['90-持续生长/待确认的发现.md'], []], ['empty-numbered', [], ['90-持续生长']], ['empty', [], []]]) {
    const dir = join(root, name); mkdirSync(dir)
    for (const d of dirs) mkdirSync(join(dir, d))
    for (const f of files) put(dir, f)
    kbs[name] = dir
  }
  const out = run(['--input-type=module', '-e', `
    import { findingsFile } from './server/modules/xhs/reviews.ts'
    const kbs = ${JSON.stringify(kbs)}
    console.log(JSON.stringify(Object.fromEntries(Object.entries(kbs).map(([k, v]) => [k, findingsFile(v)]))))
  `])
  assert.deepEqual(JSON.parse(out.trim().split('\n').pop()), { new: '全局/待确认.md', manual: '全局/报告/待确认的发现.md', numbered: '90-持续生长/待确认的发现.md', 'empty-numbered': '90-持续生长/待确认的发现.md', empty: '全局/待确认.md' })
})
