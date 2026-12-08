// 公众号写作模块包的整体测试：只装它、和小红书一起装、拿掉再装；命令行、Codex 白名单、网页接口（存稿出版本、恢复、换排版、改状态）、
// 知识库里的账号和稿件文件。示例内容用虚构的“哆啦”设定。用这个仓库的 template/（要先 npm install）。
// 运行（仓库根目录）：node --test modules/gzh/tests/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = resolve(PACK, '..', '..')
const TEMPLATE = join(REPO, 'template')
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'hono')) && `先在 template/ 里 npm install（${TEMPLATE}）`
const ASSISTANT = '橙子'
const ACCOUNT = '哆啦聊 AI 落地'
const TITLE = '小公司接 AI，先别急着买工具'

/** 知识库登记：关于我放哪；works 为真时再登记公众号稿件放哪 */
const registration = (works) => `## 位置\n\n| 是什么 | 在哪 |\n|---|---|\n| 关于我 | 关于我 |\n${works ? '| 公众号稿件 | 生意/公众号稿件 |\n' : ''}`

function bench(name, { works = true } = {}) {
  const tmp = mkdtempSync(join(os.tmpdir(), `wb-gzh-${name}-`))
  const KB = join(tmp, '知识库 测试')
  const APP = join(KB, '工作台', '程序')
  const DB = join(KB, '工作台', '数据', 'workbench.db')
  const env = { ...process.env, WORKBENCH_ROOT: KB, WORKBENCH_DB: DB, NO_COLOR: '1', BOSS_WORKBENCH_SKILL: '', BOSS_WORKBENCH_MODULES: '', HOME: tmp }
  delete env.DEMO_TODAY
  const sh = (cmd, args, cwd = APP) => { const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` } }
  const node = (...args) => sh(process.execPath, args)
  const cli = (...args) => node('server/cli.ts', ...args)
  const json = (...args) => { const r = cli(...args, '--json'); assert.equal(r.code, 0, r.out); return JSON.parse(r.out) }
  const db = (fn) => { const d = new DatabaseSync(DB); try { return fn(d) } finally { d.close() } }
  const count = (t) => db((d) => d.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n)
  const last = (out) => JSON.parse(out.trim().split('\n').pop())
  const typecheck = () => {
    const web = sh(join(APP, 'node_modules', '.bin', 'tsc'), ['-b'])
    assert.equal(web.code, 0, `网页类型检查：${web.out}`)
    const pkg = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8'))
    const server = sh(join(APP, 'node_modules', '.bin', 'tsc'), pkg.scripts['check:server'].replace(/^tsc /, '').split(' '))
    assert.equal(server.code, 0, `服务端类型检查：${server.out}`)
  }
  mkdirSync(APP, { recursive: true })
  cpSync(TEMPLATE, APP, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(APP, 'node_modules'), 'junction')
  assert.equal(node('server/seed/index.ts', '--demo', '--reset').code, 0)
  mkdirSync(join(KB, '关于我'), { recursive: true })
  writeFileSync(join(KB, '知识库档案.md'), registration(works))
  return { tmp, KB, APP, DB, sh, node, cli, json, db, count, last, typecheck }
}
const add = (b, id, from) => { const r = b.node('scripts/module.mjs', 'add', id, '--from', from, '--no-build'); assert.equal(r.code, 0, r.out); return r }
/** 网页接口：直接调模块的 Hono 应用（和挂在 /api/m/gzh/ 下的同一份） */
const web = (b, calls) => b.last(b.node('-e', `import('./server/modules/gzh/routes.ts').then(async ({ gzhRoutes }) => {
  const out = []
  for (const [method, path, body] of ${JSON.stringify(calls)}) {
    const res = await gzhRoutes.request(path, body === undefined ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    out.push(await res.json())
  }
  console.log(JSON.stringify(out))
})`).out)

test('只装公众号：菜单、命令、Codex 白名单都在；选题 → 存稿第 1 版 → 改稿第 2 版 → 恢复第 1 版成第 3 版 → 换排版 → 定稿 → 标记已发布', { skip }, () => {
  const b = bench('alone')
  assert.equal(b.db((d) => d.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'gzh%'").get().n), 0)
  const r = add(b, 'gzh', PACK)
  assert.match(r.out, /装好了：公众号写作 0\.2\.0/)
  assert.equal(b.cli('settings-set', '--owner', '哆啦', '--business', '哆啦 AI 工作室').code, 0)
  assert.match(b.cli('modules').out, /开着 {2}公众号写作（gzh）/)

  // 账号登记在知识库（写之前老板点过头）；位置表登记了公众号稿件放哪
  const acc = b.json('gzh-account-save', '--name', ACCOUNT, '--positioning', '给小公司老板讲 AI 怎么落地', '--audience', '20 人以下公司的老板', '--avoid', '吹牛、点名同行', '--author', '哆啦', '--theme', 'business-blue', '--by', ASSISTANT)
  assert.equal(acc.created, true)
  assert.match(readFileSync(join(b.KB, acc.path), 'utf8'), /平台: 公众号[\s\S]*作者署名: "哆啦"[\s\S]*默认排版: "business-blue"/)
  assert.deepEqual(b.json('gzh-accounts').accounts.map((a) => [a.name, a.author, a.theme, a.avoid]), [[ACCOUNT, '哆啦', 'business-blue', ['吹牛', '点名同行']]])

  // 助理：记选题（同名不重复）→ 存稿
  const topic = b.json('gzh-topic-add', '--title', TITLE, '--angle', '先算账再买工具', '--by', ASSISTANT)
  assert.equal(topic.existed, false)
  assert.equal(topic.account, ACCOUNT, '只有一个账号时自动挂上')
  assert.equal(b.json('gzh-topic-add', '--title', TITLE, '--by', ASSISTANT).id, topic.id)
  const id = topic.id
  const saved = b.json('gzh-draft-save', '--id', id, '--by', ASSISTANT, '--draft', JSON.stringify({ title: TITLE, digest: '先把一件事算清楚', body: '开头一段。\n\n## 一、先算账\n\n**算清楚**再买。', sources: ['生意/哆啦/案例.md'] }))
  assert.equal(saved.version, 1)
  assert.ok(!('draft' in saved) && !('body' in saved), '只回标题、第几版和打开方式，正文不回')
  assert.match(saved.kb, /^生意\/公众号稿件\/.+\.md$/)
  const kbText = readFileSync(join(b.KB, saved.kb), 'utf8')
  assert.match(kbText, /类型: 公众号稿件[\s\S]*状态: 草稿[\s\S]*写的人: 橙子[\s\S]*工作台: gzh-article:/)
  assert.match(kbText, /作者：哆啦/, '作者沿用账号的作者署名')
  const list = b.json('gzh-articles', '--by', ASSISTANT)
  assert.deepEqual(list.map((a) => [a.id, a.status, a.version, a.people]), [[id, '写稿中', 1, [ASSISTANT]]])
  assert.equal(b.json('gzh-article', '--id', id).style.theme, 'business-blue', '新文章用账号的默认排版')

  // 网页：改稿出第 2 版、和上一版一样不另存、恢复第 1 版出第 3 版、换排版、定稿、标记已发布
  const [detail, v2, same, restored, style, versions, bad, fin, pub, badUrl] = web(b, [
    ['GET', `/articles/${id}`],
    ['POST', `/articles/${id}/versions`, { draft: { body: '开头一段，改过。\n\n## 一、先算账\n\n**算清楚**再买。' } }],
    ['POST', `/articles/${id}/versions`, { draft: { body: '开头一段，改过。\n\n## 一、先算账\n\n**算清楚**再买。' } }],
    ['POST', `/articles/${id}/restore`, { version: 1 }],
    ['PUT', `/articles/${id}/style`, { style: { theme: 'moyu-green', palette: 'vermilion', topCard: 'magazine', evil: '<script>' } }],
    ['GET', `/articles/${id}/versions`],
    ['POST', `/articles/${id}/status`, { action: 'publish' }],
    ['POST', `/articles/${id}/status`, { action: 'finalize' }],
    ['POST', `/articles/${id}/status`, { action: 'publish', published_on: '2026-12-09', published_url: 'https://mp.weixin.qq.com/s/demo' }],
    ['POST', `/articles/${id}/status`, { action: 'unpublish' }],
  ])
  assert.equal(detail.data.latest.version, 1)
  assert.equal(detail.data.styleName, '商务蓝图')
  assert.deepEqual([v2.data, same.data, restored.data], [{ version: 2, unchanged: false }, { version: 2, unchanged: true }, { version: 3, unchanged: false }])
  assert.deepEqual(style.data, { theme: 'moyu-green', palette: 'vermilion', topCard: 'magazine' }, '不认识的设置丢掉')
  assert.deepEqual(versions.data.map((v) => [v.version, v.origin, v.by]), [[3, '恢复旧版', '哆啦'], [2, '网页修改', '哆啦'], [1, '助理写稿', ASSISTANT]])
  assert.equal(versions.data[0].draft.body, versions.data[2].draft.body, '恢复的就是第 1 版的内容')
  assert.equal(bad.ok, false, '没定稿不能标记发布')
  assert.deepEqual([fin.data.status, pub.data.status], ['定稿', '已发布'])
  assert.match(readFileSync(join(b.KB, saved.kb), 'utf8'), /状态: 已发布[\s\S]*发布日期: 2026-12-09[\s\S]*版本: 3/, '定稿、发布时知识库里那份跟着更新（先备份）')
  assert.equal(badUrl.data.status, '定稿')
  const [badLink] = web(b, [['POST', `/articles/${id}/status`, { action: 'publish', published_url: 'https://example.com/x' }]])
  assert.match(badLink.error, /mp\.weixin\.qq\.com/)
  assert.ok(readdirSync(join(b.KB, '工作台', '数据', '备份', '知识库')).some((f) => f.endsWith('.md')), '改知识库文件前备份了')

  // 助理的命令不改定稿、发布、放弃；状态只能网页上点
  assert.match(b.cli('gzh-status-set', '--id', id).out, /没有「gzh-status-set」这个命令/)

  // 图：命令放封面（AI 生成）和正文插图；网页能取图；别的文件不收
  const png = join(b.tmp, '封面.png')
  writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
  const img = b.json('gzh-image-add', '--id', id, '--file', png, '--origin', '生成', '--by', ASSISTANT)
  assert.equal(img.where, '封面')
  const inBody = b.json('gzh-image-add', '--id', id, '--file', png, '--origin', '实拍', '--to', 'body', '--alt', '门店')
  assert.equal(inBody.version, img.version + 1)
  const art = b.json('gzh-article', '--id', id)
  assert.equal(art.draft.cover, `asset:${img.asset}`)
  assert.match(art.draft.body, new RegExp(`!\\[门店\\]\\(asset:${inBody.asset}\\)`))
  const txt = join(b.tmp, 'x.txt'); writeFileSync(txt, 'x')
  assert.match(b.cli('gzh-image-add', '--id', id, '--file', txt, '--origin', '实拍').out, /只收图片/)
  assert.match(b.cli('gzh-image-add', '--id', id, '--file', png).out, /生成 或 实拍/)
  const [file, gen, upload] = b.last(b.node('-e', `import('./server/modules/gzh/routes.ts').then(async ({ gzhRoutes }) => {
    const f = await gzhRoutes.request('/assets/${img.asset}/file')
    const d = await (await gzhRoutes.request('/articles/${id}')).json()
    const u = await (await gzhRoutes.request('/articles/${id}/assets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'a.svg', data: 'data:image/svg+xml;base64,PHN2Zz4=' }) })).json()
    console.log(JSON.stringify([[f.status, f.headers.get('content-type')], d.data.generated, u]))
  })`).out)
  assert.deepEqual(file, [200, 'image/png'])
  assert.deepEqual(gen, [img.asset], 'AI 生成的图页面上标出来')
  assert.equal(upload.ok, false, 'svg 不收')

  // 今日概况、Codex：页面、对象、读写命令；workbench_write 存一版稿
  assert.match(b.cli('today').out, /## 公众号\n- 定稿待发 1 篇：《小公司接 AI，先别急着买工具》/)
  const caps = b.json('capabilities')
  assert.deepEqual(caps.pages.filter((p) => p.module === 'gzh').map((p) => [p.title, p.to]), [['文章', '/gzh'], ['写作', '/gzh/write'], ['已发布', '/gzh/published'], ['账号', '/gzh/accounts']], '公众号一组四页')
  assert.ok(caps.objects.some((o) => o.kind === 'gzh-article'))
  assert.deepEqual(caps.read.filter((x) => x.module === 'gzh').map((x) => x.command), ['gzh', 'gzh-articles', 'gzh-article', 'gzh-accounts', 'gzh-themes'])
  assert.deepEqual(caps.write.filter((x) => x.module === 'gzh').map((x) => x.command), ['gzh-topic-add', 'gzh-draft-save', 'gzh-image-add', 'gzh-style-set', 'gzh-account-save'])
  assert.equal(JSON.parse(b.cli('open', 'gzh-article', id, '--no-start', '--json').out).path, `/gzh/write/${id}?embed=1`, 'Codex 右侧打开的是写作页')
  const called = b.last(b.node('-e', `import('./server/assistant/mcp.ts').then(async (m) => {
    const out = { write: await m.callTool('workbench_write', { command: 'gzh-draft-save', args: ['--id', '${id}', '--by', '${ASSISTANT}', '--draft', JSON.stringify({ body: '从 Codex 存的一版。' })] }) }
    try { await m.callTool('workbench_write', { command: 'gzh-nope' }) } catch (e) { out.refused = e.message }
    console.log(JSON.stringify(out))
  })`).out)
  const fromCodex = JSON.parse(called.write)
  assert.deepEqual([fromCodex.title, fromCodex.version, fromCodex.unchanged], [TITLE, inBody.version + 1, false], 'Codex 用 workbench_write 存了一版')
  assert.match(called.refused, /不开放给 Codex：gzh-nope/)

  b.typecheck()
  assert.equal(b.node('scripts/module.mjs', 'check').code, 0)

  // 拿掉：代码和菜单没了，数据还在；再装接着用
  const versionsBefore = b.count('gzh_versions')
  const rm = b.node('scripts/module.mjs', 'remove', 'gzh', '--no-build')
  assert.equal(rm.code, 0, rm.out)
  assert.ok(!existsSync(join(b.APP, 'server', 'modules', 'gzh')) && !existsSync(join(b.APP, 'src', 'features', 'gzh')) && !existsSync(join(b.APP, 'shared', 'gzh')))
  for (const f of ['server/modules.gen.ts', 'shared/modules.gen.ts', 'src/app/modules.nav.gen.ts', 'src/app/modules.routes.gen.tsx']) assert.equal(readFileSync(join(b.APP, f), 'utf8'), readFileSync(join(TEMPLATE, f), 'utf8'), f)
  assert.match(b.cli('gzh').out, /没有「gzh」这个命令/)
  assert.doesNotMatch(b.cli('today').out, /## 公众号/)
  assert.equal(b.count('gzh_versions'), versionsBefore, '拿掉以后数据还在')
  b.typecheck()
  add(b, 'gzh', PACK)
  assert.equal(b.json('gzh-articles').length, 1)
  assert.equal(b.count('gzh_versions'), versionsBefore)
})

test('和小红书一起装：两个都在“内容”下面，各用各的表和命令，拿掉公众号不影响小红书', { skip }, () => {
  const b = bench('with-xhs')
  add(b, 'xhs', join(REPO, 'modules', 'xhs'))
  add(b, 'gzh', PACK)
  const caps = b.json('capabilities')
  assert.match(caps.pages.find((p) => p.key === 'content')?.trail ?? '', /^内容 › /)
  assert.ok(caps.pages.filter((p) => p.module === 'gzh').every((p) => p.trail.startsWith('内容 › ')), '公众号也在“内容”下')
  const nav = readFileSync(join(b.APP, 'src', 'app', 'modules.nav.gen.ts'), 'utf8')
  assert.match(nav, /key: "content"[\s\S]*key: "gzh"/)
  const xhsBefore = b.count('xhs_pieces')
  const t = b.json('gzh-topic-add', '--title', '哆啦：一个人的公司怎么排内容', '--by', ASSISTANT)
  b.json('gzh-draft-save', '--id', t.id, '--draft', JSON.stringify({ body: '正文。' }), '--by', ASSISTANT)
  assert.equal(b.count('xhs_pieces'), xhsBefore, '公众号的稿子不进小红书的表')
  assert.match(b.cli('xhs-pieces', '--q', '一个人的公司').out, /没找到/)
  b.typecheck()
  const rm = b.node('scripts/module.mjs', 'remove', 'gzh', '--no-build')
  assert.equal(rm.code, 0, rm.out)
  assert.equal(b.cli('xhs').code, 0, '小红书照常')
  assert.ok(b.json('capabilities').pages.some((p) => p.key === 'content'))
  b.typecheck()
})

test('几个公众号：没写 --account 不猜，写了不认识的说清楚；没登记位置时稿子照存、提示去登记', { skip }, () => {
  const b = bench('accounts', { works: false })
  add(b, 'gzh', PACK)
  b.json('gzh-account-save', '--name', ACCOUNT, '--by', ASSISTANT)
  b.json('gzh-account-save', '--name', '哆啦的小店', '--by', ASSISTANT)
  assert.match(b.cli('gzh-topic-add', '--title', '一个选题').out, /有 2 个公众号.*--account/)
  assert.match(b.cli('gzh-topic-add', '--title', '一个选题', '--account', '没有这个').out, /没有“没有这个”这个公众号/)
  const r = b.json('gzh-draft-save', '--account', '哆啦的小店', '--by', ASSISTANT, '--draft', JSON.stringify({ title: '新的一篇', body: '正文。', author: '超过八个字的作者署名' }).replace('超过八个字的作者署名', '哆啦'))
  assert.equal(r.version, 1)
  assert.equal(r.kb, null)
  assert.match(r.note, /公众号稿件/)
  assert.match(b.cli('gzh-draft-save', '--id', r.id, '--draft', JSON.stringify({ author: '超过八个字的作者署名' })).out, /作者最多 8 个字/)
  assert.match(b.cli('gzh-account-save', '--name', ACCOUNT, '--theme', 'nope').out, /没有“nope”这个排版样式/)
  assert.match(b.cli('gzh-style-set', '--id', r.id, '--theme', 'nope').out, /没有“nope”这个样式/)
  assert.equal(b.json('gzh-article', '--id', r.id).style.theme, 'moyu-green')
  assert.equal(b.json('gzh-style-set', '--id', r.id, '--theme', 'literary-serif').style.theme, 'literary-serif')
})

test('写作页对话：解析 Codex 的回复、发之前的检查、采用候选（不真的跑 Codex）', { skip }, () => {
  const b = bench('chat')
  add(b, 'gzh', PACK)
  assert.equal(b.cli('settings-set', '--owner', '哆啦').code, 0)
  writeFileSync(join(b.KB, '关于我', '哆啦.md'), '# 哆啦\n')
  const parsed = b.last(b.node('-e', `import('./server/modules/gzh/parse.ts').then(({ parseReply }) => {
    const a = parseReply('按账号写的。当前环境缺少正式改名工具，本次未完成对话自动命名。\\n参考了：关于我/哆啦.md、../外面.md\\n<draft>{"title":"标题","digest":"摘要","body":"## 一\\\\n\\\\n正文"}</draft>')
    const o = parseReply('给你 5 个。\\n<options field="title">[{"text":"甲","note":"直接"},"乙"]</options>')
    const bad = parseReply('说明。<draft>{坏的</draft>')
    console.log(JSON.stringify({ a, o, bad }))
  })`).out)
  assert.deepEqual(parsed.a.draft, { title: '标题', digest: '摘要', body: '## 一\n\n正文' })
  assert.deepEqual(parsed.a.refs, ['关于我/哆啦.md'], '只认知识库里真有的文件，不认库外路径')
  assert.equal(parsed.a.text, '按账号写的。', '和稿子无关的话去掉')
  assert.deepEqual(parsed.o.options, { field: 'title', items: [{ text: '甲', note: '直接' }, { text: '乙', note: '' }] })
  assert.equal(parsed.bad.broken, '稿件')

  const t = b.json('gzh-topic-add', '--title', TITLE, '--by', ASSISTANT)
  const id = t.id
  b.json('gzh-draft-save', '--id', id, '--draft', JSON.stringify({ body: '第一段。\n\n第二段。' }), '--by', ASSISTANT)
  // 一条预先放好的候选消息：点“用这个”存成新的一版
  b.db((d) => d.prepare(`INSERT INTO gzh_messages (id, article_id, role, author, text, status, kind, options, created_at)
    VALUES ('gm_t1', ?, 'ai', 'Codex', '给你 3 个开头', 'done', 'options', ?, '2026-12-08T01:00:00.000Z')`).run(id, JSON.stringify({ field: 'opening', items: [{ text: '新的开头。', note: '' }], chosen: null })))
  const [empty, detail, adopted, after] = web(b, [
    ['POST', `/articles/${id}/messages`, { text: '  ' }],
    ['GET', `/articles/${id}`],
    ['POST', '/messages/gm_t1/adopt', { index: 0 }],
    ['GET', `/articles/${id}`],
  ])
  assert.equal(empty.ok, false)
  assert.match(empty.error, /说一句/)
  assert.deepEqual([detail.data.running, detail.data.messages.length, detail.data.messages[0].options.field], [false, 1, 'opening'])
  assert.equal(adopted.data.version, 2)
  assert.equal(after.data.latest.draft.body, '新的开头。\n\n第二段。', '开头换成候选，后面不动')
  assert.equal(after.data.latest.origin, '采用候选')
  assert.equal(after.data.messages[0].options.chosen, 0)
  // 已放弃的不能接着对话
  web(b, [['POST', `/articles/${id}/status`, { action: 'abandon' }]])
  const [closed] = web(b, [['POST', `/articles/${id}/messages`, { text: '再改改' }]])
  assert.match(closed.error, /已放弃/)
})
