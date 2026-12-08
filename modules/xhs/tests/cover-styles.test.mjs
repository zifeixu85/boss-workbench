// 内置封面风格（方案 A，2026-12-08）：20 种风格和样张对得上、推荐的在前；出图要求的检查；给 Codex 的说明（带人物的换脸、垫照片）；
// 出图在后台进程里跑、文件跟着这一篇走（小红书素材/出封面/<编号>/）；跑完封面换成整张图（a_image + a_gen_ 素材 + 风格编号）、存新版本、对话里写清核对结果；
// 重试用同一份要求；能停；助理的命令 xhs-cover / xhs-cover-status / xhs-cover-styles。用假的 codex 程序，不真出图。
// 运行（仓库根目录）：node --test modules/xhs/tests/cover-styles.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = join(PACK, '..', '..', 'template')
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'hono')) && '先在 template/ 里 npm install'
const STYLES_SRC = readFileSync(join(PACK, 'files', 'shared', 'xhs-cover-styles.ts'), 'utf8')

test('20 种风格：编号 01—20 不重复、推荐的 11 种排在前面、每种都有样张；带人物的都能放照片', () => {
  const rows = [...STYLES_SRC.matchAll(/\{ id: '(\d\d)', name: '([^']+)', pick: (true|false),[^\n]*photo: '([^']*)', person: (true|false) \}/g)]
  assert.equal(rows.length, 20)
  assert.deepEqual(rows.map((r) => r[1]), Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0')))
  const picks = rows.map((r) => r[3] === 'true')
  assert.equal(picks.filter(Boolean).length, 11)
  assert.ok(picks.slice(0, 11).every(Boolean), '推荐的排前面')
  assert.ok(!rows.some((r) => r[2] === '金句大字报'), '金句大字报是小红书自己的风格，不放')
  for (const r of rows) {
    assert.ok(existsSync(join(PACK, 'files', 'public', 'xhs-cover-styles', `${r[1]}.jpg`)), `${r[1]} 样张`)
    if (r[5] === 'true') assert.ok(r[4], `${r[2]} 带人物，要能放照片`)
  }
  const samples = readdirSync(join(PACK, 'files', 'public', 'xhs-cover-styles'))
  assert.equal(samples.length, 20, '样张不多不少')
})

test('出封面：要求的检查、给 Codex 的说明、后台跑完换上整张封面存新版本、文件跟着这一篇、重试、停、助理命令', { skip, timeout: 180_000 }, () => {
  const tmp = mkdtempSync(join(os.tmpdir(), 'wb-xhs-cover-'))
  const KB = join(tmp, '知识库'); const APP = join(tmp, '程序'); const DATA = join(tmp, '数据')
  mkdirSync(APP, { recursive: true }); mkdirSync(KB, { recursive: true }); mkdirSync(DATA, { recursive: true })
  cpSync(TEMPLATE, APP, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(APP, 'node_modules'), 'junction')
  // 假 codex：记下参数，往 --cd 的文件夹里放一张 cover.png，回一行核对结果
  const fake = join(tmp, 'fake-codex.mjs')
  const argsLog = join(tmp, 'codex-args.json')
  writeFileSync(fake, `#!/usr/bin/env node
import { writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const a = process.argv.slice(2)
if (a[0] === '--version') { console.log('codex-cli 0.0.0-test'); process.exit(0) }
if (a[0] === 'login') { console.log('Logged in using ChatGPT'); process.exit(0) }
let prompt = ''
process.stdin.on('data', (c) => { prompt += c })
process.stdin.on('end', () => {
  writeFileSync(${JSON.stringify(argsLog)}, JSON.stringify({ args: a, prompt }))
  if (prompt.includes('慢慢画')) { setTimeout(() => {}, 60000); return }
  const cwd = a[a.indexOf('--cd') + 1]
  writeFileSync(join(cwd, 'cover.png'), Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6364f8ff1f0003030200efa3a5c70000000049454e44ae426082', 'hex'))
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: '核对：一致\\n重出：1 次' } }))
})
`)
  chmodSync(fake, 0o755)
  const env = { ...process.env, WORKBENCH_ROOT: KB, WORKBENCH_DB: join(DATA, 'workbench.db'), NO_COLOR: '1', DEMO_TODAY: 'off', WORKBENCH_CODEX_BIN: fake }
  const sh = (...a) => { const r = spawnSync(process.execPath, a, { cwd: APP, env, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` } }
  assert.equal(sh('server/cli.ts', 'modules').code, 0)
  const add = sh('scripts/module.mjs', 'add', 'xhs', '--from', PACK, '--no-build')
  assert.equal(add.code, 0, add.out)
  assert.ok(existsSync(join(APP, 'public', 'xhs-cover-styles', '08.jpg')), '样张装进程序的 public/')
  const saved = sh('server/cli.ts', 'xhs-draft-save', '--draft', JSON.stringify({ title: '办公室泡茶三件套', cover_text: '工位泡茶三件套', body: '一只杯子就够。', pages: ['工位泡茶三件套', '一只盖碗', '一个公道杯'] }), '--by', '内容助理 小红', '--json')
  assert.equal(saved.code, 0, saved.out)
  const piece = JSON.parse(saved.out).id
  const photo = join(tmp, '店主.png')
  writeFileSync(photo, readFileSync(join(APP, 'public', 'xhs-cover-styles', '08.jpg')))

  const script = `
    import { readFileSync } from 'node:fs'
    import { coverRequest, coverPrompt, generateCover, savePhoto, sampleFile } from './server/modules/xhs/cover-gen.ts'
    import { codexImageArgs } from './server/modules/xhs/codex.ts'
    import { messages, retry, stop } from './server/modules/xhs/studio.ts'
    import { readdirSync, existsSync } from 'node:fs'
    import { latestDraft } from './server/modules/xhs/pieces.ts'
    import { assetFile } from './server/modules/xhs/chat-image.ts'
    import { coverStyle } from './shared/xhs-cover-styles.ts'
    const id = ${JSON.stringify(piece)}
    const err = (f) => { try { f(); return '' } catch (e) { return e.message } }
    const out = {}
    out.def = coverRequest(id, { style: '01' })
    out.errs = [err(() => coverRequest(id, { style: '99' })), err(() => coverRequest(id, { style: '01', text: '字'.repeat(41) })),
      err(() => coverRequest(id, { style: '01', photos: ['a_img_00000000'] })), err(() => coverRequest(id, { style: '08', photos: ['a_img_00000000'] }))]
    out.photo = savePhoto(id, { name: '店主.png', bytes: readFileSync(${JSON.stringify(photo)}) }).asset
    out.photoErr = err(() => savePhoto(id, { name: 'a.gif', bytes: new Uint8Array(3) }))
    out.withPhoto = coverRequest(id, { style: '08', photos: [out.photo], extra: '人物穿浅色棉麻' })
    const base = { text: '你是不是也觉得好茶一定很贵', title: '好茶一定贵吗', points: ['不贵也有好茶'], extra: '', photos: 0 }
    out.promptFace = coverPrompt(coverStyle('08'), base)
    out.promptPhoto = coverPrompt(coverStyle('08'), { ...base, photos: 1 })
    out.promptPlain = coverPrompt(coverStyle('02'), base)
    out.args = codexImageArgs('/tmp/x', [sampleFile('08'), '/tmp/p.png'])
    const started = generateCover(id, { style: '08', photos: [out.photo] }, '网页')
    out.started = started
    out.busy = err(() => generateCover(id, { style: '01' }, '网页'))
    const wait = async () => { for (let i = 0; i < 100; i++) { const m = messages(id).find((x) => x.id === started.ai_id); if (m.status !== 'running') return m; await new Promise((r) => setTimeout(r, 100)) } }
    out.msg = await wait()
    out.user = messages(id).find((x) => x.id === started.user_id)
    const d = latestDraft(id)
    out.cover = d.draft.cover; out.version = d.version; out.coverText = d.draft.cover_text
    out.file = assetFile(d.draft.cover.pad)
    out.fakeSaw = JSON.parse(readFileSync(${JSON.stringify(argsLog)}, 'utf8'))
    const again = retry(started.ai_id, '网页')
    const m2 = await (async () => { for (let i = 0; i < 100; i++) { const m = messages(id).find((x) => x.id === again.ai_id); if (m.status !== 'running') return m; await new Promise((r) => setTimeout(r, 100)) } })()
    out.retry = { status: m2.status, kind: m2.kind, version: latestDraft(id).version }
    out.files = readdirSync(out.started.dir).sort()
    out.photos = readdirSync(out.started.dir + '/照片')
    // 停：让假 codex 慢慢画，停掉后对话里记“已停止”，进程也停了
    const slow = generateCover(id, { style: '02', extra: '慢慢画' }, '网页')
    for (let i = 0; i < 50 && !existsSync(slow.dir + '/running.pid'); i++) await new Promise((r) => setTimeout(r, 100))
    stop(slow.ai_id)
    let m3
    for (let i = 0; i < 80; i++) { m3 = messages(id).find((x) => x.id === slow.ai_id); if (m3.status !== 'running') break; await new Promise((r) => setTimeout(r, 100)) }
    await new Promise((r) => setTimeout(r, 300))
    out.stopped = { status: m3.status, pidLeft: existsSync(slow.dir + '/running.pid') }
    console.log(JSON.stringify(out))
    process.exit(0)`
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: APP, env, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const o = JSON.parse(r.stdout.trim().split('\n').pop())

  // 要求：默认用稿件的封面大字；乱给的说清楚
  assert.deepEqual(o.def, { style: '01', text: '工位泡茶三件套', extra: '', photos: [] })
  assert.match(o.errs[0], /选一种封面风格/)
  assert.match(o.errs[1], /40 字以内/)
  assert.match(o.errs[2], /不用照片/)
  assert.match(o.errs[3], /找不到|找不到了/)
  assert.match(o.photo, /^a_img_[0-9a-z]{8}$/, '上传的照片记成实拍')
  assert.match(o.photoErr, /png、jpg、webp/)
  assert.deepEqual(o.withPhoto.photos, [o.photo])

  // 说明：带人物、没照片 → 换一张和样张不同的脸；有照片 → 用照片里的人；不带人物的不提脸
  assert.match(o.promptFace, /和样张完全不同的新面孔/)
  assert.doesNotMatch(o.promptPhoto, /新面孔/)
  assert.match(o.promptPhoto, /第 2 张附件是用户自己的照片/)
  assert.doesNotMatch(o.promptPlain, /面孔|照片/)
  assert.match(o.promptFace, /“你是不是也觉得好茶一定很贵”/)
  assert.match(o.promptFace, /重新生成一次（最多重来一次）/)
  assert.match(o.promptFace, /cover\.png/)

  // Codex 参数：能生图、能看图自查；只能写临时文件夹、不联网、不读用户配置；样张和照片都垫进去
  const a = o.args.join(' ')
  assert.match(a, /--sandbox workspace-write/)
  assert.match(a, /--ignore-user-config/)
  assert.match(a, /--enable image_generation/)
  assert.match(a, /--enable view_image/)
  assert.doesNotMatch(a, /--disable (image_generation|view_image)/)
  assert.match(a, /--disable browser_use/)
  assert.match(a, /web_search="disabled"/)
  assert.match(a, /network_access=false/)
  assert.match(a, /-i \S+08\.jpg -i \/tmp\/p\.png/)

  // 跑的时候：同一篇不能再出一张
  assert.match(o.busy, /还在跑/)
  // 跑完：封面换成整张图、存新版本、对话里写清楚
  assert.equal(o.msg.status, 'done', o.msg.error)
  assert.equal(o.msg.kind, 'cover')
  assert.match(o.msg.text, /「提问大字」封面出好了，存成 v2/)
  assert.match(o.msg.text, /重出了一次/)
  assert.equal(o.msg.error, null)
  assert.equal(o.user.kind, 'cover')
  assert.equal(o.user.options, null, '出图要求不当成候选')
  assert.equal(o.version, 2)
  assert.equal(o.cover.template, 'a_image')
  assert.equal(o.cover.style, '08')
  assert.match(o.cover.pad, /^a_gen_[0-9a-z]{8}$/, '标 AI 生成')
  assert.equal(o.coverText, '工位泡茶三件套')
  assert.ok(existsSync(o.file))
  assert.ok(o.fakeSaw.args.includes('-i'), '样张垫进去了')
  assert.match(o.fakeSaw.prompt, /「提问大字」风格/)
  assert.match(o.fakeSaw.prompt, /第 2 张附件是用户自己的照片/)
  // 重试：同一份要求再出一张，又一版
  assert.deepEqual(o.retry, { status: 'done', kind: 'cover', version: 3 })
  // 文件跟着这一篇走：出封面/<编号>/ 里有每次的出图说明、出的图、垫的照片；跑完不留 running.pid
  assert.ok(o.started.dir.endsWith(join('小红书素材', '出封面', piece)), o.started.dir)
  assert.equal(o.files.filter((f) => /-08-出图说明\.txt$/.test(f)).length, 2)
  assert.equal(o.files.filter((f) => /-08\.png$/.test(f)).length, 2)
  assert.ok(!o.files.includes('cover.png') && !o.files.includes('running.pid'))
  assert.equal(o.photos.length, 1)
  // 停
  assert.deepEqual(o.stopped, { status: 'stopped', pidLeft: false })

  // 助理的命令：看风格、出封面（马上回）、看出好没有
  const styles = sh('server/cli.ts', 'xhs-cover-styles')
  assert.equal(styles.code, 0, styles.out)
  assert.match(styles.out, /- 01 黑黄撞色大字（推荐）/)
  assert.match(styles.out, /- 20 电影感三段｜/)
  const bad = sh('server/cli.ts', 'xhs-cover', '--id', piece, '--style', '金句大字报')
  assert.notEqual(bad.code, 0)
  assert.match(bad.out, /xhs-cover-styles/)
  const t0 = Date.now()
  const go = sh('server/cli.ts', 'xhs-cover', '--id', piece, '--style', '口碑截图', '--photo', photo, '--extra', '头像打码', '--by', '内容助理 阿柚')
  assert.equal(go.code, 0, go.out)
  assert.ok(Date.now() - t0 < 20_000, '命令马上回，不等出图')
  assert.match(go.out, /开始出封面了：「口碑截图」，大字“工位泡茶三件套”，垫了 1 张照片/)
  assert.match(go.out, /xhs-cover-status --id/)
  let status = ''
  for (let i = 0; i < 60; i++) {
    status = sh('server/cli.ts', 'xhs-cover-status', '--id', piece).out
    if (!/还在出/.test(status)) break
    spawnSync('sleep', ['0.2'])
  }
  assert.match(status, /「口碑截图」封面出好了，存成 v4/)
  assert.match(status, /标注 AI 生成/)
  const js = JSON.parse(sh('server/cli.ts', 'xhs-cover-status', '--id', piece, '--json').out)
  assert.equal(js.cover.style, '04')
  const who = spawnSync(process.execPath, ['--input-type=module', '-e', `import { messages } from './server/modules/xhs/studio.ts'; console.log(JSON.stringify(messages(${JSON.stringify(piece)}).filter((m) => m.role === 'user').pop()))`], { cwd: APP, env, encoding: 'utf8' })
  assert.equal(JSON.parse(who.stdout.trim()).author, '内容助理 阿柚', '记着是哪位助理叫的')
  // 能写的命令登记了，Codex 插件能看到
  const caps = JSON.parse(readFileSync(join(PACK, 'module.json'), 'utf8')).server
  assert.ok(caps.write.some((w) => w.command === 'xhs-cover'))
  assert.ok(caps.read.some((w) => w.command === 'xhs-cover-styles') && caps.read.some((w) => w.command === 'xhs-cover-status'))
})
