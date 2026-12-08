// 读 .xlsx（2026-12-08）：小红书后台导出的是 Excel。只用 Node 自带的 zlib 解压，读出每张工作表的名字和单元格文字，
// 不算公式、不管样式。读不出的抛 BadRequest，说清让对方怎么办。归属：小红书内容模块。
import { inflateRawSync } from 'node:zlib'
import { BadRequest } from '../../services/common.ts'

export type Sheet = { name: string; rows: string[][] }
const MAX_ENTRY = 20_000_000

/** zip 里的文件：按中央目录找，解出内容（只支持不压缩和 deflate，Excel 只用这两种） */
function unzip(buf: Buffer): Map<string, Buffer> {
  let end = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break }
  if (end < 0) throw new BadRequest('这份不是能读的 Excel 文件（.xlsx）：在 Excel / WPS 里打开后另存为 .xlsx 或 CSV 再拖')
  const count = buf.readUInt16LE(end + 10)
  let p = buf.readUInt32LE(end + 16)
  const out = new Map<string, Buffer>()
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24), nameLen = buf.readUInt16LE(p + 28)
    const extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    p += 46 + nameLen + extra + comment
    if (!/^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(name)) continue
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    if (size > MAX_ENTRY) throw new BadRequest('这份 Excel 太大了：在后台缩小日期范围再导出')
    const data = buf.subarray(start, start + csize)
    const body = method === 0 ? data : method === 8 ? inflateRawSync(data, { maxOutputLength: MAX_ENTRY }) : null
    if (!body) throw new BadRequest('这份 Excel 用了读不了的压缩方式：另存为 CSV 再拖')
    if (size && body.length !== size && method === 8) throw new BadRequest('这份 Excel 文件不完整：重新导出一次再拖')
    out.set(name, body)
  }
  return out
}

const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1])).join('')
const attr = (tag: string, k: string) => tag.match(new RegExp(`\\s${k}="([^"]*)"`))?.[1]
const colOf = (ref: string) => [...(ref.match(/^[A-Z]+/)?.[0] ?? 'A')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1

/** 读出每张工作表（按工作簿里的顺序）。单元格一律成文字：数字照原样（“0.0”），共享字符串、行内字符串取文字 */
export function readXlsx(buf: Buffer): Sheet[] {
  const files = unzip(buf)
  const wb = files.get('xl/workbook.xml')?.toString('utf8')
  if (!wb) throw new BadRequest('这份 Excel 里没有工作表：重新导出一次再拖')
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? ''
  const target = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], 'Id') ?? '', (attr(m[0], 'Target') ?? '').replace(/^\/?(xl\/)?/, 'xl/')]))
  const shared = [...(files.get('xl/sharedStrings.xml')?.toString('utf8') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
  return [...wb.matchAll(/<sheet\b[^>]*>/g)].map((m, i) => {
    const name = unescape(attr(m[0], 'name') ?? `工作表${i + 1}`)
    const xml = files.get(target.get(attr(m[0], 'r:id') ?? '') ?? `xl/worksheets/sheet${i + 1}.xml`)?.toString('utf8') ?? ''
    const rows = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
      const cells: string[] = []
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[0], 'r') ?? '', t = attr(c[0], 't'), inner = c[2] ?? ''
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        const val = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? texts(inner) : unescape(v ?? '')
        cells[ref ? colOf(ref) : cells.length] = val
      }
      return Array.from(cells, (x) => x ?? '')
    })
    return { name, rows }
  })
}
