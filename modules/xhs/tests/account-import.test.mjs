// 小红书 › 导入数据：账号概览导出的观看 / 互动 / 涨粉 / 发布四张 Excel（近 7 日、近 30 日）（2026-12-08）。
// 表是测试里现做的（数是编的），格式照创作服务平台的导出：一页“账号总体××数据”+ 几页“××趋势”（日期 | 数值）。
// 运行（仓库根目录）：node --test modules/xhs/tests/account-import.test.mjs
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

// 现做一份 .xlsx：sheets = [[名字, [[单元格…]…]]…]；文字用行内字符串，第一页用 deflate、其余不压缩（两种都读）
const MAKE_XLSX = `
import { deflateRawSync, crc32 } from 'node:zlib'
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function zip(entries) {
  const locals = [], centrals = []
  let off = 0
  entries.forEach(([name, text], i) => {
    const raw = Buffer.from(text, 'utf8'), method = i % 2 ? 0 : 8, data = method ? deflateRawSync(raw) : raw
    const n = Buffer.from(name, 'utf8'), crc = crc32(raw)
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(method, 8)
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(method, 10)
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42)
    locals.push(h, n, data); centrals.push(c, n); off += 30 + n.length + data.length
  })
  const cd = Buffer.concat(centrals), e = Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16)
  return Buffer.concat([...locals, cd, e])
}
const col = (i) => String.fromCharCode(65 + i)
function xlsx(sheets) {
  const wb = '<workbook xmlns:r="r"><sheets>' + sheets.map(([n], i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'
  const rels = '<Relationships>' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>'
  const ws = sheets.map(([, rows]) => '<worksheet><sheetData>' + rows.map((r, y) => '<row r="' + (y + 1) + '">' + r.map((v, x) =>
    typeof v === 'number' ? '<c r="' + col(x) + (y + 1) + '"><v>' + v + '</v></c>' : '<c r="' + col(x) + (y + 1) + '" t="inlineStr"><is><t>' + esc(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>')
  return zip([['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ...ws.map((w, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', w])]).toString('base64')
}
const day = (d) => '2026年12月' + String(d).padStart(2, '0') + '日'
// 一类表：days 天（截至 12/7），每天的数 = f(第几天, 指标)
function book(total, trends, from, to, f) {
  const ds = []; for (let d = from; d <= to; d++) ds.push(d)
  return xlsx([[total, [['指标', '数值', '环比'], ['合计', '—', '—']]], ...trends.map((t, k) => [t, [['日期', '数值'], ...ds.map((d) => [day(d), f(d, k)])]])])
}
`

test('读 Excel、认账号概览：日期、百分数、秒都读对，读不出的不当 0，别的表不认', { skip }, () => {
  withApp('wb-xhs-acc-parse-', MAKE_XLSX + `
    import assert from 'node:assert/strict'
    const { readXlsx } = await import('./server/modules/xhs/xlsx.ts')
    const { parseAccountBook, dayOf, valueOf } = await import('./server/modules/xhs/account-import.ts')
    assert.equal(dayOf('2026年12月06日'), '2026-12-06'); assert.equal(dayOf('2026/1/5'), '2026-01-05'); assert.equal(dayOf('合计'), null)
    assert.deepEqual(['0.0', '11%', '16秒', '1,347', '1.2万', '-', ''].map(valueOf), [0, 11, 16, 1347, 12000, null, null])

    const b64 = xlsx([['账号总体观看数据', [['指标', '数值'], ['曝光', '30']]],
      ['曝光趋势', [['日期', '数值'], [day(1), '10'], [day(2), 20], ['合计', 30]]],
      ['封面点击率趋势', [['日期', '数值'], [day(1), '11%'], [day(2), '-']]],
      ['平均观看时长趋势', [['日期', '数值'], [day(1), '16秒']]],
      ['看不懂的页', [['a', 'b']]]])
    const sheets = readXlsx(Buffer.from(b64, 'base64'))
    assert.deepEqual(sheets.map((s) => s.name), ['账号总体观看数据', '曝光趋势', '封面点击率趋势', '平均观看时长趋势', '看不懂的页'])
    assert.deepEqual(sheets[1].rows[2], ['2026年12月02日', '20'])
    const p = parseAccountBook(sheets)
    assert.equal(p.kind, '观看'); assert.equal(p.from, '2026-12-01'); assert.equal(p.to, '2026-12-02'); assert.equal(p.days, 2)
    assert.deepEqual(p.metrics, ['impressions', 'cover_ctr', 'avg_watch'])
    assert.deepEqual(p.skipped, ['看不懂的页'])
    assert.equal(p.rows.filter((r) => r.metric === 'cover_ctr').length, 1, '“-”那天空着，不当 0')
    assert.equal(parseAccountBook(readXlsx(Buffer.from(xlsx([['Sheet1', [['笔记标题', '曝光']]]]), 'base64'))), null)
    assert.throws(() => readXlsx(Buffer.from('不是 zip')), /不是能读的 Excel/)
  `)
})

test('拖四张里的几张：一批导进去；再拖近 7 日的重叠日子以后导的为准；撤销回到之前；认不出的单独说', { skip }, () => {
  withApp('wb-xhs-acc-import-', MAKE_XLSX + `
    import assert from 'node:assert/strict'
    import { loadHooks } from './server/module-hooks.ts'
    await loadHooks()
    const { get, all } = await import('./server/db.ts')
    const { xhsRoutes } = await import('./server/modules/xhs/routes.ts')
    const { undoBatch } = await import('./server/modules/data/batches.ts')
    const req = async (path, body) => { const r = await xhsRoutes.request(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }
    const empty = (await req('/account-daily?days=7')).body.data
    assert.equal(empty.to, null); assert.equal(empty.total, null)

    // 近 30 日（11/8 起这里只做 12/1—12/7 也一样）：互动 + 涨粉，还夹一份认不出的
    const hd = book('账号总体互动数据', ['点赞趋势', '收藏趋势'], 1, 7, (d, k) => (k ? 1 : d))
    const zf = book('账号总体涨粉数据', ['新增关注趋势', '取消关注趋势', '净涨粉趋势'], 1, 7, (d, k) => [2, 1, 1][k])
    const odd = xlsx([['Sheet1', [['名字', '数'], ['哆啦', 1]]]])
    const r1 = await req('/notes-import/files', { files: [{ file_name: '近30日互动数据.xlsx', base64: hd }, { file_name: '近30日涨粉数据.xlsx', base64: zf }, { file_name: '别的.xlsx', base64: odd }] })
    assert.equal(r1.status, 200, JSON.stringify(r1.body))
    const d1 = r1.body.data
    assert.match(d1.account.message, /^导入了小红书账号互动、涨粉数据：12\\/1—12\\/7，7 天$/)
    assert.equal(d1.notes, null)
    assert.equal(d1.unknown.length, 1); assert.match(d1.unknown[0].reason, /认不出是哪种表/)
    assert.deepEqual(d1.view.account.map((c) => [c.kind, c.to]), [['观看', null], ['互动', '2026-12-07'], ['涨粉', '2026-12-07'], ['发布', null]])
    assert.equal(get("SELECT data_through AS d FROM data_sources WHERE id = 'src_xhs_account'").d, '2026-12-07')
    const t1 = (await req('/account-daily?days=7')).body.data
    assert.equal(t1.from, '2026-12-01'); assert.equal(t1.total.likes, 28); assert.equal(t1.total.saves, 7); assert.equal(t1.total.net_followers, 7); assert.equal(t1.total.gained, 14)
    assert.equal(t1.total.impressions, null, '没导观看就空着')
    assert.equal(t1.series.length, 7)

    // 近 7 日（12/5—12/9）：重叠的 12/5—12/7 换成新的数，往后多两天；同一次里有两份同类也不重复
    const hd7 = book('账号总体互动数据', ['点赞趋势', '收藏趋势'], 5, 9, (d, k) => (k ? 2 : 100))
    const r2 = (await req('/notes-import/files', { files: [{ file_name: '近7日互动数据.xlsx', base64: hd7 }, { file_name: '近7日互动数据(1).xlsx', base64: hd7 }] })).body.data
    assert.equal(all("SELECT COUNT(*) AS n FROM xhs_account_daily WHERE metric = 'likes'")[0].n, 9)
    assert.equal(get("SELECT value FROM xhs_account_daily WHERE date = '2026-12-05' AND metric = 'likes'").value, 100)
    assert.equal(get("SELECT value FROM xhs_account_daily WHERE date = '2026-12-04' AND metric = 'likes'").value, 4)
    const t2 = (await req('/account-daily?days=7')).body.data
    assert.equal(t2.to, '2026-12-09'); assert.equal(t2.total.likes, 3 + 4 + 100 * 5)

    undoBatch(r2.account.batch_id, '网页')
    assert.equal(get("SELECT value FROM xhs_account_daily WHERE date = '2026-12-05' AND metric = 'likes'").value, 5)
    assert.equal(get("SELECT value FROM xhs_account_daily WHERE date = '2026-12-09' AND metric = 'likes'"), undefined)
    assert.equal(get("SELECT data_through AS d FROM data_sources WHERE id = 'src_xhs_account'").d, '2026-12-07')
    const runs = (await req('/notes-import')).body.data.runs
    assert.equal(runs[0].batch_status, '已撤销'); assert.equal(runs[1].batch_status, '有效')

    // 全都认不出：报错，说清哪份为什么
    const bad = await req('/notes-import/files', { files: [{ file_name: '别的.xlsx', base64: odd }] })
    assert.equal(bad.status, 400); assert.match(bad.body.error, /别的\\.xlsx：认不出是哪种表/)
    assert.equal((await req('/notes-import/files', { files: [] })).status, 400)

    // Excel 版的每篇笔记数据表（有“笔记标题”）走对字段那条路
    const nb = xlsx([['笔记数据', [['笔记标题', '首次发布时间', '曝光'], ['哆啦的第一篇', '2026-12-03 18:00', 10]]]])
    const r3 = (await req('/notes-import/files', { files: [{ file_name: '笔记数据_20261208.xlsx', base64: nb }], date: '2026-12-08' })).body.data
    assert.equal(r3.account, null); assert.equal(r3.notes.rows, 1)
    assert.equal(r3.view.has_source, true)
    assert.ok(r3.view.mappings.some((m) => m.source_field === '笔记标题' && m.status === '已确认'))
  `)
})

test('内容分析的笔记列表明细表：第一行说明跳过、列全对上不用点、没有的笔记按表建上、撤销一起删掉', { skip }, () => {
  withApp('wb-xhs-notelist-', MAKE_XLSX + `
    import assert from 'node:assert/strict'
    import { loadHooks } from './server/module-hooks.ts'
    await loadHooks()
    const { get, all, run } = await import('./server/db.ts')
    const { xhsRoutes } = await import('./server/modules/xhs/routes.ts')
    const { pubOf } = await import('./server/modules/xhs/notes-import.ts')
    const data = await import('./server/modules/data/service.ts')
    const { undoBatch } = await import('./server/modules/data/batches.ts')
    const req = async (path, body) => { const r = await xhsRoutes.request(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() } }
    assert.equal(pubOf('2026年11月12日20时39分41秒'), '2026-11-12T20:39')
    assert.equal(pubOf('2026-11-07 00:05:07'), '2026-11-07T00:05'); assert.equal(pubOf('2026/1/5 9:03'), '2026-01-05T09:03'); assert.equal(pubOf('不记得'), null)

    run("DELETE FROM import_runs WHERE source_id = 'src_xhs_notes'"); run("DELETE FROM field_mappings WHERE source_id = 'src_xhs_notes'")
    run("DELETE FROM import_rules WHERE source_id = 'src_xhs_notes'"); run("DELETE FROM data_sources WHERE id = 'src_xhs_notes'")
    run("INSERT OR IGNORE INTO xhs_notes (id, title, kind, published_at) VALUES ('xn_old', '哆啦：早就有的一篇', '图文', '2026-11-01T10:00')")
    const before = all('SELECT id FROM xhs_notes').length
    const tip = '最多导出排序后前1000条笔记'
    const head = ['笔记标题', '首次发布时间', '体裁', '曝光', '观看量', '封面点击率', '点赞', '评论', '收藏', '涨粉', '分享', '人均观看时长', '弹幕']
    const nb = xlsx([['Sheet1', [head.map(() => tip), head,
      ['哆啦：早就有的一篇', '2026年11月01日10时00分00秒', '图文', '204.0', '4.0', '0.02', '1.0', '0.0', '2.0', '0.0', '0.0', '13.0', '0.0'],
      ['哆啦：新视频', '2026年11月07日00时05分07秒', '视频', '903.0', '75.0', '0.065', '2.0', '8.0', '1.0', '4.0', '2.0', '10.0', '0.0'],
      ['哆啦：新图文', '2026年11月04日15时35分18秒', '图文', '321.0', '34.0', '0.053', '0.0', '1.0', '1.0', '0.0', '0.0', '15.0', '0.0']]]])
    const up = await req('/notes-import/files', { files: [{ file_name: '笔记列表明细表 (2).xlsx', base64: nb }], date: '2026-12-08' })
    assert.equal(up.status, 200, JSON.stringify(up.body))
    const v = up.body.data.view
    assert.equal(up.body.data.notes.rows, 3, '说明那行不算')
    assert.deepEqual(v.mappings.map((m) => m.source_field), head)
    assert.deepEqual(v.mappings.filter((m) => m.status === '忽略').map((m) => m.source_field), ['封面点击率', '人均观看时长', '弹幕'])
    assert.ok(v.state.can_import, '列都认得，不用一列列点')

    const r = data.runTarget('src_xhs_notes', '网页')
    assert.equal(r.notes, 3); assert.equal(r.problems.length, 0)
    assert.match(r.message, /其中 2 篇工作台里原来没有，按表建上了/)
    assert.equal(all('SELECT id FROM xhs_notes').length, before + 2)
    const nv = get("SELECT n.kind, n.published_at, s.impressions, s.reads, s.comments, s.new_followers FROM xhs_notes n JOIN xhs_note_stats s ON s.note_id = n.id WHERE n.title = '哆啦：新视频'")
    assert.deepEqual({ ...nv }, { kind: '视频', published_at: '2026-11-07T00:05', impressions: 903, reads: 75, comments: 8, new_followers: 4 })
    assert.equal(get("SELECT impressions FROM xhs_note_stats WHERE note_id = 'xn_old'").impressions, 204, '已有的按标题对上，不再建')

    undoBatch(r.batch_id, '网页')
    assert.equal(all('SELECT id FROM xhs_notes').length, before, '建上的笔记一起删掉')
    assert.ok(get("SELECT id FROM xhs_notes WHERE id = 'xn_old'"), '原来就有的不动')
    assert.equal(get("SELECT impressions FROM xhs_note_stats WHERE note_id = 'xn_old'"), undefined)
  `)
})
