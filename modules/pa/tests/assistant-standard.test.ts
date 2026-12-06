// 助理档案按“老板助理团”0.15.5（提交 5637d1d）的《角色文件写法.md》和 scripts/check-assistant.mjs 判断（P1-5，2026-12-06）：
// - 必需（缺了、占位、写法不对标“待补齐”）：IDENTITY 开头的名称、名字、信条、头像、职责、管什么、不管什么、怎么叫、能做什么、总协调（只写“是”或“否”）。
// - 必需（缺了算“要改”）：IDENTITY 三个固定标题；SOUL 九个固定标题；分身、合伙人的“什么时候我会反对你”不能空着。都不查顺序，标题的标点、空格不同也认。
// - 只提醒：IDENTITY 开头的类型、更新、确认、隐私；MEMORY 没带日期、太长。“我眼里的老板”“专业或思路来源”“边界”可有可无，不报。
// 夹具：fixtures/boss-team样例/ 是老板助理团仓库 assistants/哆啦/助理/ 下两位样例助理的原样复制；fixtures/哆啦助理/ 是另写的两位（虚构）。
// 运行：node --test modules/pa/tests/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assistantProps } from '../files/server/modules/pa/assistant-parse.ts'
import { checkRoleFile } from '../files/server/modules/pa/role-parse.ts'
import { front } from '../files/server/modules/pa/text.ts'
import { assistantBadge } from '../files/src/features/pa/assistant-badge.ts'

const fixture = (p: string) => readFileSync(new URL(`./fixtures/哆啦助理/${p}`, import.meta.url), 'utf8')
const check = (kind: string, name: Parameters<typeof checkRoleFile>[1], md: string) => { const { meta, body } = front(md); return checkRoleFile(kind, name, body, meta) }

const sample = (p: string) => readFileSync(new URL(`./fixtures/boss-team样例/${p}`, import.meta.url), 'utf8')

for (const [folder, kind] of [['总助-知秋', '总助'], ['内容-橙子', '内容']] as const) {
  test(`老板助理团的样例助理 ${folder}：完整，不是“待补齐”，没有要改，也没有提醒`, () => {
    const a = assistantProps(folder, sample(`${folder}/IDENTITY.md`))
    assert.deepEqual([a.legacy, a.missing, a.hints], [false, [], []])
    const checks = (['IDENTITY', 'SOUL', 'MEMORY'] as const).map((n) => check(kind, n, sample(`${folder}/${n}.md`)))
    assert.deepEqual(checks.map((c) => c.problems), [[], [], []])
    const hints = checks.reduce((k, c) => k + c.hints.length, 0)
    assert.deepEqual(checks.map((c) => c.hints), [[], [], []])
    assert.equal(assistantBadge({ legacy: a.legacy, file_problems: 0, file_hints: hints, hints: a.hints }), null)
  })
}

test('开头十项写全的助理：不是“待补齐”；只缺更新、确认、隐私的只提醒；标题顺序不同、标点不同都不算要改', () => {
  const a = assistantProps('总助-铃铛', fixture('总助-铃铛/IDENTITY.md'))
  assert.deepEqual([a.legacy, a.missing, a.hints], [false, [], ['更新', '确认', '隐私']])
  assert.deepEqual([a.name, a.avatar, a.duty, a.call, a.chief, a.motto], ['铃铛', '🔔', '总助', '叫铃铛', true, '哆啦交代一次，每件事都有人接住'])
  assert.deepEqual(a.can, ['读知识库', '写知识库', '派活给别的对话'])
  const id = check('总助', 'IDENTITY', fixture('总助-铃铛/IDENTITY.md'))
  assert.deepEqual([id.problems, id.hints], [[], []], '“我怎么称呼你”放在最后也不算错')
  const soul = check('总助', 'SOUL', fixture('总助-铃铛/SOUL.md'))
  assert.deepEqual([soul.problems, soul.hints], [[], []], '“我会说的、和我绝不说的”标点不同也认；没有“我眼里的老板”不报')
  const mem = check('总助', 'MEMORY', fixture('总助-铃铛/MEMORY.md'))
  assert.deepEqual(mem.problems, [])
  assert.equal(mem.hints.length, 1); assert.match(mem.hints[0], /1 条没带日期/)
})

test('真缺必需项：开头没写头像、信条，总协调写了“不是”，标“待补齐”；IDENTITY、SOUL 少固定标题算要改', () => {
  const a = assistantProps('内容-豆沙', fixture('内容-豆沙/IDENTITY.md'))
  assert.equal(a.legacy, true)
  assert.deepEqual(a.missing, ['信条', '头像', '总协调（只写“是”或“否”）'])
  assert.deepEqual(a.hints, [])
  assert.deepEqual(check('内容', 'IDENTITY', fixture('内容-豆沙/IDENTITY.md')).problems, ['缺小节：我怎么称呼你'])
  assert.deepEqual(check('内容', 'SOUL', fixture('内容-豆沙/SOUL.md')).problems, ['缺小节：我怎么说话、我会说的，和我绝不说的、什么时候我会反对你、每次开始先读什么、我能自己做的、要先问你的、我不做的、定期要做的'])
})

test('名称、名字都要写；信条只认开头那一项（正文第一行的照样显示）；占位〈…〉不算写了', () => {
  const a = assistantProps('总助-铃铛', '---\n名称: 铃铛\n头像: 〈头像〉\n---\n\n## 我是谁\n我的信条：每件事都有人接住。\n')
  assert.equal(a.motto, '每件事都有人接住。')
  assert.ok(['名字', '信条', '头像'].every((k) => a.missing.includes(k)), a.missing.join('、'))
  assert.ok(!a.missing.includes('名称'))
  assert.ok(assistantProps('a', '---\n名字: 甲\n---\n').missing.includes('名称'))
  assert.ok(assistantProps('a', '---\n名字: 待定\n名称: 待定\n---\n').missing.includes('名字'), '名字写“待定”不算')
  const id = check('总助', 'IDENTITY', '---\n类型: 角色\n---\n\n## 我是谁\nx\n\n## 我怎么称呼你\nx\n\n## 我管什么、不管什么\n管：派活。不管：报价。\n')
  assert.deepEqual(id.problems, [])
  assert.equal(assistantProps('总助-铃铛', '## 我管什么, 不管什么\n- 我管：派活。\n').owns, '派活。', '开头缺了照样从正文读出来显示')
})

test('“类型”没写只提醒；分身的“什么时候我会反对你”不能空着；合伙人没有“专业或思路来源”“边界”不报', () => {
  assert.deepEqual(check('总助', 'IDENTITY', '## 我是谁\n## 我怎么称呼你\n## 我管什么，不管什么\n').hints, ['开头的“类型”要写“角色”'])
  const nine = ['我怎么想', '我怎么说话', '我会说的，和我绝不说的', '每次开始先读什么', '我能自己做的', '要先问你的', '我不做的', '定期要做的'].map((t) => `## ${t}\nx\n`).join('\n')
  assert.deepEqual(check('分身', 'SOUL', `${nine}\n## 什么时候我会反对你\n\n`).problems, ['“什么时候我会反对你”分身和合伙人要写'])
  const partner = check('合伙人', 'SOUL', `${nine}\n## 什么时候我会反对你\n你只是坚持时我不改口。\n`)
  assert.deepEqual([partner.problems, partner.hints], [[], []])
})

test('卡片上的标记：待补齐 > N 处要改 > N 条提醒；提醒不算进要改的数', () => {
  assert.deepEqual(assistantBadge({ legacy: true, file_problems: 2, file_hints: 3, hints: ['怎么叫'] }), { label: '待补齐', tone: 'warn' })
  assert.deepEqual(assistantBadge({ legacy: false, file_problems: 1, file_hints: 3, hints: ['怎么叫'] }), { label: '1 处要改', tone: 'warn' })
  assert.deepEqual(assistantBadge({ legacy: false, file_problems: 0, file_hints: 2, hints: ['怎么叫', '总协调'] }), { label: '4 条提醒', tone: 'neutral' })
  assert.equal(assistantBadge({ legacy: false, file_problems: 0, file_hints: 0, hints: [] }), null)
})
