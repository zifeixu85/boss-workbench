// 公众号排版：正文 Markdown → 公众号能收的 HTML（纯函数，网页预览和复制用同一份，看到的就是复制出去的）。
// 搬自 A梦 工作台里移植好的公众号渲染器（原样式出自 A梦 公众号写作 Skill 的编辑器）：16 种样式、摸鱼杂志版的 PART 章节、结语 /// LAST、
// H3 荧光笔底、两个以上 H2 时的全文导览、圆形编号列表、开篇金句卡、小表格转卡片、顶部名片卡。搬来时改了：解析换成模板自带的 remark；
// 去掉了 A梦 自己用的附件库、动画 SVG、从 Skill 设置导入；作者、卡片标签不再有个人默认值。
// 样式全写在行内，不输出 script / iframe / form、不引外部字体；正文里的原始 HTML 一律丢掉（<br> 和成对的 <u> 除外）。
// 外链只留文字（公众号正文里只有公众号文章链接能点），mp.weixin.qq.com 的保留成链接。
// 图片先放占位地址（gzh-image:序号），由调用方用 withImages 换成真地址。归属：公众号写作模块。
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import type { Blockquote, Code, Definition, FootnoteDefinition, Heading, List, ListItem, Nodes, Paragraph, PhrasingContent, Root, RootContent, Table } from 'mdast'
import { DEFAULT_STYLE, type StyleConfig } from './theme-types.ts'
import type { ResolvedTheme } from './theme-config.ts'
import { buildStyles, type GzhStyles } from './theme-styles.ts'
import { escapeHtml } from './escape.ts'
import { CONCLUSION, cardTable, chapterHeading, tableOfContents, topCard } from './parts.ts'
import { plainOf } from './render-plain.ts'

export { escapeHtml } from './escape.ts'
export const IMAGE_PLACEHOLDER = 'gzh-image:'
/** 一张图：独占一段时包在图片卡片里（可带图注），否则是行内的 <img>。替换时整张卡片一起处理 */
const IMAGE_SLOT = /(<section style="[^"]*">)(<img src="gzh-image:(\d+)"[^>]*>)((?:<p style="[^"]*">[^<]*<\/p>)?<\/section>)|<img src="gzh-image:(\d+)"[^>]*>/g
/** 行内语法：==高亮==、%%注释%%、++下划线++（前面紧挨字母数字或 + 的不算，C++ 不当下划线）；[[双链]] 显示成文字 */
export const INLINE_EXTRA = /(!?)\[\[([^[\]\n]+?)\]\]|==([^=\n]+?)==|%%[\s\S]*?%%|(?<![\w+])\+\+(?=\S)([^+\n]*?\S)\+\+(?!\+)/g
const CALLOUT = /^\[!([\w-]+)\]([+-])?[ \t]*([^\n]*)(?:\n|$)/
const CALLOUT_LABELS: Record<string, string> = { note: '提示', info: '说明', tip: '小贴士', hint: '小贴士', important: '重点', warning: '注意', caution: '注意', attention: '注意', danger: '警告', error: '警告', quote: '引用', cite: '引用', example: '举例', question: '问题', help: '问题', faq: '问题', success: '完成', check: '完成', done: '完成', abstract: '摘要', summary: '摘要', tldr: '摘要', todo: '待办', bug: '问题', failure: '失败', fail: '失败', missing: '缺失' }
/** 显示不了的图：灰色虚线框（不跟样式走，一眼看出是占位） */
const PENDING_STYLE = 'display:block;margin:0 auto;padding:24px 12px;border:1px dashed #d1d5db;border-radius:4px;font-size:14px;line-height:1.6;color:#6b7280;text-align:center'

/** 一张要显示的图。role：cover（按封面位置放进正文的那张）；正文里的图不带 */
export interface RenderedImage { src: string; alt: string; role?: 'cover' }
export interface RenderResult {
  html: string; images: RenderedImage[]; warnings: string[]
  /** 第一段正文的纯文本（摘要没填时用） */
  firstParagraph: string
  /** 纯文本：复制时写进剪贴板的 text/plain */
  plain: string
}
export interface RenderOptions {
  title?: string
  style?: StyleConfig
  /** 封面图（asset:编号 或 https 地址）：封面位置不是 none 时放进正文 */
  cover?: string
  /** 作者：顶部作者名片 / 杂志封面卡上显示 */
  author?: string
}

type Styles = GzhStyles & { theme: ResolvedTheme }
export interface Ctx {
  S: Styles; images: RenderedImage[]; warnings: Set<string>; definitions: Map<string, Definition>; footnotes: Map<string, FootnoteDefinition>; footnoteOrder: string[]; externalLinks: number
  chapterCount: number; chapterIndex: number; lastIsConclusion: boolean; seenChapter: boolean
}
type CoverSpot = 'none' | 'top' | 'afterTopCard' | 'afterFirstParagraph'
interface ImageItem { src: string; alt: string; width?: number }

export const normalizeId = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
const sameTitle = (a: string, b: string) => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase()

/** 去掉开头的 --- 属性区（不解析，正文里不显示） */
export function stripFrontmatter(markdown: string): string {
  const text = markdown.replace(/^﻿/, '')
  const m = /^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(text)
  return m ? text.slice(m[0].length) : text
}

export function parseMarkdown(body: string): Root {
  return unified().use(remarkParse).use(remarkGfm, { singleTilde: false }).parse(body) as Root
}

/** [[笔记#标题|别名]] 显示成“别名”，没有别名显示笔记名 */
export function wikiDisplay(target: string): string {
  const [link, alias] = target.split('|')
  if (alias?.trim()) return alias.trim()
  const [note, anchor] = link.split('#')
  return (note.trim() || (anchor ?? '').replace(/^\^/, '').trim()).replace(/\.md$/i, '')
}
export function plainText(value: string): string {
  return value.replace(INLINE_EXTRA, (_a, bang: string | undefined, target: string | undefined, mark: string | undefined, under: string | undefined) => (target !== undefined ? (bang ? '' : wikiDisplay(target)) : mark ?? under ?? ''))
}
function plain(node: Nodes): string {
  switch (node.type) {
    case 'text': return plainText(node.value)
    case 'inlineCode': return node.value
    case 'image': case 'imageReference': case 'html': case 'footnoteReference': case 'definition': case 'footnoteDefinition': return ''
    default: return 'children' in node ? (node.children as Nodes[]).map(plain).join('') : ''
  }
}

function image(item: ImageItem, ctx: Ctx): string {
  const width = item.width ? `;width:${item.width}px` : ''
  return placedImage({ src: item.src, alt: item.alt }, `${ctx.S.img}${width}`, ctx)
}
/** 登记一张图（按出现的先后编号），返回带占位地址的 <img> */
function placedImage(item: RenderedImage, style: string, ctx: Ctx): string {
  const index = ctx.images.push(item) - 1
  return `<img src="${IMAGE_PLACEHOLDER}${index}" alt="${escapeHtml(item.alt)}" style="${style}">`
}
/** 独占一段的图：图片卡片 + 图注（有说明才加） */
function figure(item: ImageItem, ctx: Ctx): string {
  const caption = item.alt ? `<p style="${ctx.S.caption}">${escapeHtml(item.alt)}</p>` : ''
  return `<section style="${ctx.S.figure}">${image(item, ctx)}${caption}</section>`
}

function textSegments(value: string, ctx: Ctx): string {
  let out = ''
  let last = 0
  const text = (part: string) => escapeHtml(part).replace(/\r?\n/g, '<br>')
  for (const match of value.matchAll(INLINE_EXTRA)) {
    out += text(value.slice(last, match.index))
    last = match.index + match[0].length
    const [, bang, target, mark, under] = match
    if (target !== undefined && bang) ctx.warnings.add(`![[${target}]] 这种嵌入公众号用不了，图片请写成 ![说明](地址)`)
    else if (target !== undefined) out += escapeHtml(wikiDisplay(target))
    else if (mark !== undefined) out += `<span style="${ctx.S.mark}">${escapeHtml(mark)}</span>`
    else if (under !== undefined) out += `<span style="${ctx.S.underline}">${escapeHtml(under)}</span>`
  }
  return out + text(value.slice(last))
}

function isWechatUrl(url: string): boolean {
  try { const u = new URL(url); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname === 'mp.weixin.qq.com' } catch { return false }
}
function link(url: string, inner: string, ctx: Ctx): string {
  if (isWechatUrl(url)) return `<a href="${escapeHtml(url.replace(/^http:/i, 'https:'))}" style="${ctx.S.link}">${inner}</a>`
  ctx.externalLinks++
  return inner
}
function inlineHtml(value: string, ctx: Ctx): string {
  if (/^<br\s*\/?>$/i.test(value.trim())) return '<br>'
  if (!/^<!--[\s\S]*-->$/.test(value.trim())) ctx.warnings.add('正文里的 HTML 代码已去掉（公众号只收排好的内容）')
  return ''
}
function footnoteRef(identifier: string, ctx: Ctx): string {
  const id = normalizeId(identifier)
  if (!ctx.footnotes.has(id)) return ''
  if (!ctx.footnoteOrder.includes(id)) ctx.footnoteOrder.push(id)
  return `<sup style="${ctx.S.sup}">[${ctx.footnoteOrder.indexOf(id) + 1}]</sup>`
}

const U_OPEN = /^<u>$/i
const U_CLOSE = /^<\/u>$/i
function inline(nodes: readonly PhrasingContent[], ctx: Ctx): string {
  let out = ''
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    // <u>下划线</u>：成对出现才认，落单的照常当 HTML 去掉
    if (node.type === 'html' && U_OPEN.test(node.value.trim())) {
      const end = nodes.findIndex((o, at) => at > i && o.type === 'html' && U_CLOSE.test(o.value.trim()))
      if (end > i) { out += `<span style="${ctx.S.underline}">${inline(nodes.slice(i + 1, end), ctx)}</span>`; i = end; continue }
    }
    out += phrase(node, ctx)
  }
  return out
}
function phrase(node: PhrasingContent, ctx: Ctx): string {
  const S = ctx.S
  switch (node.type) {
    case 'text': return textSegments(node.value, ctx)
    case 'strong': return `<strong style="${S.strong}">${inline(node.children, ctx)}</strong>`
    case 'emphasis': return `<em style="${S.em}">${inline(node.children, ctx)}</em>`
    case 'delete': return `<span style="${S.del}">${inline(node.children, ctx)}</span>`
    case 'inlineCode': return `<code style="${S.code}">${escapeHtml(node.value)}</code>`
    case 'break': return '<br>'
    case 'link': return link(node.url, inline(node.children, ctx), ctx)
    case 'linkReference': { const def = ctx.definitions.get(normalizeId(node.identifier)); const inner = inline(node.children, ctx); return def ? link(def.url, inner, ctx) : inner }
    case 'image': return image({ src: node.url, alt: node.alt ?? '' }, ctx)
    case 'imageReference': { const def = ctx.definitions.get(normalizeId(node.identifier)); return def ? image({ src: def.url, alt: node.alt ?? '' }, ctx) : escapeHtml(node.alt ?? '') }
    case 'footnoteReference': return footnoteRef(node.identifier, ctx)
    case 'html': return inlineHtml(node.value, ctx)
    default: return ''
  }
}

/** 段落只有图（加空白、换行、注释）时返回这些图；有别的内容返回 null */
function imagesOnly(node: Paragraph, ctx: Ctx): ImageItem[] | null {
  const items: ImageItem[] = []
  for (const child of node.children) {
    if (child.type === 'image') { items.push({ src: child.url, alt: child.alt ?? '' }); continue }
    if (child.type === 'imageReference') { const def = ctx.definitions.get(normalizeId(child.identifier)); if (!def) return null; items.push({ src: def.url, alt: child.alt ?? '' }); continue }
    if (child.type === 'break') continue
    if (child.type === 'html') { if (/^<br\s*\/?>$|^<!--[\s\S]*-->$/i.test(child.value.trim())) continue; return null }
    if (child.type !== 'text') return null
    if (child.value.replace(/%%[\s\S]*?%%/g, '').trim()) return null
  }
  return items
}

type Place = 'root' | 'quote' | 'callout' | 'list'
const HEADINGS = ['h1', 'h2', 'h3', 'h4'] as const
function paragraphWith(node: Paragraph, ctx: Ctx, wrap: (inner: string) => string, prefix = ''): string {
  const items = imagesOnly(node, ctx)
  if (items && !prefix) return items.map((item) => figure(item, ctx)).join('')
  const inner = prefix + inline(node.children, ctx)
  return inner.replace(/<br>/g, '').trim() ? wrap(inner) : ''
}
function paragraph(node: Paragraph, ctx: Ctx, place: Place, index: number): string {
  const S = ctx.S
  const style = place === 'root' ? S.p : place === 'list' ? S.pList : index === 0 ? S.pBox : S.pBoxNext
  return paragraphWith(node, ctx, (inner) => `<p style="${style}">${inner}</p>`)
}
function heading(node: Heading, ctx: Ctx, place: Place): string {
  const S = ctx.S
  const inner = inline(node.children, ctx)
  if (!inner.trim()) return ''
  if (place === 'root' && node.depth === 2) {
    const index = ctx.chapterIndex++
    ctx.seenChapter = true
    if (S.theme.isMoyu) return chapterHeading(S, inner, index, index === ctx.chapterCount - 1 && ctx.lastIsConclusion)
  }
  if (S.theme.isMoyu && node.depth === 3) return `<h3 style="${S.h3}"><span style="${S.subtitle}">${inner}</span></h3>`
  const tag = HEADINGS[Math.min(node.depth, 4) - 1]
  return `<${tag} style="${S[tag]}">${inner}</${tag}>`
}
/** 代码块：语言标签 + 代码配色；空白写成公众号不会吞的形态（行首和连续空格换 &nbsp;，换行换 <br>）。不逐词着色 */
function codeBlock(node: Code, ctx: Ctx): string {
  const S = ctx.S
  const lang = node.lang?.trim() ?? ''
  if (lang && /^(mermaid|infographic|antv|antv-infographic)$/i.test(lang)) ctx.warnings.add(`这一版还不会画 ${lang} 图表，已按代码原样显示；要图表先导出成图片放进来`)
  const lines = node.value.replace(/\t/g, '    ').split(/\r?\n/).map((l) => escapeHtml(l).replace(/^ +| {2,}/g, (sp) => '&nbsp;'.repeat(sp.length)))
  const label = lang ? `<span style="${S.codeLabel}">${escapeHtml(lang)}</span>` : ''
  return `<pre style="${S.pre}">${label}<code style="${S.preCode}">${lines.join('<br>')}</code></pre>`
}
/** > [!tip] 标题 形式的提示块：拆出标题和正文；不是提示块返回 null */
export function calloutParts(node: Blockquote): { title: string; children: RootContent[] } | null {
  const [first, ...rest] = node.children
  if (first?.type !== 'paragraph' || first.children[0]?.type !== 'text') return null
  const head = CALLOUT.exec(first.children[0].value)
  if (!head) return null
  const title = head[3].trim() || CALLOUT_LABELS[head[1].toLowerCase()] || head[1]
  const [lead, ...others] = first.children
  const remainder = lead.type === 'text' ? lead.value.slice(head[0].length) : ''
  const body: Paragraph = { ...first, children: [...(remainder ? [{ type: 'text' as const, value: remainder }] : []), ...others] }
  return { title, children: body.children.length ? [body, ...rest] : rest }
}
function quote(node: Blockquote, ctx: Ctx, place: Place): string {
  const S = ctx.S
  const callout = calloutParts(node)
  if (!callout) return `<blockquote style="${place === 'root' && !ctx.seenChapter ? S.leadQuote : S.quote}">${blocks(node.children, ctx, 'quote')}</blockquote>`
  return `<section style="${S.callout}"><p style="${S.calloutTitle}">${textSegments(callout.title, ctx)}</p>${blocks(callout.children, ctx, 'callout')}</section>`
}
function list(node: List, ctx: Ctx, depth: number): string {
  const S = ctx.S
  const start = node.ordered && typeof node.start === 'number' ? node.start : 1
  // 摸鱼：圆形编号 / 圆点的卡片行；有任务勾选框时退回普通列表
  if (S.theme.isMoyu && !node.children.some((item) => typeof item.checked === 'boolean')) {
    const rows = node.children.map((item, i) => {
      const marker = node.ordered ? `<span style="${S.moyuOrderedMarker}"><span leaf="">${start + i}</span></span>` : `<span style="${S.moyuBulletMarker}"><span leaf=""><br></span></span>`
      return `<section style="${S.moyuListRow}">${marker}<section style="${S.moyuListContent}">${moyuItem(item, ctx, depth)}</section></section>`
    }).join('')
    return `<section style="${depth ? S.moyuListNested : S.moyuList}">${rows}</section>`
  }
  const tag = node.ordered ? 'ol' : 'ul'
  const marker = node.ordered ? 'decimal' : ['disc', 'circle', 'square'][depth % 3]
  const startAttr = node.ordered && start !== 1 ? ` start="${start}"` : ''
  return `<${tag}${startAttr} style="${depth ? S.listNested : S.list};list-style-type:${marker}">${node.children.map((item) => listItem(item, ctx, depth)).join('')}</${tag}>`
}
function moyuItem(item: ListItem, ctx: Ctx, depth: number): string {
  let paragraphs = 0
  return item.children.map((child) => {
    if (child.type === 'list') return list(child, ctx, depth + 1)
    if (child.type === 'paragraph') { const style = paragraphs++ ? ctx.S.moyuListPNext : ctx.S.moyuListP; return paragraphWith(child, ctx, (inner) => `<p style="${style}">${inner}</p>`) }
    return block(child, ctx, 'list', depth, 0)
  }).join('')
}
function listItem(item: ListItem, ctx: Ctx, depth: number): string {
  const S = ctx.S
  const task = typeof item.checked === 'boolean'
  const check = task ? `<span style="${S.taskMarker}">${item.checked ? '☑' : '☐'}</span>` : ''
  const inner = item.children.map((child, i) => {
    if (child.type === 'list') return list(child, ctx, depth + 1)
    if (child.type === 'paragraph') return paragraphWith(child, ctx, (t) => (i === 0 && !item.spread ? t : `<p style="${S.pList}">${t}</p>`), i === 0 ? check : '')
    return block(child, ctx, 'list', depth, i)
  }).join('')
  return `<li style="${task ? S.liTask : S.li}">${inner}</li>`
}
function table(node: Table, ctx: Ctx): string {
  const S = ctx.S
  const align = node.align ?? []
  const [head, ...body] = node.children
  if (!head) return ''
  const headers = head.children.map((cell) => inline(cell.children, ctx))
  const compact = headers.length >= 2 && headers.length <= 4 && body.length >= 1 && body.length <= 4
  const layout = S.theme.tableLayout
  if (S.theme.isMoyu && body.length && (layout === 'cards' || (layout === 'auto' && compact))) {
    const rows = body.map((row) => headers.map((_, c) => { const cell = row.children[c]; return cell ? inline(cell.children, ctx) : '' }))
    return cardTable(S, headers, rows, head.children[0] ? plain(head.children[0]) : '')
  }
  const side = (c: number) => (align[c] ? `;text-align:${align[c]}` : '')
  const th = headers.map((cell, c) => `<th style="${S.th}${side(c)}">${cell}</th>`).join('')
  const rows = body.map((row, i) => {
    const cells = headers.map((_, c) => { const cell = row.children[c]; return `<td style="${S.td}${side(c)}">${cell ? inline(cell.children, ctx) : ''}</td>` }).join('')
    return `<tr${S.theme.isMoyu && i % 2 === 1 ? ` style="${S.tableRowAlt}"` : ''}>${cells}</tr>`
  }).join('')
  return `<section style="${S.tableWrap}"><table style="${S.table}"><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table></section>`
}
function block(node: RootContent, ctx: Ctx, place: Place, depth = 0, index = 0): string {
  switch (node.type) {
    case 'paragraph': return paragraph(node, ctx, place, index)
    case 'heading': return heading(node, ctx, place)
    case 'thematicBreak': return `<hr style="${ctx.S.hr}">`
    case 'blockquote': return quote(node, ctx, place)
    case 'list': return list(node, ctx, place === 'list' ? depth + 1 : 0)
    case 'code': return codeBlock(node, ctx)
    case 'table': return table(node, ctx)
    case 'html': return inlineHtml(node.value, ctx)
    default: return ''
  }
}
function blocks(nodes: readonly RootContent[], ctx: Ctx, place: Place): string { return nodes.map((n, i) => block(n, ctx, place, 0, i)).join('') }
function collect(node: Nodes, ctx: Ctx): void {
  if (node.type === 'definition') { const id = normalizeId(node.identifier); if (!ctx.definitions.has(id)) ctx.definitions.set(id, node) }
  if (node.type === 'footnoteDefinition') { const id = normalizeId(node.identifier); if (!ctx.footnotes.has(id)) ctx.footnotes.set(id, node) }
  if ('children' in node) for (const child of node.children as Nodes[]) collect(child, ctx)
}
function footnoteSection(ctx: Ctx): string {
  if (!ctx.footnoteOrder.length) return ''
  const notes = ctx.footnoteOrder.map((id, i) => {
    const def = ctx.footnotes.get(id)
    const text = (def?.children ?? []).map((c) => (c.type === 'paragraph' ? inline(c.children, ctx) : '')).filter(Boolean).join(' ')
    return `<p style="${ctx.S.note}">[${i + 1}] ${text}</p>`
  }).join('')
  return `<section style="${ctx.S.notes}">${notes}</section>`
}
const isContent = (node: RootContent) => node.type !== 'html' && node.type !== 'definition' && node.type !== 'footnoteDefinition'

/** Markdown → 公众号 HTML。和标题相同的开头一级标题去掉（后台标题栏单独填） */
export function renderArticle(markdown: string, options: RenderOptions = {}): RenderResult {
  const body = stripFrontmatter(markdown)
  const S = buildStyles(options.style ?? DEFAULT_STYLE)
  const tree = parseMarkdown(body)
  const ctx: Ctx = { S, images: [], warnings: new Set(), definitions: new Map(), footnotes: new Map(), footnoteOrder: [], externalLinks: 0, chapterCount: 0, chapterIndex: 0, lastIsConclusion: false, seenChapter: false }
  const title = options.title?.trim() ?? ''
  collect(tree, ctx)
  let children = [...tree.children]
  const leadIndex = () => children.findIndex(isContent)
  // 和标题相同的开头一级标题去掉；杂志封面卡已经印了标题，开头的一级标题也不重复
  let hiddenTitle = ''
  const magazine = S.theme.isMoyu && S.theme.topCard === 'magazine'
  const lead = children[leadIndex()]
  if (lead?.type === 'heading' && lead.depth === 1 && ((title && sameTitle(plain(lead), title)) || magazine)) {
    hiddenTitle = plain(lead).trim()
    children = children.filter((n) => n !== lead)
  }
  // 封面放哪：默认 none（封面在公众号后台单独设，正文不放）
  const coverSrc = options.cover?.trim() ?? ''
  const cardShown = S.theme.isMoyu && S.theme.topCard !== 'none'
  const placement = S.theme.coverPlacement
  const spot: CoverSpot = !coverSrc || placement === 'none' ? 'none' : placement === 'afterTopCard' && !cardShown ? 'top' : placement
  if (placement !== 'none' && !coverSrc) ctx.warnings.add('设了封面放进正文，但还没有封面图')
  const coverItem: RenderedImage = { src: coverSrc, alt: title || hiddenTitle || '公众号封面', role: 'cover' }
  const cover = (wrap: string, style: string) => `<section style="${wrap}">${placedImage(coverItem, style, ctx)}</section>`
  const author = options.author?.trim() || '作者'
  const head = (spot === 'top' ? cover(S.cover, S.coverImg) : '')
    + topCard(S, { author, title: title || hiddenTitle, avatar: () => '' })
    + (spot === 'afterTopCard' ? cover(S.coverAfterCard, S.coverImg) : '')
  const chapters = children.filter((n): n is Heading => n.type === 'heading' && n.depth === 2).map((n) => plain(n).trim())
  ctx.chapterCount = chapters.length
  ctx.lastIsConclusion = CONCLUSION.test(chapters.at(-1) ?? '')
  const toc = S.theme.isMoyu && chapters.length >= 2 ? tableOfContents(S, chapters, ctx.lastIsConclusion) : ''
  const first = children[leadIndex()]
  const tocAfter = toc && first?.type === 'heading' && first.depth === 1 ? first : null
  const paragraphOpen = `<p style="${S.p}">`
  let pendingCover = spot === 'afterFirstParagraph'
  const content = (toc && !tocAfter ? toc : '') + children.map((node, i) => {
    let html = block(node, ctx, 'root', 0, i)
    if (pendingCover && node.type === 'paragraph' && html.startsWith(paragraphOpen)) { html += cover(S.figure, S.img); pendingCover = false }
    return node === tocAfter ? html + toc : html
  }).join('')
  const orphanCover = pendingCover ? cover(S.figure, S.img) : ''
  const html = `<section style="${S.root}">${head}${orphanCover}<section style="${S.body}">${content}${footnoteSection(ctx)}</section></section>`
  if (ctx.externalLinks) ctx.warnings.add(`${ctx.externalLinks} 个外部链接只保留了文字（公众号正文里只有公众号文章链接能点）`)
  const firstText = children.find((n) => n.type === 'paragraph' && plain(n).trim())
  return {
    html, images: ctx.images, warnings: [...ctx.warnings],
    firstParagraph: firstText ? plain(firstText).replace(/\s+/g, ' ').trim() : '',
    plain: plainOf(children, ctx),
  }
}

/** 按序号替换图片占位；返回空串表示去掉这张图（独占一段的连同图片卡片和图注一起去掉） */
export function replaceImages(html: string, replace: (index: number, tag: string) => string): string {
  return html.replace(IMAGE_SLOT, (all, open: string | undefined, tag: string | undefined, figureIndex: string | undefined, close: string | undefined, inlineIndex: string | undefined) => {
    if (tag !== undefined) { const out = replace(Number(figureIndex), tag); return out ? `${open}${out}${close}` : '' }
    return replace(Number(inlineIndex), all)
  })
}
function pending(image: RenderedImage | undefined, index: number, note: string): string {
  const label = image?.alt || image?.src.split('/').pop() || `图片 ${index + 1}`
  return `<span style="${PENDING_STYLE}">图片：${escapeHtml(label)}（${note}）</span>`
}
/** 能用的图片地址：https、站内绝对路径、data:image；别的（javascript: 之类）一律不用 */
export function safeImageUrl(url: string | null | undefined): string | null {
  const v = url?.trim()
  if (!v) return null
  return /^https?:\/\//i.test(v) || /^\/(?!\/)/.test(v) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v) ? v : null
}
/** 占位换成真图地址（toUrl 由调用方给），给不出地址就显示占位框；图片不带来源页 */
export function withImages(html: string, images: readonly RenderedImage[], toUrl: (src: string) => string | null): string {
  return replaceImages(html, (index, tag) => {
    const img = images[index]
    let url: string | null = null
    if (img) { try { url = safeImageUrl(toUrl(img.src)) } catch { url = null } }
    if (!url) return pending(img, index, '显示不了：只认工作台里的图（asset:编号）和 https 图片地址')
    return tag.replace(`src="${IMAGE_PLACEHOLDER}${index}"`, `src="${escapeHtml(url)}" referrerpolicy="no-referrer"`)
  })
}
/** 工作台的图：asset:a_xxx → 模块接口地址；https 原样 */
export function assetUrl(src: string): string | null {
  const m = /^asset:([a-z0-9_]{4,40})$/i.exec(src.trim())
  if (m) return `/api/m/gzh/assets/${m[1]}/file`
  return /^https:\/\//i.test(src.trim()) ? src.trim() : null
}
