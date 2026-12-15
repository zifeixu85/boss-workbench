// 项目态势怎么分（shared/project-health.ts）：风险 / 等人 / 久未更新 / 正常，一个项目只进一类。数据全是虚构的。
// 运行：npm test（或 node --test shared/project-health.test.ts）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEALTH_KEYS, HEALTH_META, HEALTH_PARAM, healthOf, healthSummary, parseHealth } from './project-health.ts'

const idle = { level: '中' as const, text: '12 天没有更新', kind: 'idle' as const }
const late = { level: '高' as const, text: '截止已过 2 天' }
const p = (over: Partial<Parameters<typeof healthOf>[0]> = {}) => ({ stage: '进行中', risks: [], waiting_on: null, idle_days: 1, ...over })

test('规则命中的风险排最前：有风险就是“风险”，哪怕同时在等人、也很久没更新', () => {
  assert.equal(healthOf(p({ risks: [late] })), 'risk')
  assert.equal(healthOf(p({ risks: [late, idle], waiting_on: '王姐确认', idle_days: 12 })), 'risk')
})

test('没有风险、在等人的是“等人”；只是久没更新的是“久未更新”；都没有是“正常”', () => {
  assert.equal(healthOf(p({ waiting_on: '王姐确认' })), 'waiting')
  assert.equal(healthOf(p({ waiting_on: '王姐确认', risks: [idle], idle_days: 12 })), 'waiting', '等人的排在久未更新前面：卡在别人那里，不是自己忘了')
  assert.equal(healthOf(p({ risks: [idle], idle_days: 12 })), 'stale')
  assert.equal(healthOf(p()), 'healthy')
  assert.equal(healthOf(p({ waiting_on: '   ' })), 'healthy', '只写了空格不算在等人')
})

test('已完成和暂停的项目不算态势', () => {
  assert.equal(healthOf(p({ stage: '已完成', risks: [late] })), null)
  assert.equal(healthOf(p({ stage: '暂停' })), null)
})

test('汇总：每类几个，加起来等于在办的项目数；另算近 7 天动过的有几个', () => {
  const s = healthSummary([p({ risks: [late] }), p({ waiting_on: '客户回复', idle_days: 3 }), p({ risks: [idle], idle_days: 12 }), p({ idle_days: 0 }), p({ idle_days: 7 }), p({ stage: '已完成' }), p({ idle_days: null })])
  assert.deepEqual(s.counts, { risk: 1, waiting: 1, stale: 1, healthy: 3 })
  assert.equal(s.total, 6)
  assert.equal(HEALTH_KEYS.reduce((n, k) => n + s.counts[k], 0), s.total)
  assert.equal(s.active7d, 4, '0、1、3、7 天内动过的算；12 天和没有更新时间的不算')
})

test('地址栏参数只认四种态势，别的当没筛', () => {
  assert.equal(HEALTH_PARAM, 'health')
  assert.equal(parseHealth('risk'), 'risk')
  assert.equal(parseHealth('stale'), 'stale')
  assert.equal(parseHealth('all'), null)
  assert.equal(parseHealth(null), null)
  for (const k of HEALTH_KEYS) assert.ok(HEALTH_META[k].label && HEALTH_META[k].desc)
})
