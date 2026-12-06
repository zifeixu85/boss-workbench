// 今日页“数据异常提醒”什么时候占位（today-alerts.ts）。
// Windows 10 内测反馈：关了经营（biz）模块、装小红书时带开了数据（data）模块，今日页仍有一大块空的“数据异常提醒”。
import test from 'node:test'
import assert from 'node:assert/strict'
import { showAlertsPanel } from './today-alerts.ts'

test('经营模块开着：没提醒也显示（空状态说明退款、推广、库存都查过了）', () => {
  assert.equal(showAlertsPanel({ biz: true, data: false }, 0), true)
  assert.equal(showAlertsPanel({ biz: true, data: true }, 0), true)
  assert.equal(showAlertsPanel({ biz: true, data: true }, 2), true)
})

test('只开着数据模块（像哆啦：只用小红书、没开经营）：没提醒就不占位', () => {
  assert.equal(showAlertsPanel({ biz: false, data: true }, 0), false)
})

test('只开着数据模块、真有数据源没跟上：照样显示', () => {
  assert.equal(showAlertsPanel({ biz: false, data: true }, 1), true)
})

test('经营、数据都没开：不显示', () => {
  assert.equal(showAlertsPanel({ biz: false, data: false }, 0), false)
  assert.equal(showAlertsPanel({ biz: false, data: false }, 3), false)
})
