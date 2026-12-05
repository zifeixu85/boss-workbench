// 确认页推荐初稿（scripts/confirm_ui/draft.mjs）和示例库认法（kb_scan 的演示日期）。样例都在临时目录，不碰真实知识库。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { draft, merge } from '../confirm_ui/draft.mjs'
import { scanKnowledgeBase } from '../kb_scan.mjs'

const DRAFT = fileURLToPath(new URL('../confirm_ui/draft.mjs', import.meta.url))
const SERVER = fileURLToPath(new URL('../confirm_ui/server.mjs', import.meta.url))
const note = (meta, body = '') => `---\n${Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`
const PROFILE = '# 知识库档案\n\n## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 全局 |\n| 助理 | 全局/助理 |\n\n## 我关注的\n\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\n|---|---|---|---|---|---|---|\n| 客户 | 工作/客户 | 待确认 |  |  |  | 方案中=未开始 |\n| 项目 | 工作 | 待确认 | 店面续租/README.md；大促/README.md |  |  | 在谈=未开始 |\n'
/** 手册写法、做过升级检查的库（像哆啦那样）：没建报告和收件箱文件夹，也没有待办和日程 */
const handbook = {
  '知识库档案.md': PROFILE,
  'AGENTS.md': '# 入口\n\n先读 README。\n',
  'README.md': '# 知识库\n',
  '全局/关于我.md': '# 关于我\n',
  '全局/助理/总助-柳晴/IDENTITY.md': '# 柳晴\n',
  '工作/客户/远山科技/README.md': note({ 类型: '客户', 名称: '远山科技', 状态: '方案中', 更新: '"2026-12-09"' }),
  '工作/店面续租/README.md': note({ 类型: '项目', 名称: '店面续租', 状态: '在谈', 更新: '"2026-12-09"' }, '# 店面续租\n\n## 当前情况\n- 截至日期：2026-12-09\n\n## 下一步\n芳芳12月10日收齐材料，哆啦谈条件。\n'),
  '工作/大促/README.md': note({ 类型: '项目', 名称: '大促', 状态: '进行中' }, '# 大促\n\n## 下一步\n- 阿杰交备货表\n'),
}
function kb(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'wb-draft-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [rel, text] of Object.entries(files)) { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text) }
  return root
}
const mod = (rec, id) => rec.modules.find((m) => m.id === id)

// 没开总助、没有事项表的库（外测 B5 之后：开过总助或有当前事项表的，待办与日程默认勾上，见文末）
const noChief = Object.fromEntries(Object.entries(handbook).map(([k, v]) => [k.replace('总助-柳晴', '内容-柳晴'), v]))
test('没有待办和日程：待办与日程可选、不勾；我的助理必选（带上助理的名字和本机读什么的小字）；今日、项目、收件箱、知识库必选', async (t) => {
  const rec = await draft(kb(t, noChief), { today: '2026-12-01' })
  assert.deepEqual([mod(rec, 'tasks').status, mod(rec, 'tasks').selected, mod(rec, 'tasks').locked], ['optional', false, false])
  assert.match(mod(rec, 'tasks').why, /以后想在工作台里记待办/)
  const pa = mod(rec, 'pa')
  assert.deepEqual([pa.name, pa.selected, pa.locked], ['我的助理', true, true])
  assert.match(pa.why, /柳晴/)
  assert.match(pa.note, /不存对话正文，不上传/)
  for (const id of ['today', 'projects', 'inbox', 'kb']) assert.equal(mod(rec, id).locked, true, id)
  assert.equal(mod(rec, 'clients').selected, false, '只有 1 位客户：可选，不勾')
  assert.equal(rec.theme, 'jade')
  assert.equal(rec.themes, undefined, '配色不用写颜色')
  const proj = mod(rec, 'projects').preview.items
  assert.equal(proj.find((p) => p.name === '店面续租').next, '芳芳12月10日收齐材料，哆啦谈条件。')
  assert.equal(proj.find((p) => p.name === '大促').at, 1)
})

test('有待办：待办与日程推荐、勾上，但不锁', async (t) => {
  const root = kb(t, { ...handbook, '工作/近期要事.md': note({ 类型: '待办' }, '- [ ] 回访远山\n- [ ] 交备货表\n') })
  const scan = await scanKnowledgeBase(root)
  assert.ok(scan.todos.open > 0, JSON.stringify(scan.todos))
  const rec = await draft(root, { today: '2026-12-01' })
  assert.deepEqual([mod(rec, 'tasks').status, mod(rec, 'tasks').selected, mod(rec, 'tasks').locked], ['recommended', true, false])
  assert.match(mod(rec, 'tasks').why, /2 件没做完的事/)
})

test('“我注意到的”：登记好了只差文件夹，说“建报告”“建收件箱”，不让再做升级检查；非示例库里的未来日期用一句人话提', async (t) => {
  const rec = await draft(kb(t, handbook), { today: '2026-12-01' })
  const text = rec.notes.map((n) => n.text).join('\n')
  assert.match(text, /“建报告”/)
  assert.match(text, /“建收件箱”/)
  assert.match(text, /或者再说一次“检查一下我的知识库”，它会帮你建好/)
  assert.doesNotMatch(text, /只建一个空文件夹|90-日志与报告|00-收件箱/)
  const dates = rec.notes.find((n) => n.id === 'dates')
  assert.ok(dates, '非示例库的未来日期要提')
  assert.match(dates.text, /在今天（12\/1）之后/)
  assert.ok(rec.notes.length <= 3)
})

test('示例库：AGENTS.md 或 README 里写了“演示日期”就认得出（手册写法升级后档案里没有“示例: 是”）；按演示日期算今天，不当成异常', async (t) => {
  for (const [file, line] of [['AGENTS.md', '> 演示日期：2026-12-09。这份示例里的“今天”按这一天算。\n'], ['README.md', '演示日期: 2026-12-9\n']]) {
    const root = kb(t, { ...handbook, [file]: `# 入口\n\n${line}` })
    const scan = await scanKnowledgeBase(root)
    assert.equal(scan.sample, true, file)
    assert.equal(scan.demo_date, '2026-12-09', file)
    assert.equal(scan.sample_from, file)
    const rec = await draft(root, { today: '2026-12-01' })
    assert.ok(!rec.notes.some((n) => n.id === 'dates'), '示例库的日期不当成异常')
    assert.match(rec.notes.find((n) => n.id === 'sample').text, /示例库.*演示日期 12 月 9 日/)
    assert.match(mod(rec, 'today').preview.date, /^12 月 9 日/)
  }
  // 档案开头写“示例: 是”“演示日期: 2026-12-09”（boss-kb 的标准写法）照样认
  const std = await scanKnowledgeBase(kb(t, { ...handbook, '知识库档案.md': `---\n示例: 是\n演示日期: 2026-12-09\n---\n${PROFILE}` }))
  assert.deepEqual([std.sample, std.demo_date, std.sample_from], [true, '2026-12-09', '知识库档案.md'])
  // 正文里只是提到某个日期，不算示例库
  const plain = await scanKnowledgeBase(kb(t, { ...handbook, 'AGENTS.md': '2026-12-09 开会\n' }))
  assert.equal(plain.sample, false)
})

test('补复述：--with 只写 boss、profile（可选 wants、theme、某个模块的 why），锁不锁改不了；勾了但模块没勾的“最想先看到”先不勾', async (t) => {
  const base = await draft(kb(t, noChief), { today: '2026-12-01' })
  const rec = merge(base, {
    boss: { call: '哆啦', business: '哆啦 AI 工作室' },
    profile: [{ id: 'who', title: '你是谁、做什么', text: '哆啦，一人公司，给中小企业做 AI 落地。', sources: ['全局/关于我.md'] }],
    wants: [{ id: 'todo', label: '今天要做的事和日程', selected: true, module: 'tasks' }, { id: 'p', label: '项目推进到哪了', selected: true, module: 'projects' }],
    theme: 'vintage-paper',
    modules: { pa: { locked: false, why: '看柳晴在做什么' } },
  })
  assert.equal(rec.boss.call, '哆啦')
  assert.equal(mod(rec, 'pa').locked, true)
  assert.equal(mod(rec, 'pa').why, '看柳晴在做什么')
  assert.equal(rec.wants[0].selected, false)
  assert.equal(rec.wants[1].selected, true)
  assert.equal(mod(rec, 'today').preview.greeting, '早上好，哆啦')
  assert.equal(rec._draft, undefined)
})

test('命令行：初稿缺称呼和复述时确认页不让开；补上以后能开、能关', (t) => {
  const root = kb(t, handbook)
  const out = mkdtempSync(join(tmpdir(), 'wb-draft-out-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const r1 = spawnSync(process.execPath, [DRAFT, root, '--out', out, '--today', '2026-12-01'], { encoding: 'utf8' })
  assert.equal(r1.status, 0, r1.stderr)
  assert.match(r1.stdout, /还要补：boss\.call、profile/)
  const s1 = spawnSync(process.execPath, [SERVER, out, '--daemon', '--no-open', '--port', '47760'], { encoding: 'utf8', timeout: 20000 })
  assert.equal(s1.status, 1)
  const withFile = join(out, '复述.json')
  writeFileSync(withFile, JSON.stringify({ boss: { call: '哆啦', business: '哆啦 AI 工作室' }, profile: [{ id: 'who', title: '你是谁', text: '哆啦', sources: [] }] }))
  const r2 = spawnSync(process.execPath, [DRAFT, root, '--out', out, '--today', '2026-12-01', '--with', withFile], { encoding: 'utf8' })
  assert.equal(r2.status, 0, r2.stderr)
  assert.doesNotMatch(r2.stdout, /还要补/)
  try {
    const s2 = spawnSync(process.execPath, [SERVER, out, '--daemon', '--no-open', '--port', '47760'], { encoding: 'utf8', timeout: 20000 })
    assert.equal(s2.status, 0, s2.stderr)
    assert.equal(JSON.parse(readFileSync(join(out, 'recommendations.json'), 'utf8')).boss.call, '哆啦')
  } finally { spawnSync(process.execPath, [SERVER, out, '--shutdown'], { encoding: 'utf8' }) }
})

// ── 2026-12-06 外测 B5：示例库默认没勾“待办与日程”。有“全局/当前事项.md”这类事项表，或已经开过总助，就默认勾上
test('有当前事项表：kb_scan 读出件数，待办与日程推荐、勾上，预览列事项名', async (t) => {
  const root = kb(t, { ...noChief, '全局/当前事项.md': '# 当前事项\n\n只做导航。\n\n- [远山科技-二期客服助手](../工作/客户项目/远山科技-二期客服助手/README.md)\n- [铜锣烧新品](../工作/铜锣烧新品/README.md)\n- [x] 已经收尾的不算\n' })
  const scan = await scanKnowledgeBase(root)
  assert.deepEqual([scan.items.files, scan.items.count], [['全局/当前事项.md'], 2])
  assert.deepEqual(scan.items.samples, ['远山科技-二期客服助手', '铜锣烧新品'])
  const rec = await draft(root, { today: '2026-12-09' })
  assert.deepEqual([mod(rec, 'tasks').status, mod(rec, 'tasks').selected, mod(rec, 'tasks').locked], ['recommended', true, false])
  assert.match(mod(rec, 'tasks').why, /2 件在办的事/)
  assert.deepEqual(mod(rec, 'tasks').preview.todos.map((x) => x.title), ['远山科技-二期客服助手', '铜锣烧新品'])
})

test('事项表用表格写：表头不算一件；已经开过总助、没有事项表也默认勾上', async (t) => {
  const root = kb(t, { ...noChief, '全局/当前事项.md': '# 当前事项\n\n| 事项 | 状态 |\n|---|---|\n| 铜锣烧新品 | 进行中 |\n| 竹蜻蜓维修 | 在谈 |\n' })
  assert.equal((await scanKnowledgeBase(root)).items.count, 2)
  const chief = await draft(kb(t, handbook), { today: '2026-12-09' })
  assert.deepEqual([mod(chief, 'tasks').status, mod(chief, 'tasks').selected], ['recommended', true])
  assert.match(mod(chief, 'tasks').why, /总助柳晴/)
})
