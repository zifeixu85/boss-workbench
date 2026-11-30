import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_TABS, selectedDetailTab } from './object-layout.ts'
test('页签地址支持默认、旧客户链接、失效链接与新页签', () => {
  for (const [raw, expected] of [[null,'overview'], ['timeline','timeline'], ['log','timeline'], ['orders','agenda'], ['no-such','overview']]) assert.equal(selectedDetailTab(raw, DEFAULT_TABS), expected)
  assert.equal(selectedDetailTab('content', [...DEFAULT_TABS, {id:'content',label:'内容',sections:[]}]), 'content')
})
