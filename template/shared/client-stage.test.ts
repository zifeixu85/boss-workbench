// 客户阶段的别的叫法（2026-12-09）：知识库里写“在谈”“已签约”，建客户时换成工作台的阶段，不报错
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clientInput, CLIENT_STAGES, CLIENT_STAGE_ALIAS } from './schema.ts'

test('客户阶段认“在谈”“已签约”这些别的叫法；工作台自己的阶段原样；不认识的照旧报错', () => {
  assert.equal(clientInput.parse({ name: '甲', stage: '在谈' }).stage, '需求确认')
  assert.equal(clientInput.parse({ name: '甲', stage: '已签约' }).stage, '合作中')
  assert.equal(clientInput.parse({ name: '甲', stage: '方案中' }).stage, '方案中')
  assert.equal(clientInput.parse({ name: '甲' }).stage, '新线索')
  assert.throws(() => clientInput.parse({ name: '甲', stage: '随便写' }))
  for (const to of Object.values(CLIENT_STAGE_ALIAS)) assert.ok((CLIENT_STAGES as readonly string[]).includes(to), to)
})
