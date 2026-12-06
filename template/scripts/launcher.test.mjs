import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { writeMacLauncher, writeWinLauncher, writeLauncher } from './launcher.mjs'

// Windows 上临时文件夹的路径带反斜杠，Mac 启动脚本按规矩不写（反斜杠在 zsh 里不安全）：Mac 的断言只在 Mac / Linux 上跑
const onWin = process.platform === 'win32' && 'Mac 启动脚本的断言只在 Mac / Linux 上跑（Windows 路径带反斜杠，按规矩不写）'

test('Mac 启动文件：放在工作台文件夹里，指到这个工作台的程序、数据库和端口；已经有了不覆盖', { skip: onWin }, () => {
  const root = mkdtempSync(join(os.tmpdir(), 'wb-launch-'))
  const ctx = { app: join(root, '程序'), root, db: join(root, '数据', 'workbench.db'), port: 4527 }
  const file = writeMacLauncher(ctx)
  assert.equal(file, join(root, '启动工作台.command'))
  const s = readFileSync(file, 'utf8')
  assert.match(s, /^#!\/bin\/zsh/)
  assert.ok(s.includes(`cd "${ctx.app}"`))
  assert.ok(s.includes(`WORKBENCH_DB="${ctx.db}"`) && s.includes('PORT=4527') && s.includes('http://127.0.0.1:4527'))
  assert.ok(!s.includes('/api/health'), '不探不存在的地址')
  assert.ok(statSync(file).mode & 0o100, '能双击运行')
  writeFileSync(file, '老板自己改过的')
  assert.equal(writeMacLauncher(ctx), null)
  assert.equal(readFileSync(file, 'utf8'), '老板自己改过的')
})

test('路径里有引号、美元符号的不写（免得启动文件跑错）', () => {
  const root = mkdtempSync(join(os.tmpdir(), 'wb-launch-$x-'))
  assert.equal(writeMacLauncher({ app: join(root, '程序'), root, db: join(root, 'db'), port: 4517 }), null)
  assert.ok(!existsSync(join(root, '启动工作台.command')))
})

test('Windows 启动文件：和 Mac 一样放在知识库根目录，叫“启动工作台.bat”；UTF-8、CRLF、chcp 65001，指到程序、数据库和端口；已经有了不覆盖', () => {
  const root = mkdtempSync(join(os.tmpdir(), 'wb-launch-win-'))
  const ctx = { app: join(root, '工作台', '程序'), root, db: join(root, '工作台', '数据', 'workbench.db'), port: 4527, node: 'C:\\Program Files\\nodejs\\node.exe' }
  const file = writeLauncher(ctx, 'win32')
  assert.equal(file, join(root, '启动工作台.bat'))
  const s = readFileSync(file, 'utf8')
  assert.ok(!s.startsWith('\ufeff'), '不带 BOM')
  const lines = s.split('\r\n')
  assert.equal(lines[0], '@echo off'); assert.equal(lines[1], 'chcp 65001 >nul')
  assert.ok(!/[^\r]\n/.test(s), '全部 CRLF')
  assert.ok(lines.includes(`cd /d "${ctx.app}" || (echo 找不到程序文件夹：${ctx.app}& pause & exit /b 1)`))
  assert.ok(lines.includes(`set "WORKBENCH_ROOT=${root}"`) && lines.includes(`set "WORKBENCH_DB=${ctx.db}"`) && lines.includes('set PORT=4527'))
  assert.ok(lines.includes(`where node >nul 2>nul || set "NODE=${ctx.node}"`), '找不到 PATH 里的 node 就用安装时那一个')
  assert.ok(lines.includes('"%NODE%" server\\index.ts'))
  assert.ok(s.includes('http://127.0.0.1:4527') && !s.includes('/api/health'))
  writeFileSync(file, '老板自己改过的')
  assert.equal(writeWinLauncher(ctx), null)
  assert.equal(readFileSync(file, 'utf8'), '老板自己改过的')
})

test('按平台写：Mac 写 .command、Windows 写 .bat，同一个位置；别的平台不写；Windows 路径里有 % 的不写', () => {
  const root = mkdtempSync(join(os.tmpdir(), 'wb-launch-plat-'))
  const ctx = { app: join(root, '程序'), root, db: join(root, 'db'), port: 4517, node: 'node' }
  assert.equal(writeLauncher(ctx, 'linux'), null)
  if (!onWin) assert.equal(writeLauncher(ctx, 'darwin'), join(root, '启动工作台.command'))
  assert.equal(writeLauncher(ctx, 'win32'), join(root, '启动工作台.bat'))
  const bad = mkdtempSync(join(os.tmpdir(), 'wb-launch-%x-'))
  assert.equal(writeLauncher({ ...ctx, root: bad, app: join(bad, '程序') }, 'win32'), null)
  assert.ok(!existsSync(join(bad, '启动工作台.bat')))
})
