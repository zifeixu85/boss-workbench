#!/usr/bin/env node
// 把工作台接进 Codex（2026-11-12）：生成一个本地 Codex 插件，装进这台电脑的 Codex。
// 老板说“把工作台接进 Codex”，就在程序文件夹里运行：
//
//   node scripts/codex-plugin.mjs install [--port 4517]   生成插件目录 → 加本地插件市场 → 装插件（重复运行 = 重新接一次）
//   node scripts/codex-plugin.mjs uninstall               从 Codex 里拿掉（工作台和数据不动，插件目录留着）
//   node scripts/codex-plugin.mjs status [--json]         接上没有、指向哪个工作台、工作台在不在运行
//   node scripts/codex-plugin.mjs build [--port 4517]     只生成插件目录，不动 Codex（搭建时 install.mjs 会调）
//
// 插件目录在 程序/Codex插件/（它就是一个本地插件市场）：
//   .agents/plugins/marketplace.json                      市场清单（名字 boss-workbench，指向下面这个插件）
//   plugins/boss-workbench/.codex-plugin/plugin.json      插件清单（显示名、示例提示、版本）
//   plugins/boss-workbench/.mcp.json                      工作台工具：用这台电脑的 node 跑 程序/server/assistant/mcp.ts（绝对路径）
//   plugins/boss-workbench/skills/workbench/SKILL.md      一个短技能：什么时候用、先调哪个工具、更新进展先给老板核对
// 插件只是外壳：页面清单、能读能写的命令、地址都由工作台当场给（workbench_capabilities / workbench_open），
// 所以工作台装了新模块不用重装插件。换了电脑上的 Node、挪了工作台文件夹、改了端口，才要重新 install。
//
// 只动 Codex 自己的配置（经 codex plugin 命令，位置由 CODEX_HOME 决定，默认 ~/.codex），不直接改它的配置文件；
// 例外：Windows 应用商店版 Codex 的命令外部运行不了，改成直接写 config.toml 的 [mcp_servers.boss-workbench] 和短技能（见下面“应用商店版”一节）。
// 测试：WORKBENCH_CODEX_BIN 指向一个假的 codex、CODEX_HOME 指到临时文件夹，就不会碰真的 Codex（见 codex-plugin.test.mjs）。
// 普通 JS：老版本 Node 也能跑起来，告诉你该升级什么。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codexCandidates, msixCodex, rememberCodex } from './codex-check.mjs'
import os from 'node:os'
import { isMain } from './is-main.mjs'

export const MARKETPLACE = 'boss-workbench'
export const PLUGIN = 'boss-workbench'
export const SERVER = 'boss-workbench'
export const OUT_DIR = 'Codex插件'
const SELECTOR = `${PLUGIN}@${MARKETPLACE}`
const NEED = { major: 22, minor: 18 } // 工作台直接运行 .ts，要这个版本以上的 Node
const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'

const real = (p) => { try { return realpathSync(p) } catch { return p } }

export class PluginError extends Error {}
const fail = (msg) => { throw new PluginError(msg) }

/** 上次生成插件时记下的知识库位置、数据库位置、端口（程序/Codex插件/…/.mcp.json）。重新接的时候不用再带环境变量。
 *  只在程序文件夹没挪过时才沿用：挪了以后（插件目录跟着一起挪），记下的还是旧位置，不能再用，只留端口 */
function recorded(app) {
  try {
    const server = JSON.parse(readFileSync(join(app, OUT_DIR, 'plugins', PLUGIN, '.mcp.json'), 'utf8')).mcpServers?.[SERVER] ?? {}
    const env = server.env ?? {}
    const same = real(server.args?.[0] ?? '') === real(join(app, 'server', 'assistant', 'mcp.ts'))
    return same ? { root: env.WORKBENCH_ROOT, db: env.WORKBENCH_DB, port: env.PORT } : { port: env.PORT }
  } catch { return {} }
}

/** 补齐默认值。测试时传 app、env、node、run 换掉。
 *  知识库根目录和数据库位置和 server/db.ts、install.mjs 同一套：参数 → 环境变量 → 上次记下的 → 程序往上两层 */
export function makeContext(o = {}) {
  const env = o.env ?? process.env
  const app = resolve(o.app ?? APP)
  const prev = recorded(app)
  const root = resolve(o.root ?? env.WORKBENCH_ROOT ?? prev.root ?? join(app, '..', '..'))
  const db = o.db ?? env.WORKBENCH_DB ?? prev.db ?? join(root, '工作台', '数据', 'workbench.db')
  const rawPort = o.port ?? env.PORT ?? prev.port ?? 4517
  const port = Number(rawPort)
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail(`端口要写 1 到 65535 之间的数字（现在是“${rawPort}”）`)
  return { node: process.execPath, nodeVersion: process.versions.node, say: console.log, run: realRun, platform: process.platform, ...o, app, root, db, port, env }
}

const realRun = (bin, args, env) => {
  // Windows 上 .cmd / .bat 要经过 cmd 才能跑：参数自己加引号（路径里常有空格和中文）
  const viaShell = isWin && /\.(cmd|bat)$/i.test(bin)
  const quote = (a) => `"${String(a).replace(/"/g, '')}"`
  const r = viaShell
    ? spawnSync(`${quote(bin)} ${args.map(quote).join(' ')}`, { shell: true, encoding: 'utf8', env, windowsHide: true, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawnSync(bin, args, { shell: false, encoding: 'utf8', env, windowsHide: true, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })
  return { ok: r.status === 0, out: `${r.stdout ?? ''}`.trim(), err: `${r.stderr ?? ''}${r.error ? r.error.message : ''}`.trim() }
}

// ───────────────────────────── 生成插件目录

const json = (v) => `${JSON.stringify(v, null, 2)}\n`
const quoteArg = (p) => `"${p}"`

/** 插件里的每个文件（相对插件目录的路径 → 内容）。版本号带内容指纹：内容没变版本不变，变了 Codex 才会重新缓存 */
export function pluginFiles(ctx) {
  const pkg = JSON.parse(readFileSync(join(ctx.app, 'package.json'), 'utf8'))
  // 技能里给的两条命令写全路径：在哪个文件夹里都能跑；知识库位置和端口不用再带（上次记下了）
  const script = join(ctx.app, 'scripts', 'codex-plugin.mjs')
  const command = (verb) => `${quoteArg(ctx.node)} ${quoteArg(script)} ${verb}`
  const skill = readFileSync(join(ctx.app, 'scripts', 'codex-plugin-skill.md'), 'utf8')
    .replaceAll('{{CHECK}}', command('status')).replaceAll('{{INSTALL}}', command('install'))
  const left = skill.match(/\{\{[^}]+\}\}/)
  if (left) fail(`技能模板里还有没填的占位：${left[0]}`)
  const base = `plugins/${PLUGIN}`
  const files = {
    '.agents/plugins/marketplace.json': json({
      name: MARKETPLACE,
      interface: { displayName: '老板工作台' },
      plugins: [{ name: PLUGIN, source: { source: 'local', path: `./plugins/${PLUGIN}` }, policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity' }],
    }),
    [`${base}/.mcp.json`]: json({
      mcpServers: {
        [SERVER]: {
          command: ctx.node,
          args: [join(ctx.app, 'server', 'assistant', 'mcp.ts')],
          env: { WORKBENCH_ROOT: ctx.root, WORKBENCH_DB: ctx.db, PORT: String(ctx.port) },
          // 工具只有几个，常驻可见，不用先搜索
          omit_tools_from: ['deferred'],
        },
      },
    }),
    [`${base}/skills/workbench/SKILL.md`]: skill,
    [`${base}/skills/workbench/agents/openai.yaml`]: [
      'interface:', '  display_name: "老板工作台"', '  short_description: "先看工作台现在有什么，再读、打开页面或更新进展"',
      '  default_prompt: "看看工作台今天我先做哪件事，并在右侧打开今日页。"', '',
    ].join('\n'),
  }
  const stamp = createHash('sha256').update(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}\n${v}`).join('\n')).digest('hex').slice(0, 10)
  const version = `${pkg.version ?? '0.0.0'}+codex.${stamp}`
  files[`${base}/.codex-plugin/plugin.json`] = json({
    name: PLUGIN,
    version,
    description: '老板工作台的 Codex 入口：连接这台电脑上的工作台，先看现在有什么、再读写，在右侧面板打开页面；更新进展先拆成清单给老板核对，确认后再写。',
    // 作者统一写“A梦”（2026-12-01）。Codex 插件列表里显示的开发者是 interface.developerName（没写才用 author.name），两处都写
    author: { name: 'A梦' },
    homepage: 'https://github.com/zifeixu85/boss-workbench',
    repository: 'https://github.com/zifeixu85/boss-workbench',
    license: 'Apache-2.0',
    keywords: ['workbench', 'todos', 'projects', 'clients', 'mcp'],
    skills: './skills/',
    mcpServers: './.mcp.json',
    interface: {
      displayName: '老板工作台',
      shortDescription: '在 Codex 里看工作台、更新进展，页面开在右侧',
      longDescription: '连接这台电脑上的老板工作台（只监听本机）。两个入口工具：workbench_capabilities 看现在有哪些页面、能读什么、能写什么；workbench_open 给出页面地址，用 Codex 右侧面板打开，工作台没在运行会先拉起来。页面和命令由工作台自己登记，装了新模块不用更新插件。更新进展时先把你说的话拆成清单给你核对，你确认后才写进工作台；报价、合同、收款、承诺、改阶段先问你。不发消息、不发布、不付款、不删东西。',
      developerName: 'A梦',
      category: 'Productivity',
      capabilities: ['Read', 'Write'],
      defaultPrompt: ['今天我先做哪件事？', '打开项目页，看看哪个有风险', '更新进展：刚和客户聊完，帮我拆一下'],
      brandColor: '#2E6B55',
    },
  })
  return { files, version }
}

/** 把插件目录写到 程序/Codex插件/；返回目录、版本、改了哪几个文件（内容没变的不重写） */
export const buildPlugin = (o = {}) => build(makeContext(o))
function build(ctx) {
  const [maj, min] = String(ctx.nodeVersion).split('.').map(Number)
  if (maj < NEED.major || (maj === NEED.major && min < NEED.minor)) fail(`Node 版本太旧（现在 ${ctx.nodeVersion}，工作台要 ${NEED.major}.${NEED.minor} 以上）：先升级 Node，再接进 Codex`)
  if (!existsSync(join(ctx.app, 'server', 'assistant', 'mcp.ts'))) fail(`这个文件夹不像工作台的程序（没有 server/assistant/mcp.ts）：${ctx.app}`)
  const { files, version } = pluginFiles(ctx)
  const dir = join(ctx.app, OUT_DIR)
  const changed = []
  for (const [rel, text] of Object.entries(files)) {
    const file = join(dir, rel)
    if (existsSync(file) && readFileSync(file, 'utf8') === text) continue
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text, 'utf8')
    changed.push(rel)
  }
  return { dir, version, changed }
}

// ───────────────────────────── 找能装插件的 Codex

function runnable(p) {
  try { accessSync(p, isWin ? constants.F_OK : constants.X_OK); return existsSync(p) } catch { return false }
}

/** 可能的 Codex，按装插件时的先后：环境变量指定的 → 桌面版自带的（老板用的就是它）→ PATH 里的（可能是很久以前装的旧命令行版） */
export function pluginCodexCandidates(env) {
  const all = codexCandidates(env)
  const bundled = (p) => /codex-cli[\\/]bin[\\/]/i.test(p)
  const first = env.WORKBENCH_CODEX_BIN ? [env.WORKBENCH_CODEX_BIN] : []
  return [...new Set([...first, ...all.filter(bundled), ...all])]
}

/** 找一个认 plugin 命令的 Codex。老版本没有 plugin 命令，跳过往下找 */
export function findPluginCodex(ctx) {
  const tried = []
  for (const bin of [...new Set((ctx.candidates ?? pluginCodexCandidates(ctx.env)).filter(runnable).map(real))]) {
    const r = ctx.run(bin, ['plugin', 'marketplace', 'list'], ctx.env)
    if (r.ok) { if (ctx.remember !== null) rememberCodex(bin, ctx.remember); return { bin, tried, marketplaces: r.out } }
    tried.push(bin)
  }
  return { bin: null, tried, marketplaces: '' }
}

const noCodex = (found) => (found.tried.length
  ? `这台电脑上的 Codex 版本太旧，还不能装插件（试过：${found.tried.join('、')}）。把 Codex（ChatGPT 应用）更新到最新，再说一次“把工作台接进 Codex”`
  : '工作台没认出这台电脑上的 Codex 在哪（找过 Codex、ChatGPT 应用和 codex 命令）。装好 ChatGPT 应用（里面带 Codex）并登录，再说一次“把工作台接进 Codex”')

/** 市场清单里 boss-workbench 那一行指向哪个文件夹（没加过返回 null）。codex 的输出是“名字 + 根目录”一行一条 */
export function marketplaceRoot(listing) {
  for (const line of String(listing).split('\n')) {
    const m = line.trim().match(/^(\S+)\s+(.+)$/)
    if (m && m[1] === MARKETPLACE) return m[2].trim()
  }
  return null
}

/** 插件装没装、开没开。只查本地这一个市场：不带 --marketplace 时 Codex 会先同步远程插件目录，
 *  新环境里第一次要一分多钟（2026-11-12 实测 71 秒）。查不出来（老版本不认这个参数、输出读不懂）时 known 为 false */
function pluginState(ctx, bin) {
  for (const args of [['plugin', 'list', '--json', '--marketplace', MARKETPLACE], ['plugin', 'list', '--json']]) {
    const r = ctx.run(bin, args, ctx.env)
    if (!r.ok) continue
    try {
      const hit = (JSON.parse(r.out).installed ?? []).find((p) => p.pluginId === SELECTOR || (p.name === PLUGIN && p.marketplaceName === MARKETPLACE))
      return { known: true, installed: !!hit && hit.installed !== false, enabled: !!hit && hit.enabled !== false, version: hit?.version ?? null }
    } catch { /* 换下一种查法 */ }
  }
  return { known: false, installed: false, enabled: false, version: null }
}

// ───────────────────────────── 应用商店版 Codex：直接写配置文件接进去
// Windows 上 Codex 桌面版是应用商店（MSIX）装的，外部程序运行它的 codex 命令报“拒绝访问”，codex plugin 用不上（2026-12-06 Windows 10 内测）。
// 这时只做靠写 Codex 自己的配置文件就能完成的部分：config.toml 里加 [mcp_servers.boss-workbench]（工作台工具），
// 短技能放进 CODEX_HOME/skills/boss-workbench-codex。改之前把原 config.toml 备份一份。插件的显示名、图标这些只有插件安装才有，这里没有。

export const CONFIG_SKILL_DIR = 'boss-workbench-codex'
const codexHomeOf = (ctx) => ctx.env.CODEX_HOME || join(ctx.env.USERPROFILE || ctx.env.HOME || os.homedir(), '.codex')
const configFile = (ctx) => join(codexHomeOf(ctx), 'config.toml')
const tomlStr = (v) => JSON.stringify(String(v)) // JSON 的字符串写法就是合法的 TOML 基本字符串（反斜杠、引号都转义了）
const OUR_HEADER = new RegExp(`^\\s*\\[\\s*mcp_servers\\s*\\.\\s*(?:${SERVER}|"${SERVER}")\\s*(?:\\]|\\.)`)
const MARK = '# 老板工作台'

/** 去掉 config.toml 里工作台那一段（[mcp_servers.boss-workbench] 和它的子小节，连同上面那行说明），别的原样留着 */
export function stripWorkbenchBlock(text) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const out = []
  let skipping = false
  for (const line of lines) {
    if (/^\s*\[/.test(line)) skipping = OUR_HEADER.test(line)
    if (skipping) continue
    out.push(line)
  }
  // 说明行（在我们那段上面）也拿掉；末尾多出来的空行收一收
  const kept = out.filter((l) => !l.startsWith(`${MARK}（`))
  while (kept.length > 1 && kept.at(-1) === '' && kept.at(-2) === '') kept.pop()
  return kept.join(nl)
}

/** config.toml 里工作台那一段指向哪个 mcp.ts（没有返回 null） */
export function configBlockTarget(text) {
  let inside = false
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) inside = /^\s*\[\s*mcp_servers\s*\.\s*(?:boss-workbench|"boss-workbench")\s*\]/.test(line)
    else if (inside) {
      const m = line.match(/^\s*args\s*=\s*(\[.*\])\s*$/)
      if (m) { try { return JSON.parse(m[1])[0] ?? null } catch { return null } }
    }
  }
  return null
}

function configBlock(ctx, nl) {
  const env = { WORKBENCH_ROOT: ctx.root, WORKBENCH_DB: ctx.db, PORT: String(ctx.port) }
  return [
    `${MARK}（由工作台程序的 scripts/codex-plugin.mjs 写入：这台电脑的 Codex 命令运行不了，没走插件安装；重新接、拿掉都用这个脚本）`,
    `[mcp_servers.${SERVER}]`,
    `command = ${tomlStr(ctx.node)}`,
    `args = [${tomlStr(join(ctx.app, 'server', 'assistant', 'mcp.ts'))}]`,
    `env = { ${Object.entries(env).map(([k, v]) => `${k} = ${tomlStr(v)}`).join(', ')} }`,
    '',
  ].join(nl)
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')

/** 能不能改走写配置：Windows，认出了应用商店版，或者这台电脑在用 Codex（有 CODEX_HOME / ~/.codex） */
function configFallback(ctx) {
  if (ctx.platform !== 'win32') return null
  const msix = ctx.msix === undefined ? msixCodex(ctx.env, ctx.platform) : ctx.msix
  return msix || existsSync(codexHomeOf(ctx)) ? { msix } : null
}

function installViaConfig(ctx, built, why) {
  const file = configFile(ctx)
  mkdirSync(dirname(file), { recursive: true })
  const had = existsSync(file)
  const old = had ? readFileSync(file, 'utf8') : ''
  const nl = old.includes('\r\n') ? '\r\n' : '\n'
  const rest = stripWorkbenchBlock(old)
  const next = `${rest}${rest && !rest.endsWith(nl) ? nl : ''}${rest.trim() ? nl : ''}${configBlock(ctx, nl)}`
  let backup = null
  if (had && next !== old) { backup = `${file}.bak-workbench-${stamp()}`; copyFileSync(file, backup) }
  if (next !== old) writeFileSync(file, next, 'utf8')
  const files = pluginFiles(ctx).files
  const skillDir = join(codexHomeOf(ctx), 'skills', CONFIG_SKILL_DIR)
  mkdirSync(join(skillDir, 'agents'), { recursive: true })
  writeFileSync(join(skillDir, 'SKILL.md'), files[`plugins/${PLUGIN}/skills/workbench/SKILL.md`], 'utf8')
  writeFileSync(join(skillDir, 'agents', 'openai.yaml'), files[`plugins/${PLUGIN}/skills/workbench/agents/openai.yaml`], 'utf8')
  ctx.say(why.msix
    ? `这台电脑的 Codex 是 Windows 应用商店方式装的（${why.msix.dir}），Windows 不让别的程序运行它里面的 codex 命令，所以没走插件安装，改成直接写 Codex 的配置文件。`
    : '这台电脑的 Codex 命令运行不了，所以没走插件安装，改成直接写 Codex 的配置文件。')
  ctx.say(`接好了：在 ${file} 里加了工作台工具“${SERVER}”${backup ? `（改之前的原文件备份在 ${backup}）` : ''}，短技能放在 ${skillDir}。`)
  ctx.say('把 Codex 完全退出再打开（右下角托盘里也退出），新开一个对话，说一句“今天我先做哪件事？”试试；在 Codex 的设置 → MCP 里能看到 boss-workbench。以后要拿掉：node scripts/codex-plugin.mjs uninstall')
  return { ...built, codex: null, mode: 'config', config: file, backup, replaced: null }
}

/** 拿掉写进配置的那一段和短技能；返回原来有没有 */
function removeConfig(ctx) {
  const file = configFile(ctx)
  const skillDir = join(codexHomeOf(ctx), 'skills', CONFIG_SKILL_DIR)
  let had = false
  if (existsSync(file)) {
    const old = readFileSync(file, 'utf8')
    const next = stripWorkbenchBlock(old)
    if (next !== old) { copyFileSync(file, `${file}.bak-workbench-${stamp()}`); writeFileSync(file, next, 'utf8'); had = true }
  }
  if (existsSync(join(skillDir, 'SKILL.md'))) { rmSync(skillDir, { recursive: true, force: true }); had = true }
  return had
}

/** 写进配置的那一段在不在、是不是指向这个工作台 */
function configState(ctx) {
  try {
    const target = configBlockTarget(readFileSync(configFile(ctx), 'utf8'))
    return { present: !!target, here: !!target && real(target) === real(join(ctx.app, 'server', 'assistant', 'mcp.ts')), target }
  } catch { return { present: false, here: false, target: null } }
}

// ───────────────────────────── 装、卸、看

export function installPlugin(o = {}) {
  const ctx = makeContext(o)
  const built = build(ctx)
  ctx.say(`插件目录：${built.dir}${built.changed.length ? `（更新了 ${built.changed.length} 个文件）` : '（已经是最新的）'}`)
  const found = findPluginCodex(ctx)
  if (!found.bin) {
    const why = !found.tried.length && configFallback(ctx)
    if (why) return installViaConfig(ctx, built, why)
    fail(noCodex(found))
  }
  // 以前在命令运行不了时写过配置，现在能走插件了：拿掉那一段，免得工具出现两份
  if (configState(ctx).present && removeConfig(ctx)) ctx.say('以前直接写进 Codex 配置的工作台工具拿掉了，改用插件（原配置留了备份）。')
  const before = marketplaceRoot(found.marketplaces)
  if (before && real(before) !== real(built.dir)) ctx.say(`Codex 里原来接的是另一个工作台（${before}），这次换成这一个。`)
  // 重新接一次：先拿掉旧的再加（没装过时这两步会失败，不要紧）
  if (before) {
    ctx.run(found.bin, ['plugin', 'remove', SELECTOR], ctx.env)
    ctx.run(found.bin, ['plugin', 'marketplace', 'remove', MARKETPLACE], ctx.env)
  }
  const add = ctx.run(found.bin, ['plugin', 'marketplace', 'add', built.dir], ctx.env)
  if (!add.ok) fail(`没能把插件目录加进 Codex：${add.err || add.out}`)
  const inst = ctx.run(found.bin, ['plugin', 'add', SELECTOR], ctx.env)
  if (!inst.ok) fail(`没能装上插件：${inst.err || inst.out}`)
  // 回查一遍；清单查不出来（known 为 false）不算失败：上面两步 Codex 都说成功了
  const state = pluginState(ctx, found.bin)
  if (state.known && !state.installed) fail('装完以后在 Codex 的插件清单里没看到“老板工作台”。运行 node scripts/codex-plugin.mjs status 看看；不行就把 Codex 更新到最新再试')
  ctx.say(`接好了：老板工作台插件 ${built.version}（用的 Codex：${found.bin}）。`)
  ctx.say('把 Codex（ChatGPT 应用）关掉重开一次，新开一个对话，说一句“今天我先做哪件事？”试试；工作台会开在右边。')
  return { ...built, codex: found.bin, replaced: before && real(before) !== real(built.dir) ? before : null }
}

export function uninstallPlugin(o = {}) {
  const ctx = makeContext(o)
  const found = findPluginCodex(ctx)
  const fromConfig = removeConfig(ctx)
  if (!found.bin) {
    if (fromConfig) { ctx.say('已经从 Codex 的配置里拿掉老板工作台（原配置留了备份）。工作台和数据都没动；重开 Codex 后生效。以后再接：node scripts/codex-plugin.mjs install'); return { removed: true } }
    if (configFallback(ctx)) { ctx.say('Codex 里本来就没接老板工作台，没有要拿掉的。'); return { removed: false } }
    fail(noCodex(found))
  }
  const had = !!marketplaceRoot(found.marketplaces) || pluginState(ctx, found.bin).installed
  ctx.run(found.bin, ['plugin', 'remove', SELECTOR], ctx.env)
  ctx.run(found.bin, ['plugin', 'marketplace', 'remove', MARKETPLACE], ctx.env)
  const left = !!marketplaceRoot(ctx.run(found.bin, ['plugin', 'marketplace', 'list'], ctx.env).out)
  if (left) fail('没能从 Codex 里拿掉老板工作台插件。打开 Codex 的插件设置手动移除，或者把 Codex 更新到最新再试')
  ctx.say(had || fromConfig ? '已经从 Codex 里拿掉老板工作台插件。工作台和数据都没动；重开 Codex 后生效。以后再接：node scripts/codex-plugin.mjs install' : 'Codex 里本来就没接老板工作台插件，没有要拿掉的。')
  return { removed: had || fromConfig }
}

async function workbenchUp(port) {
  try { const r = await fetch(`http://127.0.0.1:${port}/api/settings`, { signal: AbortSignal.timeout(1500) }); return r.ok } catch { return false }
}

export async function pluginStatus(o = {}) {
  const ctx = makeContext(o)
  const dir = join(ctx.app, OUT_DIR)
  const mcpFile = join(dir, 'plugins', PLUGIN, '.mcp.json')
  const out = { dir, generated: existsSync(mcpFile), fresh: false, node_ok: null, codex: null, marketplace: null, points_here: false, installed: false, enabled: false, port: ctx.port, running: false, problems: [] }
  if (out.generated) {
    try {
      const want = pluginFiles(ctx).files
      out.fresh = Object.entries(want).every(([rel, text]) => existsSync(join(dir, rel)) && readFileSync(join(dir, rel), 'utf8') === text)
      const server = JSON.parse(readFileSync(mcpFile, 'utf8')).mcpServers?.[SERVER] ?? {}
      out.node_ok = runnable(server.command ?? '')
      out.port = Number(server.env?.PORT ?? ctx.port)
      if (!out.node_ok) out.problems.push(`插件里记的 Node 不在了（${server.command}）：重新运行 node scripts/codex-plugin.mjs install`)
      else if (!out.fresh) out.problems.push('工作台更新过，或者文件夹、端口变了，插件目录还是旧的：重新运行 node scripts/codex-plugin.mjs install')
    } catch (err) { out.problems.push(`插件目录读不出来（${err.message}）：重新运行 node scripts/codex-plugin.mjs install`) }
  } else out.problems.push('还没生成插件目录：运行 node scripts/codex-plugin.mjs install')
  const found = findPluginCodex(ctx)
  out.codex = found.bin
  const cfg = configState(ctx)
  out.mode = 'plugin'
  if (!found.bin && cfg.present) {
    // 命令运行不了，以前直接写了配置：认这一段
    out.mode = 'config'
    out.installed = cfg.here
    out.enabled = cfg.here
    if (!cfg.here) out.problems.push(`Codex 配置里接的是另一个工作台（${cfg.target}）：要换成这一个，运行 node scripts/codex-plugin.mjs install`)
    else out.problems = out.problems.filter((p) => !/插件目录/.test(p)) // 写配置的接法不用插件目录
  } else if (!found.bin) {
    const why = !found.tried.length && configFallback(ctx)
    out.problems.push(why ? `${why.msix ? 'Codex 是 Windows 应用商店方式装的，外部运行不了它的 codex 命令' : 'Codex 命令运行不了'}，还没接：运行 node scripts/codex-plugin.mjs install，会直接写 Codex 的配置文件接进去` : noCodex(found))
  } else {
    out.marketplace = marketplaceRoot(found.marketplaces)
    out.points_here = !!out.marketplace && real(out.marketplace) === real(dir)
    const state = pluginState(ctx, found.bin)
    out.installed = state.installed && out.points_here
    out.enabled = out.installed && state.enabled
    if (out.marketplace && !out.points_here) out.problems.push(`Codex 里接的是另一个工作台（${out.marketplace}）：要换成这一个，运行 node scripts/codex-plugin.mjs install`)
    else if (!out.marketplace || (state.known && !state.installed)) out.problems.push('还没接进 Codex：运行 node scripts/codex-plugin.mjs install')
    else if (!state.known) out.problems.push('没能从 Codex 查到插件清单（Codex 可能要更新）：重新运行 node scripts/codex-plugin.mjs install 试试')
    else if (!state.enabled) out.problems.push('插件装着但被关掉了：在 Codex 的插件设置里打开“老板工作台”')
    else if (out.fresh && state.version && state.version !== pluginFiles(ctx).version) out.problems.push(`Codex 里装的还是旧的一版（${state.version}）：重新运行 node scripts/codex-plugin.mjs install`)
  }
  out.running = await workbenchUp(out.port)
  return out
}

function statusText(s) {
  const yes = (b) => (b ? '✓' : '✗')
  return [
    `${yes(s.generated && s.fresh)} 插件目录：${s.generated ? `${s.dir}${s.fresh ? '' : '（旧的）'}` : '还没生成'}`,
    s.mode === 'config' ? `✓ Codex：命令运行不了，直接写在 Codex 配置里` : `${yes(!!s.codex)} Codex：${s.codex ?? '没找到能装插件的 Codex'}`,
    `${yes(s.installed && s.enabled)} 接进 Codex：${s.installed ? (s.enabled ? '接好了' : '装着但关掉了') : s.marketplace && !s.points_here ? `接的是另一个工作台（${s.marketplace}）` : '还没接'}`,
    `${s.running ? '✓' : '·'} 工作台：${s.running ? `在运行（http://127.0.0.1:${s.port}）` : `现在没在运行（端口 ${s.port}）；在 Codex 里要打开页面时会自己拉起来`}`,
    ...s.problems.map((p) => `  怎么办：${p}`),
  ].join('\n')
}

async function main(argv) {
  const val = (k) => { const i = argv.indexOf(k); const eq = argv.find((a) => a.startsWith(`${k}=`)); return eq ? eq.slice(k.length + 1) : i >= 0 ? argv[i + 1] : undefined }
  // 命令 = 第一个不是选项、也不是 --port 后面那个数的词（--port 4527 install 也认）
  const cmd = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--port')
  const o = val('--port') !== undefined ? { port: val('--port') } : {}
  switch (cmd) {
    case 'install': installPlugin(o); return 0
    case 'uninstall': uninstallPlugin(o); return 0
    case 'build': {
      const r = buildPlugin(o)
      console.log(`插件目录：${r.dir}（${r.version}）${r.changed.length ? `，更新了 ${r.changed.length} 个文件` : '，已经是最新的'}。还没装进 Codex：运行 node scripts/codex-plugin.mjs install`)
      return 0
    }
    case 'status': {
      const s = await pluginStatus(o)
      console.log(argv.includes('--json') ? JSON.stringify(s, null, 2) : statusText(s))
      return s.installed && s.enabled && !s.problems.length ? 0 : 1
    }
    default:
      console.log('用法：node scripts/codex-plugin.mjs install [--port 4517] | uninstall | status [--json] | build\n老板说“把工作台接进 Codex”就运行 install；装好后重开 Codex、新开一个对话。')
      return cmd ? 2 : 0
  }
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code }).catch((err) => {
    console.error(`没办成：${err.message}`)
    process.exitCode = 1
  })
}
