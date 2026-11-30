// 可选 DOM 事件验收：不改变产品依赖。先准备 jsdom，再设置 WB_TEST_DOM 为其模块入口。
// WB_TEST_DOM=/absolute/path/to/jsdom/lib/api.js node --test tests/object-tabs.events.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../template/', import.meta.url))
test('真实 DOM 事件：鼠标选择后方向键同步自动选中并改地址，Home/End/循环与 modifier 正常', () => {
  const code = readFileSync(new URL('./fixtures/object-tabs-events.mjs', import.meta.url), 'utf8')
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { cwd, encoding: 'utf8', timeout: 30000, env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.app.json' } })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
