// 哆啦演示的虚构大客户：数据对得上表里允许的取值、不带电话、档案里有“比联系人多出来的那几块”。
// 运行（仓库根目录）：node --test tests/demo-accounts-dora.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accounts, accountMd, PLAIN } from '../scripts/demo-accounts-dora.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const schema = readFileSync(join(REPO, 'template', 'shared', 'schema.ts'), 'utf8')
const listOf = (name) => JSON.parse(`[${schema.match(new RegExp(`${name} = \\[([^\\]]+)\\]`))[1].replaceAll("'", '"')}]`)

test('虚构大客户的阶段、喜好、日子、事实都用表里允许的取值', () => {
  const stages = listOf('CLIENT_STAGES'), dealStages = listOf('DEAL_STAGES')
  assert.ok(accounts.length >= 3)
  assert.equal(new Set(accounts.map((a) => a.id)).size, accounts.length)
  for (const a of accounts) {
    assert.ok(stages.includes(a.stage), `${a.name} 的阶段`)
    assert.ok(!PLAIN.includes(a.name), '大客户和原来的联系人不是同一批')
    for (const t of a.traits) assert.ok(['口味', '包装', '送礼对象', '禁忌', '顾虑', '习惯'].includes(t[0]), `${a.name} 喜好类别 ${t[0]}`)
    for (const d of a.dates) { assert.ok(['生日', '纪念日', '节日', '公司节点'].includes(d[2])); assert.match(d[0], /^(\d{4}|-)-\d\d-\d\d$/) }
    for (const f of a.facts) assert.ok(['身份与决策', '真实诉求', '决策信号', '执行条件', '沟通摘要'].includes(f[0]))
    for (const d of a.deals) assert.ok(dealStages.includes(d[1]))
    for (const c of a.care) assert.ok(['建议', '已安排', '已送出', '不做'].includes(c[4]))
    for (const p of a.promises) assert.ok(a.logs.some((l) => l[0] === p[3]), `${a.name} 答应的事对得上哪次往来`)
  }
})

test('档案里有决策人、喜好与忌讳、重要日子、商机与回款、关怀；不带电话', () => {
  const rich = accounts.filter((a) => a.dates.some((d) => d[2] === '生日'))
  assert.ok(rich.length >= 2, '至少两位记了生日')
  for (const a of accounts) {
    const md = accountMd(a)
    for (const h of ['## 谁拍板、谁对接', '## 喜好与忌讳', '## 重要日子', '## 商机与回款', '## 关怀']) assert.ok(md.includes(h), `${a.name} 缺 ${h}`)
    assert.match(md, /示例: 是/)
    assert.doesNotMatch(JSON.stringify(a) + md, /1[3-9]\d{9}|\d{3,4}-\d{7,8}/, '不出现电话')
  }
})
