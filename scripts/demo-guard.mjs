// 演示灌入共用的安全检查：然姐、哆啦两套夹具都走这里，保护规则只维护一份。
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, realpathSync, lstatSync, readdirSync } from 'node:fs'
import { resolve, join, dirname, sep } from 'node:path'
import { homedir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'

export const usage = '未写入。仅演示实例：node scripts/demo-seed.mjs --instance /绝对路径/演示库 --demo [--fixture ranjie|dora] [--app /绝对路径/程序]'

/** 解析并核对实例：拒绝主目录、真实 Obsidian、真实 Codex/Claude 目录、仓库模板和含符号链接的内容目录。 */
export function resolveInstance(args) {
  const root = realpathSync(resolve(args.instance))
  const app = realpathSync(resolve(args.app || join(root, '工作台/程序')))
  const home = realpathSync(homedir())
  if ([home, '/', resolve(home, 'Workspace')].includes(root) || root.includes('/iCloud~md~obsidian/') || root === join(home, '.codex') || root.startsWith(join(home, '.codex') + sep) || root === join(home, '.claude') || root.startsWith(join(home, '.claude') + sep)) throw new Error('拒绝把演示数据写进主目录、真实知识库或真实助手目录')
  const packageFile = join(app, 'package.json')
  if (!existsSync(packageFile) || JSON.parse(readFileSync(packageFile, 'utf8')).name !== 'boss-workbench') throw new Error('--app 不是工作台实例')
  if (app === resolve(import.meta.dirname, '../template')) throw new Error('不能给仓库模板灌数据，请先创建演示实例')
  for (const file of ['server/jobs/registry.ts', 'server/modules/pa/demo-fixture.ts', 'server/modules/xhs/works.ts', 'server/modules/codex-chat/hooks.ts']) if (!existsSync(join(app, file))) throw new Error(`先升级并安装 pa、xhs、codex-chat：缺少 ${file}`)
  // 内容路径不允许符号链接；依赖目录只读，不遍历。
  const checkTree = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, e.name)
      if (file === app || e.name === 'node_modules' || e.name === '.git' || e.name === '备份') continue
      if (e.isSymbolicLink()) throw new Error(`演示实例的内容目录含符号链接，请先改用独立副本：${file}`)
      if (e.isDirectory()) checkTree(file)
    }
  }
  checkTree(root)
  return { root, app }
}

/** 实例内相对路径 → 绝对路径；越界或经过符号链接都拒绝。 */
export function makeSafe(root) {
  return (rel) => {
    const p = resolve(root, rel)
    if (!p.startsWith(root + sep)) throw new Error('路径越界')
    for (let q = p; q !== root; q = dirname(q)) if (existsSync(q) && lstatSync(q).isSymbolicLink()) throw new Error(`拒绝写符号链接：${q}`)
    return p
  }
}

/** 建本次备份目录，数据库用 VACUUM INTO 一致性备份。 */
export function beginBackup(safe) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = safe(`工作台/备份/演示灌入前-${stamp}`)
  mkdirSync(backup, { recursive: true })
  const dbPath = safe('工作台/数据/workbench.db')
  if (existsSync(dbPath)) { const d = new DatabaseSync(dbPath); try { d.prepare('VACUUM INTO ?').run(join(backup, 'workbench.db')) } finally { d.close() } }
  return { backup, dbPath }
}

/** 写文件：内容相同不写；覆盖前把旧文件存进备份；记录改动清单。 */
export function makePut(safe, backup, changed) {
  return (rel, text) => {
    const file = safe(rel)
    if (existsSync(file) && readFileSync(file, 'utf8') === text) return
    if (existsSync(file)) { const dst = join(backup, '文件', rel); mkdirSync(dirname(dst), { recursive: true }); if (!existsSync(dst)) copyFileSync(file, dst) }
    mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); changed.push(rel)
  }
}

/** 就算配置漏读，也只指向实例里的空目录，绝不扫描真实 HOME。 */
export function isolateEnv(safe, root, dbPath, day) {
  process.env.WORKBENCH_ROOT = root
  process.env.WORKBENCH_DB = dbPath
  process.env.DEMO_TODAY = day
  process.env.PA_CODEX_HOME = safe('工作台/演示/空Codex')
  process.env.PA_WORKBUDDY_HOME = safe('工作台/演示/空WorkBuddy')
  process.env.PA_CLAUDE_HOME = safe('工作台/演示/空Claude')
  process.env.PA_CLAUDE_APP_DIR = safe('工作台/演示/空ClaudeApp')
  process.env.PA_IMAGE_DIRS = safe('工作台/演示/空图片')
}
