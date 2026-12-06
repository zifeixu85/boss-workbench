// 找本机 Codex：桌面版装在哪都认得出（/Applications、~/Applications、自带的 CodexCLI.app），命令行装的常见位置也找；
// 搭建、接进 Codex 时找到过的位置记下来，工作台服务以后照着用（服务起来时 PATH 往往和对话里不一样）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import os from 'node:os'
import { codexCandidates, findCodex, findCodexBin, NOT_FOUND } from './codex-check.mjs'

const onlyUnix = process.platform === 'win32'
const tmp = () => mkdtempSync(join(os.tmpdir(), 'wb-codex-'))
function exe(p) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, '#!/bin/sh\necho codex-cli 0.200.0\n'); chmodSync(p, 0o755); return p }

test('找 Codex：家目录 Applications 里的桌面版、桌面版里的 CodexCLI.app、常见命令行位置都在候选里；CODEX_BIN 也认', { skip: onlyUnix }, () => {
  const home = tmp()
  const list = codexCandidates({ HOME: home, PATH: '', CODEX_BIN: '/指定/codex' })
  assert.equal(list[0], '/指定/codex')
  for (const p of [
    '/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex',
    '/Applications/Codex.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
    join(home, 'Applications/Codex.app/Contents/Resources/codex-cli/bin/codex'),
    '/opt/homebrew/bin/codex', '/usr/local/bin/codex', join(home, '.local/bin/codex'), join(home, '.npm-global/bin/codex'),
  ]) assert.ok(list.includes(p), p)
})

test('PATH 里没有 codex，桌面版装在家目录的 Applications：照样找到，并记下位置；下次候选都不在时照记下的用', { skip: onlyUnix }, () => {
  const home = tmp()
  const remember = join(tmp(), 'codex-bin.txt')
  const app = exe(join(home, 'Applications/Codex.app/Contents/Resources/codex-cli/bin/codex'))
  assert.equal(findCodexBin({ HOME: home, PATH: '' }, { remember, spotlight: false, system: false }), app)
  assert.equal(readFileSync(remember, 'utf8').trim(), app)
  // 换一个空的家目录（服务的环境不一样），还认记下的
  assert.equal(findCodexBin({ HOME: tmp(), PATH: '' }, { remember, spotlight: false, system: false }), app)
})

test('都找不到：返回 null，文案不断言“没装”；记下的位置失效了不用', { skip: onlyUnix }, () => {
  const remember = join(tmp(), 'codex-bin.txt')
  writeFileSync(remember, '/早就删了/codex\n')
  assert.equal(findCodexBin({ HOME: tmp(), PATH: '' }, { remember, spotlight: false, system: false }), null)
  assert.ok(!/^这台电脑上没找到/.test(NOT_FOUND) && /没认出/.test(NOT_FOUND), NOT_FOUND)
  assert.ok(existsSync(remember))
})

// 2026-11-26 Mac mini 实测：Codex 桌面版现在叫 ChatGPT.app（包名还是 com.openai.codex），PATH 里没有 codex。三种都要认：
// 只有 Codex.app、只有 ChatGPT.app、只装了命令行；应用改了名、只要包里带着 codex-cli 也认（ChatGPT Classic、Atlas 这类不带的不算）
const appBin = (home, name) => exe(join(home, 'Applications', `${name}.app`, 'Contents', 'Resources', 'codex-cli', 'bin', 'codex'))
for (const [what, make] of [
  ['只有 Codex.app', (home) => appBin(home, 'Codex')],
  ['只有 ChatGPT.app', (home) => appBin(home, 'ChatGPT')],
  ['应用改了名（包里带 codex-cli）', (home) => appBin(home, 'Codex Beta')],
  ['只装了命令行（~/.local/bin）', (home) => exe(join(home, '.local', 'bin', 'codex'))],
]) {
  test(`找 Codex：${what}`, { skip: onlyUnix }, () => {
    const home = tmp()
    mkdirSync(join(home, 'Applications', 'ChatGPT Classic.app', 'Contents', 'Resources'), { recursive: true })
    const bin = make(home)
    assert.equal(findCodexBin({ HOME: home, PATH: '' }, { remember: null, spotlight: false, system: false }), bin)
  })
}

test('找不到时的说法：在用 Codex（有 ~/.codex）就不说“没装”，说工作台没认出命令在哪、怎么让它记下；没有 ~/.codex 才说去装，并说明现在在 ChatGPT 应用里', { skip: onlyUnix }, async () => {
  const used = tmp()
  mkdirSync(join(used, '.codex'))
  const a = await findCodex({ HOME: used, PATH: '' }, { remember: null, spotlight: false, system: false })
  assert.equal(a.ready, false)
  assert.doesNotMatch(`${a.detail}${a.fix}`, /还不能把工作台接进 Codex|装好 Codex/)
  assert.match(a.detail, /在用 Codex/)
  assert.match(a.fix, /把工作台接进 Codex/)
  const none = await findCodex({ HOME: tmp(), PATH: '' }, { remember: null, spotlight: false, system: false })
  assert.match(`${none.detail}${none.fix}`, /ChatGPT 应用/)
})

// ───────────── Windows（2026-12-06 Windows 10 内测）：桌面版是应用商店（MSIX）装的，在 C:\Program Files\WindowsApps\OpenAI.Codex_<版本>_x64__<id>\app\resources\codex.exe，
// 外部程序直接运行报“拒绝访问”，也没有执行别名；npm 装的命令行是 codex.cmd，Node 22/24 上 shell:false 直接跑 .cmd 报 EINVAL。没有 Windows 机器，用注入的平台和目录模拟。
import { codexSpawnPlan, msixCodex, winQuote, notFoundText } from './codex-check.mjs'

const WIN_ENV = { USERPROFILE: 'C:\\Users\\哆啦', LOCALAPPDATA: 'C:\\Users\\哆啦\\AppData\\Local', APPDATA: 'C:\\Users\\哆啦\\AppData\\Roaming', ProgramFiles: 'C:\\Program Files', PATH: 'C:\\Windows\\system32' }
const PKG = 'OpenAI.Codex_26.928.3736.0_x64__2p2nqsd0c76g0'

test('Windows 候选：桌面版老位置、npm 的 codex.cmd 都在，路径用反斜杠；Codex 配置里写的 CODEX_CLI_PATH 也认', () => {
  const home = tmp()
  writeFileSync(join(home, 'config.toml'), '[mcp_servers.x.env]\nCODEX_CLI_PATH = "C:\\\\Program Files\\\\WindowsApps\\\\X\\\\app\\\\resources\\\\codex.exe"\n')
  const list = codexCandidates({ ...WIN_ENV, CODEX_HOME: home }, 'win32')
  for (const p of ['C:\\Users\\哆啦\\AppData\\Local\\Programs\\Codex\\resources\\codex-cli\\bin\\codex.exe', 'C:\\Users\\哆啦\\AppData\\Roaming\\npm\\codex.cmd', 'C:\\Windows\\system32\\codex.exe', 'C:\\Program Files\\WindowsApps\\X\\app\\resources\\codex.exe']) assert.ok(list.includes(p), p)
  assert.ok(list.every((p) => !p.includes('/')), list.join('\n'))
})

test('认出应用商店版 Codex：能列 WindowsApps 就挑最新的版本；列不了（普通用户常见）就问 Get-AppxPackage', () => {
  const listing = ['Microsoft.WindowsCalculator_1_x64__8wekyb3d8bbwe', 'OpenAI.Codex_26.901.1.0_x64__2p2nqsd0c76g0', PKG]
  const a = msixCodex(WIN_ENV, 'win32', { readdir: () => listing, powershell: () => assert.fail('列得出来就不用问 PowerShell') })
  assert.equal(a.dir, `C:\\Program Files\\WindowsApps\\${PKG}`)
  assert.equal(a.exe, `C:\\Program Files\\WindowsApps\\${PKG}\\app\\resources\\codex.exe`)
  const b = msixCodex(WIN_ENV, 'win32', { readdir: () => { const e = new Error('EPERM'); e.code = 'EPERM'; throw e }, powershell: () => `C:\\Program Files\\WindowsApps\\${PKG}\r\n` })
  assert.equal(b.exe, `C:\\Program Files\\WindowsApps\\${PKG}\\app\\resources\\codex.exe`)
  assert.equal(msixCodex(WIN_ENV, 'win32', { readdir: () => [], powershell: () => '' }), null)
  assert.equal(msixCodex(WIN_ENV, 'darwin'), null, 'Mac 上不找')
})

test('应用商店版运行不了：不说“没找到”，说认出来了、Windows 不让外部运行；在 Codex 里用工作台照样能接（直接写配置），页面里的 AI 要另装命令行版', async () => {
  const msix = { dir: `C:\\Program Files\\WindowsApps\\${PKG}`, exe: `C:\\Program Files\\WindowsApps\\${PKG}\\app\\resources\\codex.exe` }
  const r = await findCodex({ ...WIN_ENV, CODEX_HOME: tmp() }, { platform: 'win32', msix, canRun: () => false, remember: null, spotlight: false })
  assert.equal(r.ready, false)
  assert.equal(r.bin, null)
  assert.deepEqual(r.msix, msix)
  assert.match(r.detail, /应用商店/)
  assert.match(r.detail, /不让别的程序直接运行/)
  assert.match(r.fix, /把工作台接进 Codex/)
  assert.match(r.fix, /npm i -g @openai\/codex/)
  assert.match(notFoundText({ ...WIN_ENV }, { platform: 'win32', msix }), /应用商店/)
  assert.equal(notFoundText({}, { platform: 'darwin', msix: null }), NOT_FOUND)
})

test('应用商店版能运行（以后的版本可能放开）：就用它', () => {
  const msix = { dir: 'C:\\WA\\pkg', exe: 'C:\\WA\\pkg\\app\\resources\\codex.exe' }
  assert.equal(findCodexBin(WIN_ENV, { platform: 'win32', msix, canRun: (p) => p === msix.exe, remember: null, spotlight: false }), msix.exe)
})

test('Windows 上跑 .cmd / .bat：经 cmd.exe /d /s /c，参数逐个加引号（路径里有空格、中文，-c 值里有双引号）；.exe 直接跑不经 shell', () => {
  const plan = codexSpawnPlan('C:\\Users\\哆啦\\AppData\\Roaming\\npm\\codex.cmd', ['exec', '--cd', 'D:\\我的 知识库', '-c', 'approval_policy="never"'], 'win32', { ComSpec: 'C:\\Windows\\system32\\cmd.exe' })
  assert.equal(plan.command, 'C:\\Windows\\system32\\cmd.exe')
  assert.deepEqual(plan.args.slice(0, 3), ['/d', '/s', '/c'])
  assert.equal(plan.args[3], '""C:\\Users\\哆啦\\AppData\\Roaming\\npm\\codex.cmd" "exec" "--cd" "D:\\我的 知识库" "-c" "approval_policy=\\"never\\"""')
  assert.equal(plan.options.windowsVerbatimArguments, true)
  assert.equal(plan.options.shell, false)
  const exe = codexSpawnPlan('C:\\x\\codex.exe', ['--version'], 'win32')
  assert.deepEqual([exe.command, exe.args, exe.options.shell], ['C:\\x\\codex.exe', ['--version'], false])
  const mac = codexSpawnPlan('/usr/local/bin/codex.cmd', ['--version'], 'darwin')
  assert.equal(mac.command, '/usr/local/bin/codex.cmd')
  assert.equal(winQuote('a\\b\\'), '"a\\b\\\\"', '结尾的反斜杠要翻倍，不然吃掉收尾的引号')
})
