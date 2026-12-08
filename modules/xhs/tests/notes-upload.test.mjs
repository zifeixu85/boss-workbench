// 小红书 › 导入数据（2026-12-08）：没有“笔记数据导出”这个数据源时（新装、哆啦演示库）第一次拖文件就建上；
// 认得出的列直接对上、像的给建议、认不出的等你定；定完导入、能撤销。运行（仓库根目录）：node --test modules/xhs/tests/notes-upload.test.mjs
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

function withApp(prefix, script) {
  const tmp = mkdtempSync(join(tmpdir(), prefix))
  const KB = join(tmp, '知识库'), APP = join(tmp, '程序'), HOME = join(tmp, 'home')
  mkdirSync(KB, { recursive: true }); mkdirSync(HOME, { recursive: true })
  writeFileSync(join(KB, 'AGENTS.md'), '# 说明\n')
  cpSync(TEMPLATE, APP, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(APP, 'node_modules'), 'junction')
  const env = { ...process.env, HOME, USERPROFILE: HOME, WORKBENCH_ROOT: KB, WORKBENCH_DB: join(tmp, '数据', 'workbench.db'), NO_COLOR: '1', DEMO_TODAY: 'off' }
  const sh = (args) => { const r = spawnSync(process.execPath, args, { cwd: APP, env, encoding: 'utf8' }); assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`); return r.stdout }
  sh(['scripts/module.mjs', 'add', 'xhs', '--from', PACK, '--no-build'])
  sh(['--input-type=module', '-e', script])
}

test('按列名对字段：常见叫法直接对上，像的给建议，时长、比率这类不往计数上靠，笔记列表里工作台不存的列直接不导', { skip }, () => {
  withApp('wb-xhs-guess-', `
    import assert from 'node:assert/strict'
    import { guessField } from './server/modules/xhs/notes-upload.ts'
    assert.deepEqual([guessField('笔记标题').status, guessField('笔记标题').target], ['已确认', 'xhs_notes.title'])
    assert.equal(guessField('展现量').target, 'xhs_note_stats.impressions')
    assert.equal(guessField(' 涨粉数 ').status, '已确认')
    assert.deepEqual([guessField('观看次数').status, guessField('观看次数').target], ['AI 建议', 'xhs_note_stats.reads'])
    assert.deepEqual([guessField('人均观看时长').status, guessField('人均观看时长').target], ['忽略', null])
    assert.equal(guessField('弹幕').status, '忽略')
    assert.deepEqual([guessField('平均观看时长').status, guessField('平均观看时长').target], ['未匹配', null])
    assert.equal(guessField('封面点击率').target, null)
    assert.equal(guessField('完全不认识').status, '未匹配')
  `)
})

test('没有数据源时拖文件：建数据源、对字段、导入、撤销；Excel、没标题列、没日期的不收', { skip }, () => {
  withApp('wb-xhs-upload-', `
    import assert from 'node:assert/strict'
    import { existsSync } from 'node:fs'
    import { join } from 'node:path'
    import { loadHooks } from './server/module-hooks.ts'
    await loadHooks()
    const { all, get, run, ROOT } = await import('./server/db.ts')
    const { xhsRoutes } = await import('./server/modules/xhs/routes.ts')
    const data = await import('./server/modules/data/service.ts')
    const { undoBatch } = await import('./server/modules/data/batches.ts')
    // 像哆啦演示库那样：没有这个数据源
    run("DELETE FROM import_runs WHERE source_id = 'src_xhs_notes'"); run("DELETE FROM field_mappings WHERE source_id = 'src_xhs_notes'")
    run("DELETE FROM import_rules WHERE source_id = 'src_xhs_notes'"); run("DELETE FROM data_sources WHERE id = 'src_xhs_notes'")
    const req = async (path, body) => { const r = await xhsRoutes.request(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }

    const v0 = (await req('/notes-import')).body.data
    assert.equal(v0.has_source, false)
    assert.equal(v0.state, null)

    run("INSERT OR IGNORE INTO xhs_notes (id, title, kind, published_at) VALUES ('xn_t1', '测试：小公司接 AI 第一步', '图文', '2026-12-03T18:00'), ('xn_t2', '测试：员工才敢用', '图文', '2026-12-05T18:00')")
    const notes = all("SELECT id, title, published_at FROM xhs_notes WHERE id IN ('xn_t1','xn_t2') ORDER BY id")
    const before = get("SELECT impressions FROM xhs_note_stats WHERE note_id = :n AND traffic = '自然'", { n: notes[0].id })?.impressions ?? 0
    const csv = ['笔记标题,首次发布时间,曝光,观看次数,点赞,收藏,评论,分享,涨粉,人均观看时长',
      ...notes.map((n, i) => n.title + ',' + n.published_at.replace('T', ' ') + ',"' + (90000 + i).toLocaleString('en-US') + '",900,90,80,7,6,5,20秒'),
      '工作台里没有的一篇,不记得,10,1,1,1,0,0,0,3秒'].join('\\n')

    assert.equal((await req('/notes-import/upload', { file_name: '笔记数据.xlsx', content: 'x', date: '2026-12-08' })).status, 400)
    assert.match((await req('/notes-import/upload', { file_name: 'a.csv', content: '日期,粉丝总数\\n2026-12-08,10', date: '2026-12-08' })).body.error ?? '', /粉丝数据/)
    assert.equal((await req('/notes-import/upload', { file_name: 'a.csv', content: csv })).status, 400, '没选日期不收')
    assert.equal(get("SELECT id FROM data_sources WHERE id = 'src_xhs_notes'"), undefined, '没收下的文件不建数据源')

    const up = await req('/notes-import/upload', { file_name: '导出.csv', content: csv, date: '2026-12-08' })
    assert.equal(up.status, 200, JSON.stringify(up.body))
    const v1 = up.body.data
    assert.equal(v1.has_source, true)
    assert.ok(existsSync(join(ROOT, v1.file)), '放进了导入文件夹')
    assert.match(v1.file, /^工作台\\/导入\\/小红书笔记\\/笔记数据_20261208_/)
    const st = Object.fromEntries(v1.mappings.map((m) => [m.source_field, m.status]))
    assert.equal(st['笔记标题'], '已确认'); assert.equal(st['曝光'], '已确认'); assert.equal(st['观看次数'], 'AI 建议'); assert.equal(st['人均观看时长'], '忽略')
    assert.equal(v1.state.pending, 1)
    assert.equal(v1.state.can_import, false)

    // 认不出的都不导、有建议的采用 → 能导
    const v2 = (await req('/notes-import/ignore-unmatched', {})).body.data
    assert.equal(v2.state.pending, 1)
    for (const m of v2.mappings.filter((x) => x.status === 'AI 建议')) data.decideMapping(m.id, { action: 'accept' }, '网页')
    assert.equal((await req('/notes-import')).body.data.state.can_import, true)

    const r = data.runTarget('src_xhs_notes', '网页')
    assert.equal(r.notes, 2)
    assert.equal(r.problems.length, 1)
    assert.match(r.message, /^导入了 12\\/8 的笔记数据：2 篇/)
    assert.match(r.message, /1 行没导（找不到「工作台里没有的一篇」/)
    assert.equal(get("SELECT impressions FROM xhs_note_stats WHERE note_id = :n AND traffic = '自然'", { n: notes[0].id }).impressions, 90000)
    const v3 = (await req('/notes-import')).body.data
    assert.equal(v3.through, '2026-12-08')
    assert.ok(v3.state.file.imported_at)
    assert.equal(v3.runs[0].batch_status, '有效')

    undoBatch(r.batch_id, '网页')
    assert.equal(get("SELECT impressions FROM xhs_note_stats WHERE note_id = :n AND traffic = '自然'", { n: notes[0].id })?.impressions ?? 0, before)
    assert.equal((await req('/notes-import')).body.data.runs[0].batch_status, '已撤销')

    // 表头变了再拖一份：旧列删掉、你定过的不动
    const up2 = (await req('/notes-import/upload', { file_name: '笔记数据_20261209.csv', content: csv.replace('曝光', '展现量'), date: '2026-01-01' })).body.data
    const names = up2.mappings.map((m) => m.source_field)
    assert.ok(!names.includes('曝光') && names.includes('展现量'))
    assert.equal(up2.mappings.find((m) => m.source_field === '观看次数').status, '已确认')
    assert.match(up2.file, /笔记数据_20260101_/, '日期按传来的（文件名里的日期由网页先认）')
  `)
})
