// “我关注的 › 项目”的态势：从知识库文件的 状态、截止、下一步、更新 算，纯函数
// 运行：node --test modules/pa/tests/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STALE_DAYS, projectState } from '../files/server/modules/pa/project-state.ts'
import { STALE_DAYS as CORE_STALE, healthOf } from '../../../template/shared/project-health.ts'

const T = '2026-12-09'
const P = (o: Partial<Parameters<typeof projectState>[0]> = {}) => ({ stage: '进行中', status: '进行中', updated: '2026-12-08', fields: {}, next: [], ...o })

test('正常推进：没过期、没在等、最近有更新', () => {
  const s = projectState(P({ fields: { 截止: '2026-12-31' } }), T)
  assert.deepEqual([s.health, s.risks, s.waiting_on, s.idle_days], ['healthy', [], null, 1])
})
test('截止过了、勾选的下一步过了日子、手动写了风险：有风险', () => {
  assert.equal(projectState(P({ fields: { 截止: '2026-12-07' } }), T).risks[0].text, '截止已过 2 天')
  assert.equal(projectState(P({ next: [{ text: '寄样品 · 2026-12-05 · 阿杰', done: false, checkbox: true }] }), T).risks[0].text, '下一步“寄样品”（12/5）已过 4 天还没完成')
  assert.equal(projectState(P({ fields: { 风险: '供应商可能涨价' } }), T).health, 'risk')
})
test('下一步做完了的、没勾选框的、正文里提到日期的，不算过期', () => {
  assert.equal(projectState(P({ next: [{ text: '寄样品 · 2026-12-05', done: true, checkbox: true }, { text: '整理 2026-12-02 会上的要求', done: false, checkbox: true }, { text: '回电 · 2026-12-01', done: false }] }), T).health, 'healthy')
})
test('状态写着“等待”或写了“在等”：在等人；3 天内截止还在等的升成风险', () => {
  assert.equal(projectState(P({ status: '等待', fields: { 截止: '2026-12-31' } }), T).health, 'waiting')
  assert.equal(projectState(P({ fields: { 在等: '孙蕾选款' } }), T).waiting_on, '孙蕾选款')
  const s = projectState(P({ status: '等待', fields: { 截止: '2026-12-11', 在等: '等孙蕾选款' } }), T)
  assert.deepEqual([s.health, s.risks[0].text], ['risk', '2 天后截止，还在等孙蕾选款'])
  assert.equal(projectState(P({ status: '等待', fields: { 截止: '2026-12-11' } }), T).risks[0].text, '2 天后截止，状态还是“等待”')
})
test('超过 7 天没更新：久未更新；正好 7 天不算；没写更新日期的不猜', () => {
  assert.equal(projectState(P({ updated: '2026-12-01' }), T).health, 'stale')
  assert.equal(projectState(P({ updated: '2026-12-02' }), T).health, 'healthy')
  assert.equal(projectState(P({ updated: '' }), T).idle_days, null)
})
test('已结束的不算态势；还没开始的不算久未更新，截止过了照样是风险', () => {
  assert.equal(projectState(P({ stage: '已结束', fields: { 截止: '2026-01-01' } }), T).health, null)
  assert.equal(projectState(P({ stage: '未开始', updated: '2026-10-01' }), T).health, 'healthy')
  assert.equal(projectState(P({ stage: '未开始', fields: { 截止: '2026-12-01' } }), T).health, 'risk')
})
test('日期写法：2026/12/7、2026.12.7 也认，认不出的当没写', () => {
  assert.equal(projectState(P({ fields: { 截止: '2026/12/7' } }), T).health, 'risk')
  assert.equal(projectState(P({ fields: { 截止: '月底' } }), T).health, 'healthy')
})
test('归类和基础版项目页一致：同样的风险、在等、天数，归到同一类', () => {
  assert.equal(STALE_DAYS, CORE_STALE)
  for (const o of [P(), P({ status: '等待' }), P({ updated: '2026-11-01' }), P({ updated: '2026-11-01', status: '等待' }), P({ fields: { 截止: '2026-12-01' } })]) {
    const s = projectState(o, T)
    assert.equal(healthOf({ stage: '进行中', risks: s.risks, waiting_on: s.waiting_on, idle_days: s.idle_days }), s.health)
  }
})
