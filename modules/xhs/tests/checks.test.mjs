// 发布前检查（外测 X3）：客户名单不限分组、带别名；名单为空时“客户名字”标没核验、整体不说能发；
// “AI”“知识库”不写死，按账号文件开头“内部用词”拦，没配不拦。示例全用虚构的哆啦设定。
// 运行（仓库根目录）：node --test modules/xhs/tests/checks.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { runChecks, verdictText, CLIENT_CATEGORY, INTERNAL_CATEGORY } from '../files/shared/xhs-check.ts'

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = join(PACK, '..', '..', 'template')
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'hono')) && '先在 template/ 里 npm install'

const draft = (body) => ({ title: '下午茶配一块铜锣烧', titles: [], cover_text: '铜锣烧的三种吃法', pages: [{ text: '铜锣烧的三种吃法' }, { text: '一' }, { text: '二' }], body, tags: ['甜点', '下午茶', '铜锣烧', '零食', '周末'] })
const BODY = '周末在空地边上分一盒铜锣烧，热一下更软，配一杯麦茶刚好。'.repeat(5)

test('客户名单为空：客户名字一项没核验，整体结论不说能发', () => {
  const r = runChecks(draft(BODY), [], [], '2026-12-06')
  const client = r.items.find((i) => i.key === 'client')
  assert.equal(client.unverified, true)
  assert.equal(client.level, 'warn')
  assert.equal(client.detail, '没核验（客户名单是空的，请自己看一遍）')
  assert.equal(r.unverified, 1)
  assert.equal(r.blocks, 0)
  assert.doesNotMatch(verdictText(r), /能发，|都过了/)
  assert.match(verdictText(r), /没核验/)
})

test('有客户名单：提到名字或别名算要改，没提到算通过', () => {
  const rules = [{ word: '野比大雄', category: CLIENT_CATEGORY, level: 'block' }, { word: '大雄', category: CLIENT_CATEGORY, level: 'block' }]
  const ok = runChecks(draft(BODY), rules, [], '2026-12-06')
  assert.equal(ok.items.find((i) => i.key === 'client').level, 'ok')
  assert.equal(ok.unverified, 0)
  assert.match(verdictText(ok), /都过了|能发/)
  const hit = runChecks(draft(`${BODY}大雄说好吃。`), rules, [], '2026-12-06')
  assert.equal(hit.items.find((i) => i.key === 'client').level, 'block')
  assert.match(verdictText(hit), /^先改/)
})

test('“AI”“知识库”不写死：没配不拦；配在某个账号上只拦这个账号的稿子', () => {
  const rules = [{ word: '大雄', category: CLIENT_CATEGORY, level: 'block' }]
  const text = `${BODY}用 AI 记进知识库里。`
  assert.equal(runChecks(draft(text), rules, [], '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend').level, 'ok', '没配不拦')
  const own = [...rules, { word: 'AI', category: INTERNAL_CATEGORY, level: 'block', account: '哆啦的口袋' }, { word: '知识库', category: INTERNAL_CATEGORY, level: 'block', account: '哆啦的口袋' }]
  const mine = runChecks(draft(text), own, [], '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend')
  assert.equal(mine.level, 'block')
  assert.deepEqual([...new Set(mine.hits.map((h) => h.word))].sort(), ['AI', '知识库'].sort())
  assert.equal(runChecks(draft(text), own, [], '2026-12-06', '静香的烘焙').items.find((i) => i.key === 'backend').level, 'ok', '别的账号不拦')
  assert.equal(runChecks(draft(`${BODY}PAID 不算。`), own, [], '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend').level, 'ok', '英文词前后接字母不算')
})

test('服务端词表：所有分组的客户和档案别名都进名单；账号文件的内部用词按账号读', { skip }, () => {
  const root = mkdtempSync(join(tmpdir(), 'wb-xhs-check-'))
  const app = join(root, '程序'), kb = join(root, '知识库')
  mkdirSync(join(kb, '客户', '野比大雄'), { recursive: true })
  writeFileSync(join(kb, '知识库档案.md'), '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 关于我 |\n')
  writeFileSync(join(kb, '客户', '野比大雄', 'README.md'), '---\n类型: 客户\n名称: 野比大雄\n别名: 大雄、眼镜同学（小学同学）\n---\n\n# 野比大雄\n')
  cpSync(TEMPLATE, app, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(app, 'node_modules'), 'junction')
  const env = { ...process.env, WORKBENCH_ROOT: kb, WORKBENCH_DB: join(root, '数据', 'workbench.db'), DEMO_TODAY: 'off', NO_COLOR: '1' }
  const run = (args) => { const r = spawnSync(process.execPath, args, { cwd: app, env, encoding: 'utf8' }); assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`); return r.stdout }
  run(['scripts/module.mjs', 'add', 'xhs', '--from', PACK, '--no-build'])
  run(['--input-type=module', '-e', `
    import assert from 'node:assert/strict'
    import { checkRules, checkDraft } from './server/modules/xhs/checks.ts'
    import { saveAccount } from './server/modules/xhs/accounts.ts'
    import { verdictText } from './shared/xhs-check.ts'
    import { run } from './server/db.ts'
    const d = (body) => ({ title: '下午茶配一块铜锣烧', titles: [], cover_text: '铜锣烧', pages: [{ text: '铜锣烧' }, { text: '一' }, { text: '二' }], body, tags: ['甜点', '下午茶', '铜锣烧', '零食', '周末'], checks: [] })
    const body = ${JSON.stringify(BODY)}
    // 一个客户都没有：没核验，不说能发
    assert.equal(checkRules().rules.filter((r) => r.category === '客户名字').length, 0)
    const empty = checkDraft(d(body), '2026-12-06')
    assert.equal(empty.items.find((i) => i.key === 'client').unverified, true)
    assert.doesNotMatch(verdictText(empty), /能发，|都过了/)
    // 不限分组：门店老茶客、零售、没分组的都算；档案里的别名也算（括号备注去掉）
    const now = '2026-12-06T09:00:00'
    run("INSERT INTO clients (id, name, segment, kb_path, created_at, updated_at) VALUES ('c_1', '野比大雄', '门店老茶客', '客户/野比大雄/README.md', :t, :t)", { t: now })
    run("INSERT INTO clients (id, name, segment, created_at, updated_at) VALUES ('c_2', '源静香', NULL, :t, :t)", { t: now })
    const words = checkRules().rules.filter((r) => r.category === '客户名字' && r.level === 'block').map((r) => r.word).sort()
    assert.deepEqual(words, ['大雄', '源静香', '眼镜同学', '野比大雄'].sort())
    assert.equal(checkDraft(d(body + '静香也来了。'.replace('静香', '源静香')), '2026-12-06').items.find((i) => i.key === 'client').level, 'block')
    assert.equal(checkDraft(d(body + '大雄说好吃。'), '2026-12-06').items.find((i) => i.key === 'client').level, 'block')
    // 内部用词：没配不拦；账号文件里配了只拦这个账号
    assert.equal(checkDraft(d(body + '用 AI 写的。'), '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend').level, 'ok')
    saveAccount({ name: '哆啦的口袋', internal: 'AI、知识库' }, '哆啦')
    saveAccount({ name: '静香的烘焙' }, '哆啦')
    assert.equal(checkDraft(d(body + '用 AI 写的。'), '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend').level, 'block')
    assert.equal(checkDraft(d(body + '用 AI 写的。'), '2026-12-06', '静香的烘焙').items.find((i) => i.key === 'backend').level, 'ok')
  `])
})

test('X3 演示稿“小公司接 AI，别一上来买年费工具”：默认（账号没配内部用词）AI、知识库、Skill、工作台、Codex 都不阻断，只提醒；文件路径、出处编号照样拦（Windows 内测 P1-3）', () => {
  const rules = [{ word: '大雄', category: CLIENT_CATEGORY, level: 'block' }]
  const d = { ...draft(`${BODY}小公司接 AI，别一上来买年费工具：先把客户和报价记进知识库，用一个 Skill 让 Codex 每天在工作台里把待办排好。`), title: '小公司接 AI，别一上来买年费工具' }
  const r = runChecks(d, rules, [], '2026-12-06', '哆啦的口袋')
  const back = r.items.find((i) => i.key === 'backend')
  assert.equal(back.level, 'warn')
  assert.equal(r.blocks, 0, verdictText(r))
  assert.deepEqual([...new Set(back.hits.map((h) => h.word))].sort(), ['Codex', 'Skill', '工作台'].sort())
  assert.match(back.detail, /提醒|看一眼/)
  // 账号配了就拦
  const own = [...rules, { word: '工作台', category: INTERNAL_CATEGORY, level: 'block', account: '哆啦的口袋' }]
  assert.equal(runChecks(d, own, [], '2026-12-06', '哆啦的口袋').items.find((i) => i.key === 'backend').level, 'block')
  // 文件路径、出处编号是真的漏了后台的东西：照样拦
  assert.equal(runChecks(draft(`${BODY}见 客户/大雄.md [K-12]`), rules, [], '2026-12-06').items.find((i) => i.key === 'backend').level, 'block')
})
