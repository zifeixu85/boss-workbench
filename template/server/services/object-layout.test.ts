import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const dir = mkdtempSync(join(tmpdir(), 'wb-detail-layout-'))
process.env.WORKBENCH_ROOT = join(dir, '知识库')
process.env.WORKBENCH_DB = join(dir, '数据/workbench.db')
process.env.DEMO_TODAY = 'off'
mkdirSync(process.env.WORKBENCH_ROOT)
const { layoutFor, detailSections, detailLayouts } = await import('./object-layout.ts')
const { unifiedObject } = await import('./object-detail.ts')
const { createClient } = await import('./clients.ts')
const db = await import('../db.ts')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })
const text = `## 我关注的
| 类型 | 文件夹 | 确认 |
|---|---|---|
| 学员 | 学员 | 已确认 |

## 叫法：学员
| 标准 | 我的叫法 |
|---|---|
| 现在 | 学习情况 |
| 下一步 | 下次练什么 |
| 往来记录 | 辅导记录 |
| 来源 | 学习资料 |
| 课程安排 | 上课计划 |
| 字段:开课日 | 开课日期 |

## 详情：学员
| 页签 | 放什么 |
|---|---|
| 继承 | 客户 |
| 概览 | 现在、下一步、字段:开课日 |

## 小卡：学员
| 标题 | 取值 |
|---|---|
| 阶段 | 阶段 |
| 开课日 | 字段:开课日 |
| 上次联系 | 上次联系 |
| 下次跟进 | 下次跟进 |
`
const path = '学员/小林.md'
const fields = { 开课日期: '2026-12-09' }
const write = (t = text) => writeFileSync(join(process.env.WORKBENCH_ROOT!, '知识库档案.md'), t)
mkdirSync(join(process.env.WORKBENCH_ROOT, '学员'))
writeFileSync(join(process.env.WORKBENCH_ROOT, path), `---\n名称: 小林\n开课日期: 2026-12-09\n---\n## 学习情况\n开始练习\n## 下次练什么\n- [ ] 做助理\n## 上课计划\n周三晚上\n`)

test('默认四个页签、小卡按对象类型变化；没有数据仍保留页签', () => {
  assert.deepEqual(layoutFor('项目').tabs.map((t) => t.id), ['overview', 'timeline', 'agenda', 'files'])
  assert.deepEqual(layoutFor('客户').cards.map((c) => c.value), ['阶段', '上次联系', '下次跟进', '未兑现数'])
  assert.equal(layoutFor('案件').cards.length, 3)
})
test('boss-kb 逐字生成的档案：基础小节、五种字段、可写和去日期开关都不生成额外页签', async () => {
  const { buildCapabilities } = await import('../assistant/capabilities.ts')
  for (const fixture of ['boss-kb-standard-profile.md', 'boss-kb-all-names-profile.md']) {
    const profile = readFileSync(new URL(`./fixtures/${fixture}`, import.meta.url), 'utf8')
    write(profile)
    for (const type of ['项目', '客户']) {
      assert.deepEqual(layoutFor(type, profile).tabs.map((t) => t.id), ['overview', 'timeline', 'agenda', 'files'])
      const caps = buildCapabilities({ nav: [], modules: [], objectDetails: detailLayouts() })
      assert.equal(caps.object_details.find((d) => d.type === type)?.tabs.length, 4)
    }
  }
})
test('自定义字段只能明确进页签或小卡，额外正文小节才自动生成页签；半角字段写法也识别', () => {
  const profile = readFileSync(new URL('./fixtures/boss-kb-all-names-profile.md', import.meta.url), 'utf8').replaceAll('（字段）', '(字段)')
    + '\n## 叫法：学员\n| 标准 | 我的叫法 |\n|---|---|\n| 字段:开课日 | 开课日期 |\n| 课程安排 | 上课计划 |\n'
  assert.equal(layoutFor('客户', profile).tabs.length, 4)
  assert.deepEqual(layoutFor('学员', profile).tabs.slice(4).map((t) => t.id), ['section-课程安排'])
})
test('boss-kb 合并小节的叫法传到合并详情，供显示层按实际小节去重', () => {
  write(readFileSync(new URL('./fixtures/boss-kb-all-names-profile.md', import.meta.url), 'utf8'))
  mkdirSync(join(process.env.WORKBENCH_ROOT!, '客户'), { recursive: true })
  writeFileSync(join(process.env.WORKBENCH_ROOT!, '客户/晨光文具.md'), '---\n类型: 客户\n名称: 晨光文具\n---\n## 当前判断与下一步\n下周看样品\n')
  const d = unifiedObject({ path: '客户/晨光文具.md' })
  assert.equal(d.knowledge?.sectionNames?.现在, '当前判断与下一步')
  assert.equal(d.knowledge?.sectionNames?.下一步, '当前判断与下一步')
  assert.equal(d.knowledge?.now, d.knowledge?.next[0].text)
  assert.equal(d.knowledge?.next[0].checkbox, false)
})
test('自定义学员继承客户，小节按叫法读；额外课程安排自动成为第五个页签，字段可进概览和小卡', () => {
  write()
  const layout = layoutFor('学员', text)
  assert.equal(layout.base, 'client')
  assert.equal(layout.tabs.length, 5)
  assert.equal(layout.tabs[4].id, 'section-课程安排')
  const sections = detailSections(path, '学员', fields, text, layout)
  assert.equal(sections.现在, '开始练习')
  assert.equal(sections.课程安排, '周三晚上')
  assert.equal(sections['字段:开课日'], '2026-12-09')
  const c = createClient({ name: '小林' }, 'Codex')
  const a = unifiedObject({kind:'client', id:c.id}), b = unifiedObject({path})
  assert.deepEqual(a, b)
  assert.equal(a.layout.type, '学员')
  assert.equal(a.sections.课程安排, '周三晚上')
})
test('改档案立即生效：把课程安排放时间线后不再单独出页签；空页签合法', () => {
  const next = text.replace('| 概览 | 现在、下一步、字段:开课日 |', '| 概览 | 现在、下一步、字段:开课日 |\n| 时间线 | 往来记录、课程安排 |\n| 文件 | |')
  write(next)
  const layout = detailLayouts().find((d) => d.type === '学员')!
  assert.equal(layout.tabs.length, 4)
  assert.deepEqual(layout.tabs.find((t) => t.id === 'files')?.sections, [])
  assert.ok(layout.tabs.find((t) => t.id === 'timeline')?.sections.includes('课程安排'))
})
test('模块可追加内容页签，不能抢占默认 id；档案可以改它的小节；重复配置有提示', () => {
  const l = layoutFor('项目', '## 详情：项目\n| 页签 | 放什么 |\n|---|---|\n| 内容 | 选题、成稿 |\n| 内容 | 忽略 |', [{type:'项目',tabs:[{id:'content',label:'内容',sections:['作品'],count:9},{id:'overview',label:'不能覆盖',sections:[]}]}])
  assert.deepEqual(l.tabs.find((t) => t.id === 'content')?.sections, ['选题', '成稿'])
  assert.equal(l.tabs.find((t) => t.id === 'content')?.count, undefined, '重新分配小节时不沿用模块旧数量')
  assert.equal(l.warnings.length, 2)
  assert.equal(l.tabs[0].label, '概览')
})
