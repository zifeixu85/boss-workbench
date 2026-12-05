// 所有样例都在临时目录；不依赖或改动 boss-kb、课程示例、真实知识库。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { scanKnowledgeBase } from '../kb_scan.mjs'
import { putRegistration } from '../../template/scripts/registration.mjs'
import { checkKb } from '../../template/scripts/kb-check.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const table = (heading, head, rows) => `## ${heading}\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`
const focus = (rows) => table('我关注的', ['类型', '文件夹', '确认', '文件怎么认', '名称取自', '状态字段', '状态对照'], rows)
const positions = (rows) => table('位置', ['是什么', '在哪'], rows)
const note = (meta, body = '') => `---\n${Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'wb-registration-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
  }
  return root
}

const old = {
  '01-AI协作/建库档案.md': note({ 格式: '老板知识库/2' }),
  'AGENTS.md': '<!-- 老板知识库 v2 -->',
  '04-客户/云杉.md': note({ 类型: '客户', 名称: '云杉' }),
  '06-项目/年底团购.md': note({ 类型: '项目', 名称: '年底团购' }),
  '06-项目/近期要事.md': note({ 类型: '待办' }, '- [ ] 回访'),
}
const modern = {
  '知识库档案.md': note({ 格式: '老板知识库/3', 示例: '是', 编辑器: 'Obsidian' }, focus([
    ['项目', '02-项目', '已确认'], ['客户', '10-客户', '已确认'],
  ])),
  '02-项目/新项目.md': note({ 类型: '项目', 名称: '新项目', 状态: '进行中' }),
  '10-客户/新客户.md': note({ 类型: '客户', 名称: '新客户' }),
  '01-关于我/USER.md': note({ 别名: '小陈' }),
  '01-关于我/助理/花名册.md': '# 花名册',
  '90-日志与报告/日报.md': '# 日报',
  '00-收件箱/来信.md': '待整理',
}
const matters = {
  '知识库档案.md': positions([['关于我', '全局'], ['报告', '全局/报告'], ['原件', 'data/原始资料'], ['收件箱', '全局/收件箱']])
    + focus([['项目', '工作', '已确认', '电商/*/README.md；实体店/*/README.md', '上一级文件夹名', '进度'], ['客户', '客户事项', '已确认', '*/README.md', '上一级文件夹名', '跟进']]),
  '工作/电商/冬季促销/README.md': note({ 进度: '进行中' }),
  '工作/电商/冬季促销/资料/需求.md': note({ 类型: '项目', 名称: '不能误认资料' }),
  '工作/电商/冬季促销/产出/初稿.md': note({ 类型: '项目', 名称: '不能误认产出' }),
  '工作/电商/冬季促销/动态.md': '往来记录',
  '客户事项/青禾/README.md': note({ 跟进: '合作中' }),
  '全局/报告/周报.md': '# 周报',
  '全局/收件箱/待确认.md': '待确认资料',
  'data/原始资料/客户.md': note({ 类型: '客户', 名称: '原件不导入' }),
  '06-项目/近期要事.md': '- [ ] 不能读旧路径\n## 未来七天日程\n- 2026-12-09 10:00 不能导入',
  '04-客户/残留.md': note({ 类型: '客户', 名称: '旧客户不导入' }),
}

for (const [label, files, kb, format] of [
  ['旧结构 /2', old, true, '老板知识库/2'],
  ['新结构 /3', modern, true, '老板知识库/3'],
  ['升级登记过的事项文件夹', matters, true, '按登记读'],
  ['未登记普通文件夹', { '资料/甲.md': '甲', '资料/乙.md': '乙', '资料/丙.md': '丙' }, false],
  ['空文件夹', {}, false],
]) {
  test(`两个 CLI 身份结论一致：${label}`, (t) => {
    const root = fixture(t, files)
    const run = (script, ...args) => {
      const r = spawnSync(process.execPath, [join(repo, script), root, ...args], { encoding: 'utf8' })
      assert.equal(r.status, 0, r.stderr)
      return JSON.parse(r.stdout)
    }
    const scan = run('scripts/kb_scan.mjs')
    const check = run('template/scripts/kb-check.mjs', '--json')
    assert.equal(scan.kb, kb)
    assert.equal(check.kb, scan.kb)
    if (kb) assert.equal(scan.format, format)
    if (kb && format !== '老板知识库/2') assert.doesNotMatch(JSON.stringify(scan), /先用 boss-kb 梳理已有资料/)
    if (label === '未登记普通文件夹') assert.match(scan.reason, /先用 boss-kb 梳理已有资料/)
    for (const [rel, text] of Object.entries(files)) assert.equal(readFileSync(join(root, rel), 'utf8'), text, '扫描不能修改原文')
  })
}

test('事项按登记的模式、名称和状态认；旧层和配套资料不混进来，缺项给空并提醒', async (t) => {
  const root = fixture(t, matters)
  const r = await scanKnowledgeBase(root)
  assert.deepEqual(r.projects.map((p) => [p.file, p.名称, p.状态]), [['工作/电商/冬季促销/README.md', '冬季促销', '进行中']])
  assert.deepEqual(r.customers.map((c) => [c.file, c.名称, c.阶段]), [['客户事项/青禾/README.md', '青禾', '合作中']])
  assert.equal(r.positions['报告'], '全局/报告')
  assert.equal(checkKb(root).positions['报告'], r.positions['报告'])
  assert.deepEqual(r.reports.files, ['全局/报告/周报.md'])
  assert.deepEqual(r.inbox, ['全局/收件箱/待确认.md'])
  assert.ok(r.layers.some((l) => l.name === '工作'))
  assert.ok(!r.layers.some((l) => /04-客户|06-项目/.test(l.name)))
  assert.deepEqual(r.todos.files, [])
  assert.deepEqual(r.events.items, [])
  assert.deepEqual(r.growth_modules, [])
  assert.equal(r.workbench_draft, '')
  assert.ok(r.warnings.some((w) => w.fields?.includes('events') && w.fields.includes('workbench_draft')))
})

test('登记库有资料就照给：日程、模块、作品、草案、别名，根档案优先于旧档案', async (t) => {
  const root = fixture(t, {
    ...modern,
    '知识库档案.md': '\uFEFF' + (modern['知识库档案.md']
      + table('启用的模块', ['模块', '路径', '为什么', '证据'], [['内容', '经营/内容', '写文章', '已有作品']])
      + '\n## 工作台结构草案\n先看本周项目。\n').replaceAll('\n', '\r\n'),
    '01-AI协作/建库档案.md': old['01-AI协作/建库档案.md'],
    '知识库说明.md': '格式: 老板知识库/1',
    '02-项目/近期要事.md': note({ 类型: '待办' }, '- [ ] 准备材料\n- [/] 发方案\n## 未来七天日程\n- 2026-12-09 10:00 上课 · 线上'),
    '经营/内容/作品索引.csv': '名称,路径\n文章甲,甲.md\n',
    '90-日志与报告/README.md': '# 报告说明，不是一份报告',
    '90-日志与报告/待确认的发现.md': '## 发现 1：继续回访\n状态: 待确认\n',
    '11-别把编号当模块/README.md': '# 旧层',
  })
  const r = await scanKnowledgeBase(root)
  assert.equal(r.format, '老板知识库/3')
  assert.equal(r.entry, '知识库档案.md')
  assert.equal(r.legacy_ignored, true)
  assert.equal(r.sample, true)
  assert.equal(r.editor, 'obsidian')
  assert.deepEqual(r.owner_aliases, ['小陈'])
  assert.deepEqual(r.growth_modules, ['经营/内容'])
  assert.equal(r.works.rows, 1)
  assert.equal(r.findings.length, 1)
  assert.deepEqual(r.reports.files, ['90-日志与报告/日报.md'])
  assert.equal(r.workbench_draft, '先看本周项目。')
  assert.equal(r.todos.open, 1)
  assert.equal(r.todos.doing, 1)
  assert.deepEqual(r.events.items, [{ date: '2026-12-09', time: '10:00', title: '上课', where: '线上' }])
  assert.equal(r.projects.length, 1, '待办文件不是项目')
  assert.ok(!r.warnings.some((w) => w.fields?.some((f) => ['events', 'todos', 'workbench_draft', 'growth_modules'].includes(f))))
})

test('只登记位置也算知识库，未建齐的页面和空表不导致扫描报错', async (t) => {
  const root = fixture(t, { '知识库档案.md': positions([['报告', '我的报告']]) })
  const r = await scanKnowledgeBase(root)
  assert.equal(r.kb, true)
  assert.equal(checkKb(root).kb, true)
  assert.equal(checkKb(root).ready, false)
  assert.equal(r.format, '按登记读')
  assert.equal(r.positions['报告'], '我的报告')
  assert.deepEqual(r.layers, [])
  assert.deepEqual(r.customers, [])
  assert.ok(r.warnings.some((w) => w.fields?.includes('layers')))
})

test('只有同名标题或格式行、没有登记表的普通文件夹不冒充登记库', async (t) => {
  const root = fixture(t, { '知识库档案.md': '格式: 老板知识库/3\n## 位置\n这是普通文字。' })
  assert.equal((await scanKnowledgeBase(root)).kb, false)
  assert.equal(checkKb(root).kb, false)
})

test('登记仍遵守不读、只读、原件和模板分区，不从越界登记读取对象', async (t) => {
  const root = fixture(t, {
    '知识库档案.md': positions([['原件', '原件']]) + focus([
      ['项目', '.', '已确认', '可用/*/README.md；不读/*/README.md；只读/*/README.md；原件/*/README.md；模板/*/README.md'],
      ['客户', '../库外', '已确认'],
    ]) + table('目录对应', ['层', '实际位置'], [['原有·不读', '不读'], ['原有·只读', '只读']]),
    ...Object.fromEntries(['可用', '不读', '只读', '原件', '模板'].map((p) => [`${p}/事项/README.md`, note({ 类型: '项目', 名称: p })])),
  })
  const r = await scanKnowledgeBase(root)
  assert.deepEqual(r.projects.map((p) => p.名称), ['可用'])
  assert.deepEqual(r.customers, [])
  assert.ok(r.warnings.some((w) => /客户.*文件夹/.test(w.message)))
  assert.equal(r.skipped.noread_folders, 1)
  assert.equal(r.skipped.readonly_files, 1)
  assert.equal(r.skipped.raw_files, 1)
  assert.equal(r.skipped.template_files, 1)
  assert.ok(!r.folder_guides.some((p) => p.startsWith('不读/')))
})

test('嵌入与独立登记扫描出同样的业务数据，摘录只含登记正文', async t => {
  const { '知识库档案.md': text, ...files } = matters
  const embedded = fixture(t, { ...files, 'AGENTS.md': putRegistration('# 老板的私有规则\n', text) })
  const external = fixture(t, matters)
  const a = await scanKnowledgeBase(embedded), b = await scanKnowledgeBase(external)
  for (const key of ['projects', 'customers', 'positions', 'reports', 'inbox', 'todos', 'events', 'growth_modules', 'workbench_draft', 'entry_excerpt'])
    assert.deepEqual(a[key], b[key], key)
  assert.equal(a.entry, 'AGENTS.md')
  assert.doesNotMatch(JSON.stringify(a.profile_files), /老板的私有规则/)
})

test('待确认文件：优先读 全局/待确认.md，没有才回退到 <报告>/待确认的发现.md；不算成报告', async (t) => {
  const both = fixture(t, {
    ...matters,
    '全局/待确认.md': '# 待确认\n\n## 发现 1：报价要老板定\n状态: 待确认\n\n## 发现 2：交付日期先过目\n状态: 待确认\n',
    '全局/报告/待确认的发现.md': '## 发现 1：旧位置\n状态: 待确认\n',
  })
  const r = await scanKnowledgeBase(both)
  assert.deepEqual(r.findings.map((f) => [f.file, f.title]), [['全局/待确认.md', '发现 1：报价要老板定'], ['全局/待确认.md', '发现 2：交付日期先过目']])
  assert.deepEqual(r.reports.files, ['全局/报告/周报.md'])
  const legacy = fixture(t, { ...matters, '全局/报告/待确认的发现.md': '## 发现 1：旧位置\n状态: 待确认\n' })
  const l = await scanKnowledgeBase(legacy)
  assert.deepEqual(l.findings.map((f) => f.file), ['全局/报告/待确认的发现.md'])
})
