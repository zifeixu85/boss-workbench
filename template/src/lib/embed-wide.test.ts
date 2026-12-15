// 面板地址拿到普通浏览器的宽窗口里打开：换成完整工作台（src/lib/embed-wide.ts）。
// 运行：npm test（或 node --test src/lib/embed-wide.test.ts）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PANEL_MAX_WIDTH, showAsPanel } from './embed-wide.ts'

test('没要面板的，怎么都不是面板', () => {
  assert.equal(showAsPanel(false, { width: 420, framed: false }), false)
  assert.equal(showAsPanel(false, { width: 1600, framed: true }), false)
})

test('要了面板、窗口窄（Codex 右边的面板）：照旧是面板', () => {
  assert.equal(showAsPanel(true, { width: 420, framed: false }), true)
  assert.equal(showAsPanel(true, { width: PANEL_MAX_WIDTH - 1, framed: false }), true)
})

test('要了面板、没被别的页面嵌着、窗口够宽：面板地址被拿到浏览器里打开了，换成完整工作台', () => {
  assert.equal(showAsPanel(true, { width: PANEL_MAX_WIDTH, framed: false }), false)
  assert.equal(showAsPanel(true, { width: 1600, framed: false }), false)
})

test('被别的页面嵌着的，再宽也是面板：嵌它的页面自己有导航', () => {
  assert.equal(showAsPanel(true, { width: 1600, framed: true }), true)
})
