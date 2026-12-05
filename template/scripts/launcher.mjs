// 手动打开工作台用的双击启动文件：Mac 是“启动工作台.command”，Windows 是“启动工作台.bat”。
// 安装时放在知识库根目录（程序在库外时，就是 WORKBENCH_ROOT 指的知识库根目录），install.mjs 的 finish 也认这个位置。
// 以前由 AI 搭建时现写，写法每次不一样（2026-11-24 实测有一次去探不存在的 /api/health），改成安装时统一生成。
// 已经有了就不动（老板或 AI 可能改过）；路径里有会让脚本跑错的字符就不写。
// 开机自启另有一套后台用的文件（程序文件夹里的 启动工作台.bat / .vbs，隐藏窗口、写日志），在 autostart.mjs，不是给人双击的。
import { chmodSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const unsafe = (p) => /["\\$`]/.test(p)

/** @param {{ app: string, root: string, db: string, port: number }} ctx */
export function macLauncherText({ app, root, db, port }) {
  const url = `http://127.0.0.1:${port}`
  return `#!/bin/zsh
# 老板工作台：双击启动，网页 ${url} ；关掉这个窗口就停了。
URL="${url}"
cd "${app}" || { echo "找不到程序文件夹：${app}"; read -k1 "?按任意键关闭…"; exit 1; }

# 已经开着就直接打开网页
if curl -s -o /dev/null --max-time 2 "$URL/"; then
  echo "工作台已经开着了：$URL"; open "$URL"; exit 0
fi

# 找 node（要 22.18 以上）：先用当前环境里的，没有就从 nvm、Homebrew 装的里挑
NODE="$(command -v node 2>/dev/null)"
if [[ -z "$NODE" ]]; then
  for d in $(ls -d "$HOME"/.nvm/versions/node/v*/bin(N) 2>/dev/null | sort -V -r); do
    [[ -x "$d/node" ]] && { NODE="$d/node"; break; }
  done
fi
[[ -z "$NODE" && -x /opt/homebrew/bin/node ]] && NODE=/opt/homebrew/bin/node
[[ -z "$NODE" && -x /usr/local/bin/node ]] && NODE=/usr/local/bin/node
if [[ -z "$NODE" ]]; then echo "没找到 Node.js（要 22.18 以上）。装好以后再双击。"; read -k1 "?按任意键关闭…"; exit 1; fi

export WORKBENCH_ROOT="${root}" WORKBENCH_DB="${db}" PORT=${port}
echo "启动中：$URL （用的是 $("$NODE" -v)）。关掉这个窗口就停了。"
(for i in {1..30}; do sleep 1; curl -s -o /dev/null --max-time 1 "$URL/" && { open "$URL"; break; }; done) &
"$NODE" server/index.ts
echo "工作台停了。上面如果有报错，截图发给 AI。"
read -k1 "?按任意键关闭…"
`
}

/** Windows 的双击启动：UTF-8 不带 BOM，第二行 chcp 65001（路径里有中文时 cmd 才读得对），CRLF 换行；窗口开着工作台就开着 */
export function winLauncherText({ app, root, db, port, node }) {
  const url = `http://127.0.0.1:${port}`
  const probe = (timeout) => `powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec ${timeout} '${url}/' | Out-Null; exit 0 } catch { exit 1 }"`
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    `rem 老板工作台：双击启动，网页 ${url} ；关掉这个窗口就停了。由 scripts\\install.mjs 安装时生成。`,
    `cd /d "${app}" || (echo 找不到程序文件夹：${app}& pause & exit /b 1)`,
    '',
    'rem 已经开着就直接打开网页',
    `${probe(2)} >nul 2>nul && (echo 工作台已经开着了：${url}& start "" "${url}" & exit /b 0)`,
    '',
    'rem 找 node（要 22.18 以上）：先用 PATH 里的，没有就用安装时那一个',
    'set "NODE=node"',
    `where node >nul 2>nul || set "NODE=${node}"`,
    '"%NODE%" -v >nul 2>nul || (echo 没找到 Node.js（要 22.18 以上）。装好以后再双击。& pause & exit /b 1)',
    '',
    `set "WORKBENCH_ROOT=${root}"`,
    `set "WORKBENCH_DB=${db}"`,
    `set PORT=${port}`,
    `echo 启动中：${url} 。关掉这个窗口就停了。`,
    `start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 30; $i++) { Start-Sleep 1; try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 '${url}/' | Out-Null; Start-Process '${url}'; break } catch {} }"`,
    '"%NODE%" server\\index.ts',
    'echo 工作台停了。上面如果有报错，截图发给 AI。',
    'pause',
  ]
  return `${lines.join('\r\n')}\r\n`
}

/** Windows 路径里有引号、百分号、感叹号、&、^、换行的不写（cmd 会读错） */
const unsafeWin = (p) => /["%!&^\r\n]/.test(p)

/** 写好返回文件路径；已经有了、或路径不安全，返回 null */
export function writeWinLauncher(ctx) {
  const file = join(ctx.root, '启动工作台.bat')
  const node = ctx.node ?? process.execPath
  if (existsSync(file) || [ctx.app, ctx.root, ctx.db, node].some(unsafeWin)) return null
  writeFileSync(file, winLauncherText({ ...ctx, node }), 'utf8')
  return file
}

/** 按平台写双击启动文件：Mac → 启动工作台.command，Windows → 启动工作台.bat，都在知识库根目录；别的平台不写 */
export function writeLauncher(ctx, platform = process.platform) {
  if (platform === 'darwin') return writeMacLauncher(ctx)
  if (platform === 'win32') return writeWinLauncher(ctx)
  return null
}

/** 写好返回文件路径；已经有了、或路径不安全，返回 null */
export function writeMacLauncher(ctx) {
  const file = join(ctx.root, '启动工作台.command')
  if (existsSync(file) || [ctx.app, ctx.root, ctx.db].some(unsafe)) return null
  writeFileSync(file, macLauncherText(ctx), 'utf8')
  chmodSync(file, 0o755)
  return file
}
