// 解 .zip 模块包（2026-12-06 Windows 10 内测）：Windows 自带的 tar -xf、Expand-Archive 遇到没标 UTF-8 的中文文件名会乱码甚至丢目录，
// 所以不靠系统命令，用 Node 自己读 zip：文件名标了 UTF-8（flag 第 11 位）就按 UTF-8；没标但字节是合法 UTF-8（Mac 自带 zip 打的就是这样）也按 UTF-8；
// 都不是再按 GBK（中文 Windows 自带压缩打的）。只认“不压缩”和“deflate”两种（常见的 zip 都是），带密码、zip64 的说清解不开。
// 不让文件解到目标文件夹外面去（../、绝对路径、盘符）。普通 JS，只用 Node 自带功能。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { inflateRawSync } from 'node:zlib'

export class UnzipError extends Error {}
const fail = (msg) => { throw new UnzipError(msg) }

const utf8 = new TextDecoder('utf-8', { fatal: true })
/** 文件名怎么读：标了 UTF-8 → UTF-8；字节本身是合法 UTF-8 → UTF-8；否则按 GBK（中文 Windows 打的包），GBK 也读不了就按 latin1 */
export function entryName(bytes, flags) {
  if (flags & 0x800) return Buffer.from(bytes).toString('utf8')
  try { return utf8.decode(bytes) } catch { /* 不是 UTF-8 */ }
  try { return new TextDecoder('gbk').decode(bytes) } catch { return Buffer.from(bytes).toString('latin1') }
}

/** 读中央目录：每一项的名字、压缩方式、大小、本地头位置 */
export function zipEntries(buf) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) fail('不是 zip 压缩包（找不到目录）')
  const count = buf.readUInt16LE(eocd + 10)
  let at = buf.readUInt32LE(eocd + 16)
  if (count === 0xffff || at === 0xffffffff) fail('这个压缩包太大（zip64），解不开')
  const out = []
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) fail('压缩包目录坏了')
    const flags = buf.readUInt16LE(at + 8), method = buf.readUInt16LE(at + 10)
    const size = buf.readUInt32LE(at + 20), raw = buf.readUInt32LE(at + 24)
    const nameLen = buf.readUInt16LE(at + 28), extraLen = buf.readUInt16LE(at + 30), commentLen = buf.readUInt16LE(at + 32)
    const local = buf.readUInt32LE(at + 42)
    out.push({ name: entryName(buf.subarray(at + 46, at + 46 + nameLen), flags).replace(/\\/g, '/'), flags, method, size, raw, local })
    at += 46 + nameLen + extraLen + commentLen
  }
  return out
}

/** 名字安全吗：不能是绝对路径、盘符，不能有 .. 往上走 */
const safe = (name) => !/^([a-zA-Z]:|\/)/.test(name) && !name.split('/').some((s) => s === '..')

/** 把 zip 解到 dest（文件夹会建好）；返回解出来的文件（相对路径） */
export function extractZip(zipPath, dest) {
  const buf = readFileSync(zipPath)
  const root = resolve(dest)
  mkdirSync(root, { recursive: true })
  const files = []
  for (const e of zipEntries(buf)) {
    if (!e.name || e.name.startsWith('__MACOSX/')) continue
    if (!safe(e.name)) fail(`压缩包里有不安全的路径：${e.name}`)
    const target = resolve(root, ...e.name.split('/').filter(Boolean))
    if (target !== root && !target.startsWith(root + sep)) fail(`压缩包里有不安全的路径：${e.name}`)
    if (e.name.endsWith('/')) { mkdirSync(target, { recursive: true }); continue }
    if (e.flags & 0x1) fail(`压缩包加了密码，解不开：${e.name}`)
    if (buf.readUInt32LE(e.local) !== 0x04034b50) fail(`压缩包坏了：${e.name}`)
    const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28)
    const data = buf.subarray(start, start + e.size)
    let body
    if (e.method === 0) body = data
    else if (e.method === 8) body = inflateRawSync(data)
    else fail(`压缩包用了不认识的压缩方式（${e.method}）：${e.name}`)
    if (body.length !== e.raw) fail(`压缩包坏了（大小对不上）：${e.name}`)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
    files.push(e.name)
  }
  return files
}

