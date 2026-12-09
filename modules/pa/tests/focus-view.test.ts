// “我关注的”列表页的小判断：按类别分（开头字段优先、子文件夹兜底）、提示只出本类的、整类没写状态。数据全是虚构的。
// 运行：node --test modules/pa/tests/focus-view.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { UNCATEGORIZED, categoryCounts, categoryNav, categoryOf, groupOf, ownProblems, statusFree, statusMapHint } from '../files/server/modules/pa/focus-view.ts'
import { parseProfile } from '../files/server/modules/pa/profile.ts'

test('按子文件夹分组：单文件、文件夹式（README.md）都取类文件夹和对象之间那一段；直接放的是空串', () => {
  assert.equal(groupOf('05-项目/课程项目/冬季课.md', '05-项目'), '课程项目')
  assert.equal(groupOf('05-项目/课程项目/2026-秋季课/README.md', '05-项目'), '课程项目')
  assert.equal(groupOf('05-项目/课程项目/2026/秋季课/readme.md', '05-项目/'), '课程项目/2026')
  assert.equal(groupOf('05-项目/散装项目.md', '05-项目'), '')
  assert.equal(groupOf('05-项目/星河-小程序/README.md', '05-项目'), '', '文件夹式对象自己的文件夹不算分组')
  assert.equal(groupOf('04-Projects/任务与运维/巡检岗.md', '04-Projects/任务与运维'), '', '类文件夹本身带连字符、嵌在别的类里也照算')
  assert.equal(groupOf('别处/甲.md', '05-项目'), '')
  // 对象文件不叫 README 的（每个项目一个文件夹、里面一份“项目总览.md”）：按“文件怎么认”里写明的文件名认
  assert.equal(groupOf('30-项目/课程项目/2026-秋季课/项目总览.md', '30-项目', ['*/*/项目总览.md']), '课程项目')
  assert.equal(groupOf('30-项目/课程项目/2026-秋季课/项目总览.md', '30-项目', ['*/*/*.md']), '课程项目/2026-秋季课', '没写明文件名就当单文件对象')
  assert.equal(groupOf('客户项目/青禾-招生助手/README.md', '.', ['客户项目/*/README.md']), '客户项目', '文件夹登记成根目录的也分')
  assert.equal(groupOf('工作/客户项目/青禾-招生助手/README.md', '工作', ['客户项目/*/README.md', '课程/*/README.md']), '客户项目')
})

test('类别：开头字段（分组 / 业务线 / 工作 / 领域 / 分类 / 类别）优先，子文件夹兜底，都没有归“未分类”', () => {
  const at = { path: '06-在办的事/客户/远山-二期.md', folder: '06-在办的事', patterns: ['*/*.md'] }
  assert.deepEqual(categoryOf({ ...at, fields: { 负责人: '小满' } }), { name: '客户', from: '文件夹' })
  assert.deepEqual(categoryOf({ ...at, fields: { 分组: '客户交付' } }), { name: '客户交付', from: '字段' })
  assert.deepEqual(categoryOf({ ...at, fields: { 领域: '[[工作/产品实验]]' } }), { name: '产品实验', from: '字段' })
  assert.deepEqual(categoryOf({ path: '06-在办的事/散装.md', folder: '06-在办的事', fields: {} }), { name: UNCATEGORIZED, from: '' })
})

test('至少两个类别才分（未分类也算一个）；全都没类别、或全是同一个类别不分', () => {
  assert.deepEqual(categoryCounts(['课程项目', '课程项目', '黑客松项目', UNCATEGORIZED]), { 课程项目: 2, 黑客松项目: 1, 未分类: 1 })
  assert.equal(categoryCounts([UNCATEGORIZED, UNCATEGORIZED]), null)
  assert.equal(categoryCounts(['课程项目', '课程项目']), null)
  assert.equal(categoryCounts([]), null)
})

test('导航子入口：全部项目 + 各类别，地址是这一页加 g 参数；不分类时不出', () => {
  const to = `/focus/${encodeURIComponent('项目')}`
  assert.deepEqual(categoryNav(to, { 客户: 7, 课程: 2 }, '全部项目').map((c) => [c.label, c.to]), [['全部项目', to], ['客户', `${to}?g=${encodeURIComponent('客户')}`], ['课程', `${to}?g=${encodeURIComponent('课程')}`]])
  assert.deepEqual(categoryNav(to, null, '全部项目'), [])
})

test('类别口径和核心是同一份：模块带的 category.ts 和 template/shared/category.ts 一字不差（改一处要同步另一处）', () => {
  const mine = readFileSync(new URL('../files/server/modules/pa/category.ts', import.meta.url), 'utf8')
  const core = readFileSync(new URL('../../../template/shared/category.ts', import.meta.url), 'utf8')
  assert.equal(mine, core)
})

test('提示只出本类的：点了别的类名的不出，没点名的照出；类名互相包含也不串', () => {
  const all = ['“项目”写了两次，只认第一次', '“叫法”里给课程项目的“搁着”换了叫法', '“课程项目”的文件夹要写知识库里面的（现在是 /x）', '“报告”的表头要一字不改']
  const names = ['项目', '课程项目', '资料导航']
  assert.deepEqual(ownProblems(all, '资料导航', names), ['“叫法”里给课程项目的“搁着”换了叫法', '“报告”的表头要一字不改'])
  assert.deepEqual(ownProblems(all, '项目', names), ['“项目”写了两次，只认第一次', '“叫法”里给课程项目的“搁着”换了叫法', '“报告”的表头要一字不改'])
  assert.deepEqual(ownProblems(all, '课程项目', names).includes('“项目”写了两次，只认第一次'), false)
})

test('整类没有一个对象写状态才算不分状态；空的一类、有一个写了的都不算', () => {
  assert.equal(statusFree(['', '', '']), true)
  assert.equal(statusFree(['', '在岗']), false)
  assert.equal(statusFree([]), false)
})

test('自定义的一类没写状态对照：登记不报问题，只在类上记一条；写了就不记', () => {
  const head = '## 我关注的\n\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\n|---|---|---|---|---|---|---|\n'
  const r = parseProfile(`${head}| 资料导航 | 08-Nav-Index | 已确认 | | | | |\n| 助理岗位 | 04-Projects/任务与运维 | 已确认 | *.md | | | 在岗=进行中 |\n| 关注模块 | 04-Projects | 已确认 | */README.md | | | |\n`)
  assert.deepEqual(r.problems, [])
  assert.deepEqual(r.classes.map((c) => [c.name, !!c.needsStatusMap]), [['资料导航', true], ['助理岗位', false], ['关注模块', true]])
  assert.match(statusMapHint('资料导航'), /“资料导航”.*状态对照/)
})
