import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

export const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')
export const platformKey = process.platform + '-' + process.arch

// 只要网页的构建输入变了（例如已加 PA 模块），就在现场使用随包工具重新构建。
/** 课程包收不收这个文件（相对仓库根目录）：测试（tests/ 文件夹、*.test.*）不进包，安装和升级都不用它们 */
export function packagedFile(rel) {
  const parts = rel.replace(/\\/g, '/').split('/')
  return !parts.includes('tests') && !/\.test\.[^.\/]+$/.test(parts[parts.length - 1])
}

export function buildFingerprint(app) {
  const hash = createHash('sha256')
  function collect(rel) {
    const file = join(app, rel)
    if (statSync(file).isDirectory()) {
      for (const name of readdirSync(file).sort()) collect(rel + '/' + name)
    } else hash.update(rel + '\0' + sha256(file) + '\0')
  }
  for (const name of readdirSync(app).sort()) {
    if (['src', 'public', 'shared', 'index.html', 'components.json', 'package.json', 'vite.config.ts'].includes(name) || /^tsconfig.*\.json$/.test(name)) collect(name)
  }
  return hash.digest('hex')
}

export function offlineBundle(app) {
  const dir = join(app, 'offline')
  if (!existsSync(dir)) return null
  const manifest = join(dir, 'manifest.json')
  if (!existsSync(manifest)) throw new Error('离线包缺少 manifest.json')
  const meta = JSON.parse(readFileSync(manifest, 'utf8'))
  if (meta.platform !== platformKey) throw new Error(`离线包为 ${meta.platform}，这台电脑需要 ${platformKey}`)
  if (meta.lock !== sha256(join(app, 'package-lock.json'))) throw new Error('离线包与当前依赖锁文件不一致，请换用同一版课程包')
  const archive = join(dir, 'dependencies.tgz')
  if (!existsSync(archive) || sha256(archive) !== meta.sha256) throw new Error('离线包校验失败，请重新复制完整课程包')
  return { archive, prebuilt: buildFingerprint(app) === meta.frontend }
}

export function restoreOffline(app, bundle) {
  const lock = join(app, '.offline-install')
  mkdirSync(lock) // 禁止两个离线安装同时换目录
  const stage = mkdtempSync(join(lock, 'unpack-'))
  const replaced = [], installed = []
  try {
    execFileSync('tar', ['-xf', bundle.archive, '-C', stage])
    for (const file of ['dist/index.html', 'node_modules/hono/package.json']) {
      if (!existsSync(join(stage, file))) throw new Error('离线包缺少 ' + file)
    }
    if (bundle.prebuilt) {
      // 复制模板会刷新源码时间。内容指纹已相符，用本次恢复时间供体检判断后续改动。
      const now = new Date()
      utimesSync(join(stage, 'dist/index.html'), now, now)
    }
    for (const name of bundle.prebuilt ? ['node_modules', 'dist'] : ['node_modules']) {
      if (existsSync(join(app, name))) {
        renameSync(join(app, name), join(lock, name))
        replaced.push(name)
      }
      renameSync(join(stage, name), join(app, name))
      installed.push(name)
    }
  } catch (error) {
    for (const name of installed.reverse()) rmSync(join(app, name), { recursive: true })
    for (const name of replaced.reverse()) renameSync(join(lock, name), join(app, name))
    throw error
  } finally { rmSync(lock, { recursive: true, force: true }) }
}
