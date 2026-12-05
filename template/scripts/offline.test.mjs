import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, statSync, utimesSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { offlineBundle, buildFingerprint, packagedFile, restoreOffline } from './offline.mjs'

test('空安装包走在线流程；错误平台或不完整离线包停在本机', t => {
  const app = mkdtempSync(join(tmpdir(), '哆啦 工作台'))
  t.after(() => rmSync(app, { recursive: true, force: true }))
  assert.equal(offlineBundle(app), null)
  mkdirSync(join(app, 'offline'))
  assert.throws(() => offlineBundle(app), /离线/)
})
test('更换页面、配色或模块不会沿用旧网页', t => {
  const app = mkdtempSync(join(tmpdir(), '山野小铺'))
  t.after(() => rmSync(app, { recursive: true, force: true }))
  mkdirSync(join(app, 'src'))
  const before = buildFingerprint(app)
  writeFileSync(join(app, 'src', '模块.tsx'), 'export default 1')
  assert.notEqual(buildFingerprint(app), before)
})

test('恢复匹配的预构建网页后，体检看到的更新时间晚于复制的源码', t => {
  const app = mkdtempSync(join(tmpdir(), '离线体检 '))
  t.after(() => rmSync(app, { recursive: true, force: true }))
  const input = join(app, '打包输入')
  mkdirSync(join(input, 'dist'), { recursive: true })
  mkdirSync(join(input, 'node_modules/hono'), { recursive: true })
  writeFileSync(join(input, 'node_modules/hono/package.json'), '{}')
  const index = join(input, 'dist/index.html')
  writeFileSync(index, '山野小铺')
  utimesSync(index, 100, 100)
  const archive = join(app, 'dependencies.tgz')
  execFileSync('tar', ['-czf', archive, 'dist', 'node_modules'], { cwd: input })
  const source = join(app, 'src.ts')
  writeFileSync(source, 'export default 1')
  utimesSync(source, 200, 200)
  restoreOffline(app, { archive, prebuilt: true })
  assert.ok(statSync(join(app, 'dist/index.html')).mtimeMs >= statSync(source).mtimeMs)
})

test('平台错配、锁文件过期、包损坏均拒绝使用，源码按指纹选择构建', async t => {
  const { platformKey, sha256 } = await import('./offline.mjs')
  const app = mkdtempSync(join(tmpdir(), '阿杰 '))
  t.after(() => rmSync(app, { recursive: true, force: true }))
  const dir = join(app, 'offline'), file = join(dir, 'manifest.json')
  mkdirSync(dir)
  const archive = join(dir, 'dependencies.tgz')
  writeFileSync(archive, 'fixture')
  writeFileSync(join(app, 'package-lock.json'), '{}')
  const meta = { platform: platformKey, lock: sha256(join(app, 'package-lock.json')), sha256: sha256(archive), frontend: buildFingerprint(app) }
  for (const [key, message] of [['platform', /平台|需要/], ['lock', /锁文件/], ['sha256', /校验/]]) {
    writeFileSync(file, JSON.stringify({ ...meta, [key]: 'other' }))
    assert.throws(() => offlineBundle(app), message)
  }
  writeFileSync(file, JSON.stringify(meta))
  assert.equal(offlineBundle(app).prebuilt, true)
  writeFileSync(join(app, 'index.html'), '山野小铺')
  assert.equal(offlineBundle(app).prebuilt, false)
})

test('课程包不收测试文件：tests/ 文件夹和 *.test.* 都排除，程序文件照收', () => {
  for (const rel of ['scripts/tests/kb-scan.test.mjs', 'modules/pa/tests/kb.test.ts', 'template/scripts/offline.test.mjs', 'template/server/services/findings-file.test.ts', 'scripts/tests/fixtures/status-map-cases.json'])
    assert.equal(packagedFile(rel), false, rel)
  for (const rel of ['SKILL.md', 'template/scripts/offline.mjs', 'template/server/index.ts', 'scripts/kb-rules.json', 'references/测试与验收.md', 'template/src/latest.ts'])
    assert.equal(packagedFile(rel), true, rel)
})
