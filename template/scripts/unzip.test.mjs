// 解 .zip 模块包（Windows 10 内测：系统自带 tar 遇到中文名乱码）：标了 UTF-8 的、没标但其实是 UTF-8 的（Mac 自带 zip）、GBK 的（中文 Windows 自带压缩）都解对；
// 不压缩、deflate 两种都认；../ 和绝对路径不让解出去。测试里自己拼 zip，不靠系统命令，Mac、Windows 上一样跑。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { deflateRawSync, crc32 } from 'node:zlib'
import { entryName, extractZip, UnzipError } from './unzip.mjs'

const tmp = () => mkdtempSync(join(os.tmpdir(), 'wb-unzip-'))
const GBK = { '哆啦': Buffer.from([0xb6, 0xdf, 0xc0, 0xb2]) } // “哆啦”的 GBK 字节

/** 拼一个 zip：entries = [{ name(Buffer|string), data, utf8Flag, deflate }] */
function makeZip(entries) {
  const locals = [], centrals = []
  let offset = 0
  for (const e of entries) {
    const name = Buffer.isBuffer(e.name) ? e.name : Buffer.from(e.name, 'utf8')
    const raw = Buffer.from(e.data ?? '')
    const body = e.deflate ? deflateRawSync(raw) : raw
    const flags = e.utf8Flag ? 0x800 : 0
    const crc = crc32 ? crc32(raw) : 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(e.deflate ? 8 : 0, 8)
    local.writeUInt32LE(crc >>> 0, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(flags, 8); central.writeUInt16LE(e.deflate ? 8 : 0, 10)
    central.writeUInt32LE(crc >>> 0, 16); central.writeUInt32LE(body.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42)
    locals.push(local, name, body)
    centrals.push(central, name)
    offset += 30 + name.length + body.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}
const save = (buf) => { const p = join(tmp(), '包.zip'); writeFileSync(p, buf); return p }

test('标了 UTF-8 的中文名、没标但字节是 UTF-8 的（Mac 自带 zip）都解对；deflate 和不压缩都认；文件夹项也建', () => {
  const zip = save(makeZip([
    { name: '哆啦模块/', utf8Flag: true },
    { name: '哆啦模块/module.json', data: '{"id":"memo"}', utf8Flag: true, deflate: true },
    { name: '哆啦模块/说明/读我.md', data: '# 哆啦的备忘\n'.repeat(20), deflate: true },
    { name: '哆啦模块/空.txt', data: '' },
  ]))
  const to = join(tmp(), '解开')
  const files = extractZip(zip, to)
  assert.deepEqual(files.sort(), ['哆啦模块/module.json', '哆啦模块/空.txt', '哆啦模块/说明/读我.md'].sort())
  assert.equal(readFileSync(join(to, '哆啦模块', 'module.json'), 'utf8'), '{"id":"memo"}')
  assert.equal(readFileSync(join(to, '哆啦模块', '说明', '读我.md'), 'utf8'), '# 哆啦的备忘\n'.repeat(20))
})

test('中文 Windows 自带压缩打的包（GBK 文件名、没标 UTF-8）：按 GBK 读', () => {
  assert.equal(entryName(GBK['哆啦'], 0), '哆啦')
  assert.equal(entryName(Buffer.from('哆啦'), 0x800), '哆啦')
  const zip = save(makeZip([{ name: Buffer.concat([GBK['哆啦'], Buffer.from('/a.md')]), data: 'x' }]))
  const to = join(tmp(), '解开')
  extractZip(zip, to)
  assert.ok(existsSync(join(to, '哆啦', 'a.md')))
})

test('不让解到外面去：../、绝对路径、盘符都拒绝；不是 zip 说清楚', () => {
  for (const bad of ['../外面.md', '/etc/x', 'C:/x.md', 'a/../../x.md']) {
    assert.throws(() => extractZip(save(makeZip([{ name: bad, data: 'x' }])), join(tmp(), 'to')), UnzipError, bad)
  }
  const notZip = join(tmp(), 'x.zip')
  writeFileSync(notZip, 'hello')
  assert.throws(() => extractZip(notZip, join(tmp(), 'to')), /不是 zip 压缩包/)
})
