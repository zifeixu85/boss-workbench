// 哆啦示例库（新结构）的补充内容：只测“往示例库里写文件”这一半，用临时目录。
// 给搭好的工作台补库那一半要整套程序，在 references/哆啦演示数据.md 的“示例库补充”里写了人工验收的做法。
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as D from '../scripts/demo-data-dora.mjs'
import * as B from '../scripts/demo-sample-biz.mjs'
import { accounts } from '../scripts/demo-accounts-dora.mjs'
import { kbFiles, writeKb, projectDir } from '../scripts/demo-sample-dora.mjs'

const base = mkdtempSync(join(tmpdir(), 'wb-sample-test-'))
after(() => rmSync(base, { recursive: true, force: true }))
const sample = (name) => {
  const root = join(base, name)
  mkdirSync(join(root, '工作/客户'), { recursive: true })
  writeFileSync(join(root, 'AGENTS.md'), '# 哆啦的助理入口\n\n这是课堂虚构示例，演示日期 2026-12-09。\n')
  writeFileSync(join(root, 'README.md'), '# 哆啦的助理资料\n\n## 主要入口\n- [工作](工作/README.md)\n')
  writeFileSync(join(root, '工作/客户/README.md'), '# 客户\n\n## 事项入口\n- [远山科技](远山科技/README.md)\n')
  return root
}
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')

test('往示例库补内容：该有的都有，重跑不再写', () => {
  const root = sample('kb')
  const first = writeKb(root)
  assert.equal(first.skipped.length, 0)
  for (const [rel] of kbFiles()) assert.ok(existsSync(join(root, rel)), rel)
  assert.equal(writeKb(root).changed.length, 0, '重跑不应再写')
  const todo = read(root, '工作/近期要事.md')
  assert.equal((todo.match(/^- \[[ /]\] /gm) ?? []).length, D.todos.length)
  assert.match(todo, /^## 未来七天日程$/m)
  assert.match(todo, /^- 2026-12-16 13:30-17:30 远山科技员工内训 · 远山科技三楼会议室$/m)
  assert.equal(kbFiles().filter(([rel]) => rel.includes('/产出/')).length, D.projects.length * 2)
  for (const a of accounts) assert.match(read(root, `工作/客户/${a.name}/README.md`), /^- 状态：(在谈|合作中)$/m)
  assert.match(read(root, 'README.md'), /示例库说明-每个功能看哪里/)
  assert.match(read(root, '工作/客户/README.md'), /恒川大药房/)
  assert.ok(D.projects.every((p) => projectDir(p).startsWith('工作/')))
})

test('只认标了课堂虚构示例的库；已有别的内容的文件不覆盖', () => {
  const real = join(base, 'real'); mkdirSync(real); writeFileSync(join(real, 'AGENTS.md'), '# 我的知识库\n')
  assert.throws(() => writeKb(real), /不是哆啦的示例库/)
  const root = sample('kept')
  mkdirSync(join(root, '工作'), { recursive: true }); writeFileSync(join(root, '工作/近期要事.md'), '# 我自己记的\n- [ ] 买菜\n')
  const r = writeKb(root)
  assert.deepEqual(r.skipped, ['工作/近期要事.md'])
  assert.match(read(root, '工作/近期要事.md'), /买菜/)
})

test('经营样表：五个渠道各 30 天，数字前后对得上，重算结果一样', () => {
  const a = B.build(), b = B.build()
  assert.deepEqual(a, b)
  assert.equal(a.daily.length, 150)
  for (const ch of B.channels) {
    const rows = a.daily.filter((r) => r.channel_id === ch.id)
    assert.equal(rows.length, 30)
    assert.equal(rows[0].date, B.FROM); assert.equal(rows.at(-1).date, B.TO)
    for (const r of rows) {
      const sold = a.products.filter((p) => p.date === r.date && p.channel_id === ch.id).reduce((n, p) => n + p.gmv, 0)
      assert.equal(sold, r.gmv, `${ch.id} ${r.date} 商品合计要等于成交额`)
      const back = a.refunds.filter((p) => p.date === r.date && p.channel_id === ch.id).reduce((n, p) => n + p.amount, 0)
      assert.equal(back, r.refund_amount)
      assert.equal(a.traffic.filter((p) => p.date === r.date && p.channel_id === ch.id).reduce((n, p) => n + p.visitors, 0), r.visitors)
    }
  }
  const files = B.csvFiles(a.daily)
  assert.equal(files.length, 5)
  for (const [, , text] of files) assert.equal(text.split('\r\n').filter((l) => /^(20\d\d|"?20)/.test(l) && /\d,/.test(l)).length >= 30, true)
  // 埋的两件事：小红书店 12/6 起运输破损、抖店云仓小罐告急
  assert.ok(a.refunds.filter((r) => r.channel_id === 'xhs' && r.reason === '运输破损').every((r) => r.date >= '2026-12-06'))
  assert.ok(B.inventory.find(([sku, wh]) => sku === 'sku_sy_xiaoguan' && wh === 'wh_dy')[2] < 100)
})

test('全部虚构：没有手机号、没有本机路径；知识库里不写金额', () => {
  const all = kbFiles()
  for (const [rel, text] of all) {
    assert.doesNotMatch(text, /1[3-9]\d{9}/, `${rel} 像手机号`)
    assert.doesNotMatch(text, /\/Users\/|\/private\/tmp/, `${rel} 有本机路径`)
  }
  for (const a of accounts) for (const [rel, text] of all.filter(([r]) => r.startsWith(`工作/客户/${a.name}/`))) assert.doesNotMatch(text, /\d+(\.\d+)?\s*万(?!相台)/, `${rel} 写了金额`)
  // 和已对齐的口径一致
  const text = all.map(([, t]) => t).join('\n')
  for (const s of ['50 条历史问答', '46 条']) assert.ok(text.includes(s), s)
})
