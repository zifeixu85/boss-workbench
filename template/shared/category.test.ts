// 项目类别怎么认（shared/category.ts）：字段优先、文件夹兜底、都没有归“未分类”；导航子入口怎么出、多了怎么收。数据全是虚构的。
// 运行：npm test（或 node --test shared/category.test.ts）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORY_FIELDS, NAV_CATEGORY_MAX, UNCATEGORIZED, categoryCounts, categoryNav, categoryOf, categoryOrder, fieldCategory, folderCategory, clashLabel, NAV_SECTION_NAMES } from './category.ts'

test('认哪些字段：沿用老板知识库已有的写法，按这个顺序取第一个写了值的；“类型”是对象类型，不当类别', () => {
  assert.deepEqual([...CATEGORY_FIELDS], ['分组', '业务线', '工作', '领域', '分类', '类别'])
  assert.equal(fieldCategory({ 分组: '客户交付' }), '客户交付')
  assert.equal(fieldCategory({ 类别: '黑客松', 领域: '产品实验' }), '产品实验', '两个都写了按顺序取靠前的')
  assert.equal(fieldCategory({ 分组: '', 业务线: '  ', 分类: '课程项目' }), '课程项目', '空的跳过')
  assert.equal(fieldCategory({ 类型: '项目', 状态: '进行中' }), '')
  assert.equal(fieldCategory({}), '')
})

test('字段的值照知识库里写的用：只去掉引号和双链的壳，列表取第一个，不翻译不合并', () => {
  assert.equal(fieldCategory({ 分组: '"客户交付"' }), '客户交付')
  assert.equal(fieldCategory({ 领域: '[[工作/产品实验]]' }), '产品实验')
  assert.equal(fieldCategory({ 领域: '"[[工作/产品实验|实验]]"' }), '实验')
  assert.equal(fieldCategory({ 分类: ['社群运营', '课程'] }), '社群运营')
  assert.equal(fieldCategory({ 分组: 'Client Work' }), 'Client Work')
})

test('按文件夹：类文件夹和对象之间那一段；文件夹式对象自己的文件夹不算；直接放的是空', () => {
  assert.equal(folderCategory('06-在办的事/客户/远山科技-二期客服助手.md', '06-在办的事'), '客户')
  assert.equal(folderCategory('工作/客户交付/青禾-招生助手/README.md', '工作'), '客户交付', '新结构 工作/<领域>/<事项>/README.md 的类别是领域名')
  assert.equal(folderCategory('05-项目/散装项目.md', '05-项目'), '')
  assert.equal(folderCategory('05-项目/星河-小程序/README.md', '05-项目'), '')
  assert.equal(folderCategory('30-项目/课程项目/2026-秋季课/项目总览.md', '30-项目', ['*/*/项目总览.md']), '课程项目')
  assert.equal(folderCategory('客户项目/青禾-招生助手/README.md', '.', ['客户项目/*/README.md']), '客户项目')
  assert.equal(folderCategory('别处/甲.md', '05-项目'), '')
})

test('两种来源都认：字段优先、文件夹兜底；都没有归“未分类”，并说明是从哪来的', () => {
  const path = '06-在办的事/客户/远山科技-二期客服助手.md'
  assert.deepEqual(categoryOf({ fields: { 分组: '大客户交付' }, path, folder: '06-在办的事' }), { name: '大客户交付', from: '字段' })
  assert.deepEqual(categoryOf({ fields: { 状态: '进行中' }, path, folder: '06-在办的事' }), { name: '客户', from: '文件夹' })
  assert.deepEqual(categoryOf({ fields: {}, path: '06-在办的事/散装.md', folder: '06-在办的事' }), { name: UNCATEGORIZED, from: '' })
  assert.deepEqual(categoryOf({}), { name: UNCATEGORIZED, from: '' })
  assert.equal(UNCATEGORIZED, '未分类')
})

test('至少两个类别才分；只有一个类别、都没类别时不分（导航和页面保持原样）', () => {
  assert.deepEqual(categoryCounts(['客户', '客户', '内容', '未分类']), { 客户: 2, 内容: 1, 未分类: 1 })
  assert.equal(categoryCounts(['客户', '客户']), null)
  assert.equal(categoryCounts(['未分类', '未分类']), null)
  assert.equal(categoryCounts([]), null)
})

test('类别的顺序：项目多的在前，一样多按名字；“未分类”排最后', () => {
  assert.deepEqual(categoryOrder({ 未分类: 9, 内容: 2, 客户: 7, 产品: 2, 课程: 2 }), ['客户', '产品', '课程', '内容', '未分类'])
})

test('导航子入口：“全部项目”加各类别，地址带 g 参数；不分类时一个子入口都不出', () => {
  const links = categoryNav('/projects', { 客户: 7, 内容: 2, 未分类: 1 }, '全部项目')
  assert.deepEqual(links, [
    { to: '/projects', label: '全部项目', end: true, count: 10 },
    { to: '/projects?g=%E5%AE%A2%E6%88%B7', label: '客户', count: 7 },
    { to: '/projects?g=%E5%86%85%E5%AE%B9', label: '内容', count: 2 },
    { to: '/projects?g=%E6%9C%AA%E5%88%86%E7%B1%BB', label: '未分类', count: 1 },
  ])
  assert.deepEqual(categoryNav('/projects', null, '全部项目'), [])
})

test('类别很多时导航只列前几个，其余收进“更多”（去项目页，页面上能看到全部类别）', () => {
  const counts = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`类别${String(i + 1).padStart(2, '0')}`, 20 - i]))
  const links = categoryNav('/focus/%E9%A1%B9%E7%9B%AE', counts, '全部项目')
  assert.equal(NAV_CATEGORY_MAX, 8)
  assert.equal(links.length, 1 + NAV_CATEGORY_MAX + 1)
  assert.equal(links[1].label, '类别01')
  assert.equal(links[NAV_CATEGORY_MAX].label, '类别08')
  assert.deepEqual(links.at(-1), { to: '/focus/%E9%A1%B9%E7%9B%AE?more=1', label: '更多（4 类）', count: 12 + 11 + 10 + 9 })
  // 刚好等于上限加一时不为一个类别单出“更多”
  const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`类${i}`, 9 - i]))
  assert.equal(categoryNav('/projects', nine, '全部项目').length, 10)
  assert.equal(categoryNav('/projects', nine, '全部项目').some((l) => l.label.startsWith('更多')), false)
})

test('类别和分区、别的类撞名（0.12.2）：导航上带上所属的类名，地址里的类别不变；没撞名、已经以类名结尾的不动', () => {
  const label = clashLabel('项目', [...NAV_SECTION_NAMES, '联系人', '产品'])
  const nav = categoryNav('/focus/项目', { 客户项目: 3, 课程: 2, 内容: 2, 产品: 1 }, '全部项目', undefined, label)
  assert.deepEqual(nav.map((n) => n.label), ['全部项目', '客户项目', '课程', '内容项目', '产品项目'])
  assert.ok(nav[3].to.endsWith(`=${encodeURIComponent('内容')}`))
  assert.equal(clashLabel('项目', ['项目'])('项目'), '项目')
})
