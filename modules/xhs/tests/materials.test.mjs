// 创作资料（2026-12-08）：照知识库登记的“创作资料”表读；没有表按文件开头和文件名找；老结构的库照旧位置兜底；
// 写法 Skill 只列名称和说明，勾给账号（记在账号档案开头）才写进提示词。运行（仓库根目录）：node --test modules/xhs/tests/materials.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = join(PACK, '..', '..', 'template')
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'hono')) && '先在 template/ 里 npm install'

const put = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text) }
const fm = (fields, body = '正文') => `---\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n# ${body}\n`

/** 装一份带小红书模块的程序，跑一段脚本（脚本里能 import 程序里的模块）；HOME 指到临时目录，不读本机真装的 Skill */
function withApp(prefix, buildKb, script) {
  const tmp = mkdtempSync(join(tmpdir(), prefix))
  const KB = join(tmp, '知识库'), APP = join(tmp, '程序'), HOME = join(tmp, 'home')
  mkdirSync(KB, { recursive: true }); mkdirSync(HOME, { recursive: true })
  buildKb(KB, HOME)
  cpSync(TEMPLATE, APP, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(APP, 'node_modules'), 'junction')
  const env = { ...process.env, HOME, USERPROFILE: HOME, CODEX_HOME: join(HOME, '.codex'), WORKBENCH_ROOT: KB, WORKBENCH_DB: join(tmp, '数据', 'workbench.db'), NO_COLOR: '1', DEMO_TODAY: 'off' }
  const sh = (args) => { const r = spawnSync(process.execPath, args, { cwd: APP, env, encoding: 'utf8' }); assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`); return r.stdout }
  sh(['scripts/module.mjs', 'add', 'xhs', '--from', PACK, '--no-build'])
  sh(['--input-type=module', '-e', script])
}

const NEW_KB = (KB, HOME) => {
  put(KB, 'AGENTS.md', '# 说明\n')
  put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 02-关于我 |\n| 小红书账号 | 02-关于我/小红书账号 |\n| 小红书稿件 | 13-作品 |\n| 原件 | 99-原始材料 |\n\n## 目录对应\n| 层 | 实际位置 | 说明 |\n|---|---|---|\n| 不读 | 02-关于我/不给看 | 测试 |\n')
  put(KB, '02-关于我/小红书账号/哆啦聊 AI 落地.md', fm({ 类型: '账号', 平台: '小红书', 名称: '哆啦聊 AI 落地', 定位: '讲 AI 落地实话', 写给谁看: '小老板', 人设: '一人公司', 风格: '短句', 状态: '在用' }))
  put(KB, '02-关于我/说话方式.md', fm({ 类型: '说话方式', 隐私: '私密' }))
  put(KB, '02-关于我/边界.md', fm({ 类型: '边界', 隐私: '私密' }))
  put(KB, '02-关于我/不给看/说话方式备份.md', fm({ 类型: '说话方式' }))
  put(KB, '05-方法与判断/内容改稿记录.md', fm({ 类型: '判断样本', 工作: '写内容' }))
  put(KB, '05-方法与判断/报价与接单.md', fm({ 类型: '判断样本', 工作: '报价' }))
  put(KB, '05-方法与判断/公众号写法.md', fm({ 类型: '方法', 平台: '公众号' }))
  put(KB, '13-作品/README.md', '# 作品\n')
  put(KB, '13-作品/2026-12-03 剪口播.md', fm({ 类型: '小红书稿件', 平台: '小红书' }))
  put(KB, '13-作品/2026-12-08 小公司接AI.md', fm({ 类型: '公众号稿件', 平台: '公众号' }))
  put(KB, '99-原始材料/改稿/2026-11-28-改稿.md', fm({ 类型: '原始材料' }))
  put(HOME, '.agents/skills/xhs-writer/SKILL.md', '---\nname: xhs-writer\ndescription: >\n  小红书图文写法：标题、封面大字、正文\n---\n# 正文不读\n')
  put(HOME, '.codex/skills/pdf-tool/SKILL.md', '---\nname: pdf-tool\ndescription: 处理 PDF\n---\n')
  put(HOME, '.codex/skills/.system/imagegen/SKILL.md', '---\nname: imagegen\ndescription: 内容创作配图\n---\n')
}

test('新结构、没有登记表：按开头的类型和文件名找到账号档案、说话方式、边界、改稿记录、作品样本；提示词只列这些', { skip }, () => {
  withApp('wb-xhs-mat-new-', NEW_KB, `
    import assert from 'node:assert/strict'
    import { readFileSync } from 'node:fs'
    import { join } from 'node:path'
    import { xhsRoutes } from './server/modules/xhs/routes.ts'
    import { createPiece } from './server/modules/xhs/pieces.ts'
    import { buildPrompt } from './server/modules/xhs/studio.ts'
    import { ROOT } from './server/db.ts'
    const req = async (path, method = 'GET', body) => { const r = await xhsRoutes.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }
    const p = createPiece({ title: '客户上了知识库助手，第一周没人用', status: '写稿中' }, '橙子')
    const kit = (await req('/kit?piece=' + p.id)).body.data
    const by = Object.fromEntries(kit.groups.map((g) => [g.use, g.files.map((f) => f.path)]))
    assert.equal(kit.registered, false)
    assert.equal(kit.account.name, '哆啦聊 AI 落地', '只登记了一个账号就用它')
    assert.deepEqual(by['人设与定位'], ['02-关于我/小红书账号/哆啦聊 AI 落地.md'])
    assert.deepEqual(by['风格与口吻'], ['02-关于我/说话方式.md'], '“不读”文件夹里的不列')
    assert.deepEqual(by['不能碰的'], ['02-关于我/边界.md'])
    assert.deepEqual(by['写法'], ['05-方法与判断/内容改稿记录.md'], '报价的判断样本、写明公众号的不算')
    assert.deepEqual(by['样本'], ['13-作品/2026-12-03 剪口播.md'], '公众号稿件和 README 不算')
    assert.deepEqual(by['产品事实'], [])
    assert.match(kit.groups.find((g) => g.use === '产品事实').say, /登记成我小红书的产品事实/)
    assert.deepEqual(kit.skills, [], '没勾写法 Skill')
    const prompt = buildPrompt(p.id, '直接写一版')
    for (const f of ['02-关于我/说话方式.md', '02-关于我/边界.md', '05-方法与判断/内容改稿记录.md', '13-作品/2026-12-03 剪口播.md', '02-关于我/小红书账号/哆啦聊 AI 落地.md']) assert.ok(prompt.includes(f), f)
    for (const old of ['03-生意/品牌与口吻.md', '11-内容与作品', 'xhs-creator', '05-方法与判断/小红书内容']) assert.ok(!prompt.includes(old), '不再列不存在的旧路径：' + old)
    assert.match(prompt, /- 产品事实：还没有/)
    assert.match(prompt, /【账号】哆啦聊 AI 落地｜定位：讲 AI 落地实话/)
    assert.match(prompt, /参考了：/, '回复里的“参考了”照旧要')

    // 写法 Skill：只列和小红书 / 内容创作有关的，隐藏文件夹（Codex 自带的 .system）不列
    const choices = (await req('/skills')).body.data
    assert.deepEqual(choices.list.map((s) => [s.name, s.description]), [['xhs-writer', '小红书图文写法：标题、封面大字、正文']])
    assert.equal((await req('/accounts/' + encodeURIComponent('哆啦聊 AI 落地') + '/skills', 'PUT', { skills: ['pdf-tool'] })).status, 400, '不在清单里的不收')
    assert.equal((await req('/accounts/' + encodeURIComponent('没有这个号') + '/skills', 'PUT', { skills: [] })).status, 400)
    assert.equal((await req('/accounts/' + encodeURIComponent('哆啦聊 AI 落地') + '/skills', 'PUT', { skills: ['xhs-writer'] })).status, 200)
    const file = readFileSync(join(ROOT, '02-关于我/小红书账号/哆啦聊 AI 落地.md'), 'utf8')
    assert.match(file, /写法技能:\\n  - "xhs-writer"\\n---/)
    assert.match(file, /定位: 讲 AI 落地实话/, '别的项不动')
    const withSkill = buildPrompt(p.id, '直接写一版')
    assert.match(withSkill, /写法按本机的 「xhs-writer」Skill（~\\/\\.agents\\/skills\\/xhs-writer\\/SKILL\\.md/)
    assert.match(withSkill, /事实和人设以下面的知识库资料为准/)
    assert.deepEqual((await req('/kit?piece=' + p.id)).body.data.skills.map((s) => s.name), ['xhs-writer'])
    // 取消勾选：写成空的，提示词不再提 Skill
    assert.equal((await req('/accounts/' + encodeURIComponent('哆啦聊 AI 落地') + '/skills', 'PUT', { skills: [] })).status, 200)
    assert.ok(!buildPrompt(p.id, '再写').includes('写法按本机'))
  `)
})

test('有登记表：只照“创作资料”表读，按“用于”分账号，文件夹展开，短双链补全；用户自己的用途也分组', { skip }, () => {
  withApp('wb-xhs-mat-reg-', (KB, HOME) => {
    NEW_KB(KB, HOME)
    put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 02-关于我 |\n| 小红书账号 | 02-关于我/小红书账号 |\n| 小红书稿件 | 13-作品 |\n\n## 创作资料\n| 用途 | 文件或文件夹 | 用于 | 确认 |\n|---|---|---|---|\n| 写法 | [[内容改稿记录]] | 小红书 | 已确认 |\n| 风格与口吻 | `02-关于我/说话方式.md` |  | 待确认 |\n| 样本 | 13-作品 | 哆啦聊 AI 落地 | 已确认 |\n| 写法 | 05-方法与判断/公众号写法.md | 公众号 | 已确认 |\n| 开头套路 | 05-方法与判断/报价与接单.md | 小红书 | 已确认 |\n| 写法 | 不存在的文件.md |  | 已确认 |\n')
  }, `
    import assert from 'node:assert/strict'
    import { creationMaterials, materialsPrompt } from './server/modules/xhs/materials.ts'
    const m = creationMaterials('哆啦聊 AI 落地')
    const by = Object.fromEntries(m.groups.map((g) => [g.use, g.files]))
    assert.equal(m.registered, true)
    assert.deepEqual(by['写法'].map((f) => f.path), ['05-方法与判断/内容改稿记录.md'], '用于公众号的不算；不存在的跳过')
    assert.deepEqual(by['风格与口吻'], [{ path: '02-关于我/说话方式.md', source: '登记', confirm: '待确认' }])
    assert.deepEqual(by['样本'].map((f) => f.path), ['13-作品/2026-12-08 小公司接AI.md', '13-作品/2026-12-03 剪口播.md'], '登记的文件夹按登记的展开（新的在前）')
    assert.deepEqual(by['开头套路'].map((f) => f.path), ['05-方法与判断/报价与接单.md'], '自己的叫法照样分组')
    assert.deepEqual(by['不能碰的'], [], '有表就只照表，不再自动找边界')
    assert.deepEqual(by['人设与定位'].map((f) => f.source), ['账号档案'])
    assert.match(materialsPrompt(m), /- 开头套路：05-方法与判断\\/报价与接单\\.md/)
    // 换一个账号：只用于哆啦聊 AI 落地的样本不给它
    const other = creationMaterials(null)
    assert.equal(other.account?.name, '哆啦聊 AI 落地', '只有一个账号')
  `)
})

test('老结构的库（03-生意/品牌与口吻.md 那套）：旧位置照旧找到，默认用库里自带的 xhs-creator', { skip }, () => {
  withApp('wb-xhs-mat-old-', (KB) => {
    put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 01-关于我 |\n')
    put(KB, '03-生意/品牌与口吻.md', '# 品牌与口吻\n')
    put(KB, '11-内容与作品/小红书账号定位.md', '# 定位\n')
    put(KB, '11-内容与作品/作品索引.md', '# 索引\n')
    put(KB, '11-内容与作品/规律/投流只放大不救选题.md', '# 规律\n')
    put(KB, '05-方法与判断/小红书内容/README.md', '# 写法卡\n')
    put(KB, '05-方法与判断/小红书内容/场景开头.md', '# 卡\n')
    put(KB, '03-生意/产品与服务/零售商品清单.md', '# 清单\n')
    put(KB, '06-项目/秋冬新品围炉白茶上市.md', '# 新品\n')
    put(KB, '.agents/skills/xhs-creator/SKILL.md', '---\nname: xhs-creator\ndescription: 小红书创作\n---\n')
  }, `
    import assert from 'node:assert/strict'
    import { aiKit } from './server/modules/xhs/center.ts'
    import { createPiece } from './server/modules/xhs/pieces.ts'
    import { buildPrompt } from './server/modules/xhs/studio.ts'
    const kit = aiKit(null)
    const all = kit.groups.flatMap((g) => g.files.map((f) => f.path)).sort()
    assert.deepEqual(all, ['03-生意/产品与服务/零售商品清单.md', '03-生意/品牌与口吻.md', '05-方法与判断/小红书内容/README.md', '05-方法与判断/小红书内容/场景开头.md', '06-项目/秋冬新品围炉白茶上市.md', '11-内容与作品/作品索引.md', '11-内容与作品/小红书账号定位.md', '11-内容与作品/规律/投流只放大不救选题.md'].sort())
    assert.equal(kit.legacy_skill, '.agents/skills/xhs-creator/SKILL.md')
    const p = createPiece({ title: '围炉煮白茶', status: '写稿中' }, '阿柚')
    const prompt = buildPrompt(p.id, '直接写一版')
    assert.match(prompt, /「xhs-creator」Skill/)
    for (const f of ['03-生意/品牌与口吻.md', '11-内容与作品/小红书账号定位.md', '05-方法与判断/小红书内容/场景开头.md', '03-生意/产品与服务/零售商品清单.md']) assert.ok(prompt.includes(f), f)
  `)
})

// 两种提示（2026-12-08）：有登记表时，兜底规则认得出、表里没有的文件提示出来（点“不用”的不再提示，登记表不动）；
// 账号档案 / 说话方式“更新”之后改稿记录又积了够多条，提示更新写法；读不到日期不提示。
const HINT_KB = (KB, HOME) => {
  NEW_KB(KB, HOME)
  put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 02-关于我 |\n| 小红书账号 | 02-关于我/小红书账号 |\n| 小红书稿件 | 13-作品 |\n| 原件 | 99-原始材料 |\n\n## 创作资料\n| 用途 | 文件或文件夹 | 用于 | 确认 |\n|---|---|---|---|\n| 风格与口吻 | 02-关于我/说话方式.md | 小红书 | 已确认 |\n| 写法 | 05-方法与判断/内容改稿记录.md | 小红书 | 已确认 |\n\n## 目录对应\n| 层 | 实际位置 | 说明 |\n|---|---|---|\n| 不读 | 02-关于我/不给看 | 测试 |\n')
  put(KB, '02-关于我/说话方式.md', fm({ 类型: '说话方式', 更新: '2026-12-01' }, '说话方式\n\n- 不用“赋能、抓手、闭环”这类词。\n- 句子短。'))
  put(KB, '02-关于我/边界.md', fm({ 类型: '边界' }, '边界\n\n- 不说：包过、保证见效。'))
  const edits = ['2026-11-20', '2026-11-28', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'].map((d, i) => `## 改稿 ${i + 1}｜${d}｜开头太虚\n\n改成先说结果。\n`).join('\n')
  put(KB, '05-方法与判断/内容改稿记录.md', `${fm({ 类型: '判断样本', 工作: '写内容' }, '内容改稿记录')}\n${edits}`)
}

test('有登记表：发现没登记的候选文件（点“不用”不再提示，登记表不动）；改稿记录积了 5 条以上提示更新写法', { skip }, () => {
  withApp('wb-xhs-mat-hint-', HINT_KB, `
    import assert from 'node:assert/strict'
    import { readFileSync } from 'node:fs'
    import { join } from 'node:path'
    import { xhsRoutes } from './server/modules/xhs/routes.ts'
    import { ROOT } from './server/db.ts'
    const req = async (path, method = 'GET', body) => { const r = await xhsRoutes.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }
    const before = readFileSync(join(ROOT, '知识库档案.md'), 'utf8')
    let kit = (await req('/kit')).body.data
    assert.equal(kit.registered, true)
    assert.deepEqual(kit.candidates.map((c) => c.path).sort(), ['02-关于我/边界.md', '13-作品/2026-12-03 剪口播.md'], '登记过的、不读的、别的平台的都不算候选')
    assert.equal(kit.candidates.find((c) => c.path === '02-关于我/边界.md').use, '不能碰的')
    assert.deepEqual(kit.stale, { count: 5, since: '2026-12-01', records: ['05-方法与判断/内容改稿记录.md'] })
    assert.equal(kit.helper, null, '没装个人助理：对 Codex 说')
    assert.equal((await req('/materials/dismiss', 'POST', { path: '' })).status, 400)
    assert.equal((await req('/materials/dismiss', 'POST', { path: '02-关于我/边界.md' })).status, 200)
    kit = (await req('/kit')).body.data
    assert.deepEqual(kit.candidates.map((c) => c.path), ['13-作品/2026-12-03 剪口播.md'])
    assert.equal(readFileSync(join(ROOT, '知识库档案.md'), 'utf8'), before, '工作台不写登记表')
  `)
})

test('改稿记录读不到“更新”日期就不提示，不猜；没有登记表时不提示候选', { skip }, () => {
  withApp('wb-xhs-mat-nostale-', (KB, HOME) => { HINT_KB(KB, HOME); put(KB, '02-关于我/说话方式.md', fm({ 类型: '说话方式' })); put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 小红书账号 | 02-关于我/小红书账号 |\n') }, `
    import assert from 'node:assert/strict'
    import { xhsRoutes } from './server/modules/xhs/routes.ts'
    const kit = (await (await xhsRoutes.request('/kit')).json()).data
    assert.equal(kit.registered, false)
    assert.deepEqual(kit.candidates, [])
    assert.equal(kit.stale, null)
  `)
})

test('发布前检查用写稿同一套找法：新结构的库读得到说话方式、边界里“不用……”的词和账号档案“不碰”的引号词', { skip }, () => {
  withApp('wb-xhs-mat-check-', (KB, HOME) => {
    HINT_KB(KB, HOME)
    put(KB, '知识库档案.md', '## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 小红书账号 | 02-关于我/小红书账号 |\n| 原件 | 99-原始材料 |\n')
    put(KB, '02-关于我/小红书账号/哆啦聊 AI 落地.md', fm({ 类型: '账号', 平台: '小红书', 名称: '哆啦聊 AI 落地', 不碰: '真实客户名、编造的实测数据；“全攻略、看这一篇就够了”这类词', 状态: '在用' }))
  }, `
    import assert from 'node:assert/strict'
    import { checkRules, banWords } from './server/modules/xhs/checks.ts'
    import { editDates } from './server/modules/xhs/materials.ts'
    assert.deepEqual(editDates('## 改稿 1｜2026-12-05｜开头\\n## 2026-12-06 标题\\n## 已确认的写法（哆啦 2026-12-09 语音里确认）\\n### 改稿 2 | 2026-12-07 | x'), ['2026-12-05', '2026-12-06', '2026-12-07'])
    assert.deepEqual(banWords('- 不用“赋能、抓手、闭环”，也不用“浪潮”。\\n2. 不用：全力以赴、打造。\\n- 不用太长。'), ['赋能', '抓手', '闭环', '浪潮', '全力以赴', '打造'])
    const { rules, sources } = checkRules()
    const by = Object.fromEntries(rules.map((r) => [r.word, r]))
    assert.equal(by['赋能'].level, 'warn', '风格与口吻里的词算提醒')
    assert.equal(by['包过'].level, 'block', '不能碰的里的词算红线')
    assert.equal(by['保证见效'].level, 'block')
    assert.equal(by['全攻略'].account, '哆啦聊 AI 落地', '账号不碰只查这个账号')
    assert.ok(!by['真实客户名'], '没加引号的不当词')
    assert.ok(sources.some((s) => s.path === '02-关于我/说话方式.md'), JSON.stringify(sources))
    assert.ok(sources.some((s) => s.path === '02-关于我/边界.md'))
  `)
})
