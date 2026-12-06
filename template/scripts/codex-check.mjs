import { isMain } from './is-main.mjs'
// 找本机 Codex（2026-10-15）：把工作台接进 Codex（scripts/codex-plugin.mjs）和页面里的 AI 助手都要靠它。体检、搭建、工作台服务都用这一份。
// 先找命令行 codex，再找 Codex 桌面版自带的那一个；找到了再看有没有登录。只读，不改任何东西。
// 普通 JS：老版本 Node 也能跑（install.mjs 要用）。
import { spawn, spawnSync } from 'node:child_process'
import { accessSync, constants, existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join, posix, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'


/** 现在 Codex 桌面版装在哪个应用里（给老板的话里用） */
const APP_NAME = 'Codex（现在装在 ChatGPT 应用里，也可能单独叫 Codex）'
/** 找不到时怎么说：不断言“没装”（2026-11-26 Mac mini 上明明在用，应用叫 ChatGPT.app，旧写法照样说没找到） */
export const NOT_FOUND = '工作台没认出这台电脑上的 Codex 在哪（找过 Codex、ChatGPT 应用和 codex 命令）。在用 Codex 的话，在 Codex 里说一句“把工作台接进 Codex”，工作台会记下它的位置；还没装就先装好 ' + APP_NAME
/** 这台电脑在用 Codex：有 ~/.codex（或 CODEX_HOME）。在用就不说“没装”，只说工作台没认出命令在哪 */
const codexUsed = (env) => existsSync(env.CODEX_HOME || join(env.HOME || env.USERPROFILE || os.homedir(), '.codex'))

/** 系统级的位置（不在家目录里的）；测试里可以去掉 */
const SYSTEM_PREFIX = /^\/(Applications|opt|usr)\//

/**
 * 可能的位置：环境变量指定的 → PATH 里的 codex → Codex 桌面版自带的（/Applications、~/Applications；
 * 自带的 bin/codex 只是转到 CodexCLI.app 的小脚本，CodexCLI.app 里那个也直接认）→ 命令行装的常见位置（Homebrew、npm、~/.local）。
 * Windows：桌面版是应用商店（MSIX）装的，另见 msixCodex（2026-12-06 Windows 10 内测核对过位置）。
 */
/** 一个应用包里自带的 codex：bin/codex 是转到 CodexCLI.app 的小脚本，CodexCLI.app 里那个也直接认 */
const inBundle = (app) => [join(app, 'Contents', 'Resources', 'codex-cli', 'bin', 'codex'), join(app, 'Contents', 'Resources', 'codex-cli', 'CodexCLI.app', 'Contents', 'MacOS', 'codex')]
/**
 * 应用文件夹里带着 Codex 命令行的应用：Codex.app、ChatGPT.app（2026-11 起 Codex 桌面版就是 ChatGPT.app，包名还是 com.openai.codex）排前面，
 * 再看别的名字的 .app 里有没有 codex-cli（改名了也认；ChatGPT Classic、Atlas 里没有，不算）
 */
function appBundles(dir) {
  let names = []
  try { names = readdirSync(dir).filter((n) => n.endsWith('.app')) } catch { /* 没有这个文件夹 */ }
  const first = ['Codex.app', 'ChatGPT.app']
  const order = [...first, ...names.filter((n) => !first.includes(n)).sort()]
  return order.filter((n) => first.includes(n) || existsSync(join(dir, n, 'Contents', 'Resources', 'codex-cli'))).flatMap((n) => inBundle(join(dir, n)))
}

export function codexCandidates(env = process.env, platform = process.platform) {
  const win = platform === 'win32'
  const P = win ? win32 : posix
  const names = win ? ['codex.exe', 'codex.cmd', 'codex'] : ['codex']
  const fromPath = (env.PATH || env.Path || '').split(win ? ';' : delimiter).filter(Boolean).flatMap((d) => names.map((n) => P.join(d, n)))
  const home = (win ? env.USERPROFILE || env.HOME : env.HOME || env.USERPROFILE) || os.homedir()
  const local = env.LOCALAPPDATA || P.join(home, 'AppData', 'Local')
  const app = win
    ? [P.join(local, 'Programs', 'Codex', 'resources', 'codex-cli', 'bin', 'codex.exe'), P.join(local, 'Programs', 'Codex', 'resources', 'codex.exe')]
    : [...appBundles('/Applications'), ...appBundles(join(home, 'Applications'))]
  const cli = win ? [P.join(env.APPDATA || P.join(home, 'AppData', 'Roaming'), 'npm', 'codex.cmd')]
    : ['/opt/homebrew/bin/codex', '/usr/local/bin/codex', join(home, '.local', 'bin', 'codex'), join(home, '.npm-global', 'bin', 'codex'), join(home, '.bun', 'bin', 'codex'), join(home, '.volta', 'bin', 'codex')]
  return [...new Set([env.WORKBENCH_CODEX_BIN, env.CODEX_BIN?.trim(), ...fromPath, ...app, ...cli, ...configCliPath(env, home)].filter(Boolean))]
}

/** Codex 桌面版自己写在配置里的命令位置（config.toml 里的 CODEX_CLI_PATH = "…"）：桌面版改了安装位置也跟得上 */
function configCliPath(env, home) {
  // 读的是这台电脑上真的文件，用本机的路径写法
  const file = env.CODEX_HOME ? join(env.CODEX_HOME, 'config.toml') : join(home, '.codex', 'config.toml')
  let text = ''
  try { text = readFileSync(file, 'utf8') } catch { return [] }
  const m = text.match(/^\s*CODEX_CLI_PATH\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')/m)
  if (!m) return []
  try { return [m[1].startsWith("'") ? m[1].slice(1, -1) : JSON.parse(m[1])] } catch { return [] }
}

/**
 * Windows 上应用商店（MSIX）装的 Codex 桌面版（2026-12-06 Windows 10 内测：OpenAI.Codex_26.928.3736.0_x64__…）：
 * 在 C:\Program Files\WindowsApps\OpenAI.Codex_<版本>_x64__<id>\app\resources\codex.exe。普通用户多半列不了 WindowsApps，
 * 列不了就问一次 Get-AppxPackage。返回 { dir, exe }，没有返回 null。deps 给测试换掉读目录和 PowerShell。
 */
export function msixCodex(env = process.env, platform = process.platform, deps = {}) {
  if (platform !== 'win32') return null
  const P = win32
  const readdir = deps.readdir ?? ((d) => readdirSync(d))
  const powershell = deps.powershell ?? (() => {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation'], { encoding: 'utf8', timeout: 8000, windowsHide: true })
    return r.status === 0 ? r.stdout : ''
  })
  const exeIn = (dir) => ({ dir, exe: P.join(dir, 'app', 'resources', 'codex.exe') })
  const ver = (n) => (n.match(/^OpenAI\.Codex_([\d.]+)_/i)?.[1] ?? '0').split('.').map(Number)
  const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0 }
  for (const base of [...new Set([env.ProgramW6432, env.ProgramFiles, 'C:\\Program Files'].filter(Boolean))]) {
    let names = null
    try { names = readdir(P.join(base, 'WindowsApps')) } catch { /* 普通用户没权限列这个文件夹 */ }
    const hit = (names ?? []).filter((n) => /^OpenAI\.Codex_.*_(x64|arm64|neutral)__/i.test(n)).sort(newer)[0]
    if (hit) return exeIn(P.join(base, 'WindowsApps', hit))
    if (names) break
  }
  let out = ''
  try { out = String(powershell() ?? '') } catch { /* 问不出来 */ }
  const dir = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean)
  return dir ? exeIn(dir) : null
}

/** 找到过的位置记在工作台的数据文件夹里（程序文件夹旁边的“数据”；搭建、接进 Codex 时在对话里找到的，工作台服务以后照着用） */
export const REMEMBER_FILE = process.env.WORKBENCH_DB ? join(dirname(process.env.WORKBENCH_DB), 'codex-bin.txt') : fileURLToPath(new URL('../../数据/codex-bin.txt', import.meta.url))
const remembered = (file) => { try { const p = readFileSync(file, 'utf8').trim(); return p || null } catch { return null } }
/** 记下 Codex 的位置（接进 Codex 时找到的也记，工作台服务照着用） */
export function rememberCodex(bin, file = REMEMBER_FILE) { remember(file, bin) }
function remember(file, bin) {
  if (!file || remembered(file) === bin) return
  // 只写进已经有的数据文件夹（在模板仓库里直接跑时不凭空建文件夹）
  try { if (existsSync(dirname(file))) writeFileSync(file, `${bin}\n`) } catch { /* 记不下不影响这一次 */ }
}
/** Mac 上桌面版不在常见位置（比如挪到了别的文件夹）：按桌面版的编号问一次聚焦搜索 */
function spotlightApps() {
  if (process.platform !== 'darwin') return []
  const r = spawnSync('mdfind', ["kMDItemCFBundleIdentifier == 'com.openai.codex'"], { encoding: 'utf8', timeout: 3000 })
  return r.status === 0 ? r.stdout.split('\n').map((s) => s.trim()).filter((s) => s.endsWith('.app')).flatMap(inBundle) : []
}

/** 应用商店版在 WindowsApps 里：文件在，但外部程序常常运行不了（“拒绝访问”），要真跑一次 --version 才知道。结果记在内存里 */
const msixRun = new Map()
const inWindowsApps = (p) => /[\\/]WindowsApps[\\/]/i.test(p)
function canRunDefault(p, platform) {
  if (!runnable(p, platform)) return false
  if (platform !== 'win32' || !inWindowsApps(p)) return true
  if (!msixRun.has(p)) {
    const r = spawnSync(p, ['--version'], { encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    msixRun.set(p, r.status === 0)
  }
  return msixRun.get(p)
}

/**
 * 同步找 codex 程序（工作台服务里各模块调 codex exec 用这一个）：候选里第一个能跑的 → 记下的位置 → 聚焦搜索（Mac）→ 应用商店版（Windows，能运行才用）。
 * 找到了就记下来。找不到返回 null，跟老板说 notFoundText()。
 * opts.platform、opts.msix（{dir, exe} 或 null）、opts.canRun 给测试模拟 Windows 用。
 */
export function findCodexBin(env = process.env, opts = {}) {
  return locate(env, opts).bin
}

function locate(env, opts) {
  const platform = opts.platform ?? process.platform
  const canRun = opts.canRun ?? ((p) => canRunDefault(p, platform))
  const file = opts.remember === undefined ? REMEMBER_FILE : opts.remember
  const list = codexCandidates(env, platform).filter((p) => opts.system !== false || !SYSTEM_PREFIX.test(p))
  const saved = file ? remembered(file) : null
  let bin = list.find(canRun) ?? (saved && canRun(saved) ? saved : null) ?? (opts.spotlight === false || platform !== 'darwin' ? null : spotlightApps().find(canRun) ?? null)
  let msix = null
  if (!bin && platform === 'win32') {
    msix = opts.msix === undefined ? msixCodex(env, platform) : opts.msix
    if (msix && canRun(msix.exe)) { bin = msix.exe; msix = null }
  }
  if (bin) remember(file, bin)
  return { bin, msix }
}

function runnable(p, platform = process.platform) {
  try { accessSync(p, platform === 'win32' ? constants.F_OK : constants.X_OK); return existsSync(p) } catch { return false }
}

/** 应用商店版认出来了但运行不了时怎么说（找不到命令时各模块都用这一句） */
const MSIX_DETAIL = (m) => `认出了 Codex 桌面版（Windows 应用商店方式安装，在 ${m.dir}），但 Windows 不让别的程序直接运行它里面的 codex 命令`
const MSIX_FIX = '在 Codex 里用工作台不受影响：在 Codex 里说一句“把工作台接进 Codex”，工作台会直接写 Codex 的配置文件接进去（重开 Codex 生效）。页面里要用 AI（写稿、AI 助手）就另装一个命令行版：在终端运行 npm i -g @openai/codex，再运行 codex login，然后点“重新检查”'
/** 找不到能运行的 codex 时给老板的话：Windows 上认出了应用商店版就说清楚是“运行不了”，不说“没认出” */
export function notFoundText(env = process.env, opts = {}) {
  const platform = opts.platform ?? process.platform
  const msix = opts.msix === undefined ? (platform === 'win32' ? msixCodex(env, platform) : null) : opts.msix
  return msix ? `${MSIX_DETAIL(msix)}。${MSIX_FIX}` : NOT_FOUND
}

/** Windows 上给参数加引号（照 Windows 程序读参数的规矩：引号前的反斜杠翻倍再转义引号，结尾的反斜杠翻倍） */
export function winQuote(a) {
  const s = String(a)
  return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`
}

/**
 * 怎么启动 codex：Windows 上 npm 装的是 codex.cmd，Node 22/24 不让 shell:false 直接跑 .cmd/.bat（报 EINVAL），
 * 要经 cmd.exe /d /s /c，整条命令自己加引号（路径里常有空格和中文）。别的直接跑，不经 shell。
 */
export function codexSpawnPlan(bin, args, platform = process.platform, env = process.env) {
  if (platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
    const line = [bin, ...args].map(winQuote).join(' ')
    return { command: env.ComSpec || env.COMSPEC || 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], options: { shell: false, windowsVerbatimArguments: true } }
  }
  return { command: bin, args: [...args], options: { shell: false } }
}
/** 照 codexSpawnPlan 启动 codex（异步）；options 是 spawn 的其他选项 */
export function spawnCodex(bin, args, options = {}) {
  const plan = codexSpawnPlan(bin, args)
  return spawn(plan.command, plan.args, { ...options, ...plan.options })
}
/** 同上（同步） */
export function spawnCodexSync(bin, args, options = {}) {
  const plan = codexSpawnPlan(bin, args)
  return spawnSync(plan.command, plan.args, { ...options, ...plan.options })
}

/** 跑一个小命令，最多等 8 秒 */
export function small(bin, args, ms = 8000) {
  return new Promise((done) => {
    let out = ''
    let child
    try { child = spawnCodex(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, NO_COLOR: '1' } }) } catch { done({ ok: false, text: '' }); return }
    const timer = setTimeout(() => { try { child.kill() } catch { /* 已退出 */ } done({ ok: false, text: out }) }, ms)
    child.stdout.on('data', (b) => { out = (out + b).slice(-20000) })
    child.stderr.on('data', (b) => { out = (out + b).slice(-20000) })
    child.on('error', () => { clearTimeout(timer); done({ ok: false, text: out }) })
    child.on('close', (code) => { clearTimeout(timer); done({ ok: code === 0, text: out }) })
  })
}

/**
 * 结果：ready 能用；bin 在哪；version；loggedIn；detail 一句人话；fix 怎么办；msix：Windows 上认出了应用商店版但运行不了（{dir, exe}）。
 * 几种情况跟老板怎么说，见 Skill 的 references/接进Codex.md
 */
export async function findCodex(env = process.env, opts = {}) {
  const { bin, msix } = locate(env, opts)
  if (!bin && msix) return { ready: false, bin: null, version: null, loggedIn: false, msix, detail: MSIX_DETAIL(msix), fix: MSIX_FIX }
  if (!bin) return codexUsed(env)
    ? { ready: false, bin: null, version: null, loggedIn: false, detail: '这台电脑在用 Codex，但工作台没认出它的命令在哪（找过 Codex、ChatGPT 应用和 codex 命令）', fix: '在 Codex 里说一句“把工作台接进 Codex”，工作台会记下它的位置，再点“重新检查”' }
    : { ready: false, bin: null, version: null, loggedIn: false, detail: `这台电脑上还没找到 ${APP_NAME}，工作台网页照常能用`, fix: '装好 ChatGPT 应用（里面带 Codex）并登录，再跟 AI 说“把工作台接进 Codex”' }
  let real = bin
  try { real = realpathSync(bin) } catch { /* 用原路径 */ }
  const [ver, login] = await Promise.all([small(real, ['--version']), small(real, ['login', 'status'])])
  const version = ver.ok ? ver.text.trim().split('\n').pop() : null
  if (!ver.ok) return { ready: false, bin: real, version: null, loggedIn: false, detail: `找到了 Codex（${real}），但它没能正常运行`, fix: '打开 Codex（ChatGPT 应用）看看能不能用；不行就更新到最新版' }
  const loggedIn = login.ok && /logged in/i.test(login.text)
  if (!loggedIn) return { ready: false, bin: real, version, loggedIn: false, detail: 'Codex 装好了，但还没登录', fix: '打开 Codex 登录你的 ChatGPT 账号（或在终端运行 codex login），再刷新这一页' }
  return { ready: true, bin: real, version, loggedIn: true, detail: `本机 Codex（${version}）已登录`, fix: null }
}

// 直接运行：node scripts/codex-check.mjs
if (isMain(import.meta.url)) {
  findCodex().then((r) => { console.log(JSON.stringify(r, null, 2)); process.exitCode = r.ready ? 0 : 1 })
}
