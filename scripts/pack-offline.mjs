#!/usr/bin/env node
// 在目标平台从锁文件干净安装。只收 Git 登记的课程文件，排除运行时数据和测试（tests/、*.test.*）。
import { execFileSync } from 'node:child_process'
import { readFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { buildFingerprint, packagedFile, platformKey, sha256 } from '../template/scripts/offline.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const { values } = parseArgs({ options: { out: { type: 'string' }, 'offline-npm': { type: 'boolean' } } })
if (!values.out || !['darwin-arm64', 'darwin-x64', 'win32-x64'].includes(platformKey))
  throw new Error('请在对应平台运行 node scripts/pack-offline.mjs --out "<成品目录>" [--offline-npm]')
const out = resolve(values.out)
mkdirSync(out, { recursive: true })
const version = JSON.parse(readFileSync(join(root, 'template/package.json'), 'utf8')).version
const result = join(out, `boss-workbench-${version}-${platformKey}.zip`)
if (existsSync(result)) throw new Error('成品已存在：' + result)
const temp = mkdtempSync(join(tmpdir(), 'workbench-release-'))
const staging = mkdtempSync(join(out, '.打包-'))
try {
  const skill = join(temp, 'boss-workbench'), app = join(skill, 'template')
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean)
  // 允许总控提交前从本地工作区打候选包，只补本版明确新增的运行文件。
  for (const rel of new Set([...files, 'scripts/pack-offline.mjs', 'template/scripts/offline.mjs'].filter(packagedFile))) {
    const dest = join(skill, rel)
    mkdirSync(dirname(dest), { recursive: true })
    cpSync(join(root, rel), dest, { preserveTimestamps: true })
  }
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const run = args => execFileSync(npm, args, { cwd: app, stdio: 'inherit', shell: process.platform === 'win32' })
  run(['ci', '--include=dev', '--include=optional', '--no-audit', '--no-fund', ...(values['offline-npm'] ? ['--offline'] : [])])
  run(['run', 'build'])
  const dir = join(app, 'offline'), archive = join(dir, 'dependencies.tgz')
  mkdirSync(dir)
  const env = { ...process.env, COPYFILE_DISABLE: '1' }
  execFileSync('tar', ['-czf', archive, 'node_modules', 'dist'], { cwd: app, env })
  const meta = { platform: platformKey, lock: sha256(join(app, 'package-lock.json')), frontend: buildFingerprint(app), sha256: sha256(archive) }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(meta, null, 2) + '\n')
  for (const name of ['node_modules', 'dist']) rmSync(join(app, name), { recursive: true })
  const zip = join(staging, 'course.zip')
  // 中文文件名要标 UTF-8，否则 Windows 自带解压会乱码
  execFileSync('tar', ['--options', 'zip:hdrcharset=UTF-8', '-acf', zip, 'boss-workbench'], { cwd: temp, env })
  renameSync(zip, result)
  console.log(JSON.stringify({ result, dependenciesBytes: statSync(archive).size, fullBytes: statSync(result).size, ...meta }))
} finally {
  rmSync(temp, { recursive: true, force: true })
  rmSync(staging, { recursive: true, force: true })
}
