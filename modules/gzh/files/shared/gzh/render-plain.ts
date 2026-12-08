// 排版结果的纯文本：复制到公众号时写进剪贴板的 text/plain（和 HTML 同一次排版，不带 Markdown 记号和版式装饰）。
// 搬自 A梦 工作台的公众号渲染器。归属：公众号写作模块。
import type { List, Nodes, RootContent } from 'mdast'
import { calloutParts, normalizeId, plainText, type Ctx } from './render.ts'

function plainPhrase(node: Nodes, ctx: Ctx): string {
  switch (node.type) {
    case 'text': return plainText(node.value)
    case 'inlineCode': return node.value
    case 'break': return '\n'
    case 'footnoteReference': { const at = ctx.footnoteOrder.indexOf(normalizeId(node.identifier)); return at < 0 ? '' : `[${at + 1}]` }
    case 'image': case 'imageReference': case 'html': case 'definition': case 'footnoteDefinition': return ''
    default: return 'children' in node ? (node.children as Nodes[]).map((c) => plainPhrase(c, ctx)).join('') : ''
  }
}
function plainList(node: List, ctx: Ctx, depth: number): string {
  const start = node.ordered && typeof node.start === 'number' ? node.start : 1
  const indent = '  '.repeat(depth)
  return node.children.map((item, i) => {
    const check = item.checked === true ? '☑ ' : item.checked === false ? '☐ ' : ''
    const parts = item.children.map((c) => (c.type === 'list' ? plainList(c, ctx, depth + 1) : plainBlock(c, ctx).split('\n').map((l) => l && `${indent}  ${l}`).join('\n')))
    const head = item.children[0]?.type === 'paragraph' ? plainPhrase(item.children[0], ctx).trim() : ''
    const tail = (head ? parts.slice(1) : parts).filter(Boolean)
    return [`${indent}${node.ordered ? `${start + i}. ` : '• '}${check}${head}`, ...tail].join('\n')
  }).join('\n')
}
function plainBlock(node: RootContent, ctx: Ctx): string {
  switch (node.type) {
    case 'paragraph': case 'heading': return plainPhrase(node, ctx).trim()
    case 'blockquote': { const c = calloutParts(node); const body = plainBlocks(c ? c.children : node.children, ctx).join('\n'); return c ? [plainText(c.title), body].filter(Boolean).join('\n') : body }
    case 'list': return plainList(node, ctx, 0)
    case 'code': return node.value.replace(/\t/g, '    ')
    case 'table': return node.children.map((row) => row.children.map((cell) => plainPhrase(cell, ctx).trim()).join('\t')).join('\n')
    default: return ''
  }
}
const plainBlocks = (nodes: readonly RootContent[], ctx: Ctx): string[] => nodes.map((n) => plainBlock(n, ctx)).filter(Boolean)

export function plainOf(children: readonly RootContent[], ctx: Ctx): string {
  const notes = ctx.footnoteOrder.map((id, i) => {
    const def = ctx.footnotes.get(id)
    return `[${i + 1}] ${(def?.children ?? []).map((c) => (c.type === 'paragraph' ? plainPhrase(c, ctx).trim() : '')).filter(Boolean).join(' ')}`
  }).join('\n')
  return [...plainBlocks(children, ctx), notes].filter(Boolean).join('\n\n')
}
