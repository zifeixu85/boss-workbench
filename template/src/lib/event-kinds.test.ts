// 日程类型怎么列（event-kinds.ts）：图例和新建不再出现旧茶社示例的“品鉴”“送货”，老数据照样能显示。
import test from 'node:test'
import assert from 'node:assert/strict'
import { COMMON_EVENT_KINDS, eventKindChoices, legendKinds } from './event-kinds.ts'

const ORDER = ['会面', '品鉴', '送货', '内部', '个人', '日历']

test('新建日程只列通用的几种，没有“品鉴”“送货”', () => {
  assert.deepEqual(eventKindChoices(), ['会面', '内部', '个人'])
  assert.deepEqual(eventKindChoices(null), ['会面', '内部', '个人'])
  assert.deepEqual(eventKindChoices('内部'), ['会面', '内部', '个人'])
  for (const k of eventKindChoices()) assert.ok(!['品鉴', '送货'].includes(k))
})

test('老数据本来就是“品鉴”：改的时候留着这一项，不悄悄换掉', () => {
  assert.deepEqual(eventKindChoices('品鉴'), ['会面', '内部', '个人', '品鉴'])
})

test('哆啦这一周只有会面、内部、个人：图例不出现“品鉴”“送货”', () => {
  // 12/9 的三条：定远山二期测试范围（内部）、整理芳芳对话术的要求（个人）、和老K对黑客松分工（会面）
  assert.deepEqual(legendKinds(ORDER, ['内部', '个人', '会面']), ['会面', '内部', '个人', '日历'])
  assert.deepEqual(legendKinds(ORDER, []), ['会面', '内部', '个人', '日历'])
})

test('这段时间真有老类型的日程：图例把它也列上，顺序跟颜色表一致', () => {
  assert.deepEqual(legendKinds(ORDER, ['送货', '会面']), ['会面', '送货', '内部', '个人', '日历'])
})

test('通用的几种都在颜色表里有颜色', () => {
  for (const k of COMMON_EVENT_KINDS) assert.ok(ORDER.includes(k))
})
