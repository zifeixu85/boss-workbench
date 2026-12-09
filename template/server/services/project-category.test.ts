// 项目接口带类别（2026-12-09）：合成知识库里测按文件夹、按字段、没有类别三种；概况里给导航的子入口。不碰本机真的资料。运行：npm test
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'

const dir = mkdtempSync(join(tmpdir(), 'wb-project-category-'))
const root = join(dir, '知识库')
mkdirSync(root)
process.env.WORKBENCH_ROOT = root
process.env.WORKBENCH_DB = join(dir, '数据/workbench.db')
process.env.DEMO_TODAY = 'off'
const { createProject, listProjects, getProject } = await import('./projects.ts')
const { projectCategory, projectNavChildren } = await import('./project-category.ts')
const { overview } = await import('./today.ts')
const db = await import('../db.ts')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })

const put = (p: string, s: string) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), s) }
const note = (name: string, extra = '') => `---\n类型: 项目\n名称: ${name}\n状态: 进行中\n${extra}更新: 2026-12-01\n---\n\n## 现在\n在做。\n`
const add = (name: string, kb_path?: string) => createProject({ name, stage: '进行中', ...(kb_path ? { kb_path } : {}) }, '网页')
const cat = (name: string) => { const p = listProjects().find((x) => x.name === name)!; return [p.category, p.category_from] }

put('AGENTS.md', '# 说明\n\n<!-- boss-kb:registration:start -->\n## 知识库登记\n---\n类型: 建库档案\n格式: 老板知识库/2\n---\n\n## 我关注的\n| 类型 | 文件夹 | 确认 | 文件怎么认 |\n|---|---|---|---|\n| 项目 | 06-在办的事 | 已确认 | */*.md；*/*/README.md；*.md |\n<!-- boss-kb:registration:end -->\n')

test('接口给每个项目类别；没挂知识库文件的归未分类；一个类别加未分类算两组，概况里给导航子入口', () => {
  put('06-在办的事/客户/星河-客服助手.md', note('星河-客服助手'))
  add('星河-客服助手', '06-在办的事/客户/星河-客服助手.md')
  add('只在工作台里的项目')
  assert.deepEqual(cat('星河-客服助手'), ['客户', '文件夹'])
  assert.deepEqual(cat('只在工作台里的项目'), ['未分类', ''], '没挂知识库文件的归未分类，不丢')
  assert.deepEqual(overview().nav_children.projects.map((c: { label: string }) => c.label), ['全部项目', '客户项目', '未分类'])
})

test('按文件夹：单文件和文件夹式（README.md）都认类文件夹下面那一层', () => {
  put('06-在办的事/课程/冬季课/README.md', note('冬季课'))
  add('冬季课', '06-在办的事/课程/冬季课/README.md')
  assert.deepEqual(cat('冬季课'), ['课程', '文件夹'])
})

test('按字段：开头写了分组 / 业务线 / 工作 / 领域 / 分类 / 类别的，字段优先于文件夹；直接放在类文件夹里、也没写字段的归未分类', () => {
  put('06-在办的事/客户/山海-周报.md', note('山海-周报', '分组: 大客户交付\n'))
  put('06-在办的事/黑客松日记.md', note('黑客松日记', '领域: "[[产品实验]]"\n'))
  put('06-在办的事/散装的事.md', note('散装的事'))
  add('山海-周报', '06-在办的事/客户/山海-周报.md')
  add('黑客松日记', '06-在办的事/黑客松日记.md')
  add('散装的事', '06-在办的事/散装的事.md')
  assert.deepEqual(cat('山海-周报'), ['大客户交付', '字段'])
  assert.deepEqual(cat('黑客松日记'), ['产品实验', '字段'])
  assert.deepEqual(cat('散装的事'), ['未分类', ''])
  assert.equal(getProject('山海-周报').project.category, '大客户交付', '单个项目的接口也带')
})

test('知识库文件一改，类别跟着变（不用重开）', () => {
  put('06-在办的事/客户/星河-客服助手.md', note('星河-客服助手', '类别: 老客户续约\n'))
  assert.deepEqual(cat('星河-客服助手'), ['老客户续约', '字段'])
})

test('文件不在登记的文件夹里：按最上面那个文件夹下面一层认；没登记“我关注的”的库也一样', () => {
  assert.deepEqual(projectCategory('别的库/交付/甲.md', '甲'), { name: '交付', from: '文件夹' })
  assert.deepEqual(projectCategory('零散.md', '零散'), { name: '未分类', from: '' })
  assert.deepEqual(projectCategory('工作/门店/开新店/README.md', '开新店', []), { name: '门店', from: '文件夹' }, '一类都没登记')
  assert.deepEqual(projectCategory('06-在办的事/客户/星河-客服助手.md', '星河', []).from, '字段', '没登记照样读字段')
})

test('越出知识库的路径不读、不认：../、反斜杠写的 ..、绝对路径、盘符', () => {
  for (const p of ['../外面/甲.md', '..', 'a\\..\\..\\..\\etc\\x.md', 'a/../../etc/x.md', '/etc/x.md', 'C:\\x\\y.md'])
    assert.deepEqual(projectCategory(p, '甲'), { name: '未分类', from: '' }, p)
  assert.deepEqual(projectCategory('06-在办的事\\课程\\冬季课\\README.md', '冬季课'), { name: '课程', from: '文件夹' }, '库里面的反斜杠路径照认')
})

test('记下的位置上文件不在了：按记下的位置认文件夹，不去全库找', () => {
  assert.deepEqual(projectCategory('06-在办的事/内容/挪走了.md', '星河-客服助手'), { name: '内容', from: '文件夹' })
})

test('导航子入口：全部项目 + 各类别（项目多的在前，未分类最后），只算项目页上列的（没完成的）；地址带 g 参数', () => {
  const kids = overview().nav_children.projects as { to: string; label: string; count: number; end?: boolean }[]
  assert.deepEqual(kids.map((c) => c.label), ['全部项目', '产品实验', '大客户交付', '课程', '老客户续约', '未分类'])
  assert.deepEqual(kids[0], { to: '/projects', label: '全部项目', end: true, count: 6 })
  assert.equal(kids[1].to, `/projects?g=${encodeURIComponent('产品实验')}`)
  assert.equal(kids.at(-1)!.count, 2)
  assert.deepEqual(projectNavChildren([{ category: '客户', stage: '进行中' }, { category: '客户', stage: '进行中' }, { category: '内容', stage: '已完成' }]), [], '只剩一个类别在办：不出子入口')
})
