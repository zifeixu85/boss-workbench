import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseProfile } from '../modules/pa/files/server/modules/pa/profile.ts'
import { parseObject } from '../modules/pa/files/server/modules/pa/object-parse.ts'
import { stageOf } from '../modules/pa/files/server/modules/pa/stages.ts'
import { readMapping, objectStatus, PHASES } from '../template/scripts/kb-mapping.mjs'
const cases = JSON.parse(readFileSync(new URL('./fixtures/status-map-cases.json', import.meta.url), 'utf8'))
const profile = (type, value) => `## 我关注的\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\n|---|---|---|---|---|---|---|\n| ${type} | 对象 | 已确认 | | | 阶段 | ${value} |\n`
for (const c of cases) test(`跨工具状态对照：${c.name}`, (t) => {
  const root = mkdtempSync(join(tmpdir(), 'wb-status-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const text = profile(c.type, c.mapping)
  writeFileSync(join(root, '知识库档案.md'), text)
  const wb = parseProfile(text, '知识库档案.md'), kb = readMapping(root)
  assert.deepEqual(kb.classes[0].statusMap, c.map, c.name)
  assert.deepEqual(wb.problems, kb.problems, `${c.name} / 诊断`)
  assert.equal(wb.problems.length, c.errors)
  for (const [label, phase] of Object.entries(c.map)) {
    const actual = stageOf(wb.classes[0], label)
    assert.equal(actual, PHASES.includes(phase) ? phase : '未归类', `${c.name} / ${label}`)
    assert.equal(actual, objectStatus({ 阶段: label }, kb.classes[0]).status, `${c.name} / ${label} 两边不一致`)
  }
  assert.equal(stageOf(wb.classes[0], ''), objectStatus({}, kb.classes[0]).status)
  if (c.type === '客户' && !Object.hasOwn(c.map, '沉默')) assert.equal(stageOf(wb.classes[0], '沉默'), '进行中')
})
test('登记字段先读再查缺失：阶段有值不报没写状态；无对照时指向档案行；空值才报缺字段', () => {
  const cls = parseProfile(profile('客户', '方案中=在谈')).classes[0]
  const md = '---\n类型: 客户\n阶段: 方案中\n---\n'
  const good = parseObject(md, '对象/甲.md', undefined, false, cls)
  assert.equal(good.status, '方案中'); assert.ok(!good.missing.includes('状态')); assert.ok(!good.missing.includes('阶段'))
  assert.deepEqual(good.warnings, [])
  const bad = parseProfile(profile('客户', ''), '01-AI协作/建库档案.md').classes[0]
  const unknown = parseObject(md, '对象/甲.md', undefined, false, bad)
  assert.match(unknown.warnings.join(''), /状态“方案中”在对照表里没有对应的阶段.*01-AI协作\/建库档案.md 第 4 行/)
  assert.ok(!unknown.missing.includes('状态'))
  assert.ok(parseObject(md.replace('阶段: 方案中', '阶段:'), '对象/甲.md', undefined, false, cls).missing.includes('阶段'))
  const own = parseObject(md.replace('类型: 客户\n', ''), '对象/甲.md', undefined, false, bad)
  assert.match(own.warnings.join(''), /状态“方案中”/)
})
