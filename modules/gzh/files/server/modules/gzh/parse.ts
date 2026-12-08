// 解析本机 Codex 的回复：说明文字、“参考了：…”、<draft> / <options> 标签块。归属：公众号写作模块。
// JSON 坏了不硬猜：说明照样显示，标出“稿件没解析出来”。
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../../db.ts'

export type Field = 'title' | 'digest' | 'opening' | 'angle'
export interface Parsed {
  text: string
  refs: string[]
  draft: Record<string, unknown> | null
  options: { field: Field; items: { text: string; note: string }[] } | null
  broken: string | null
}

/** 宽松地解析 JSON：去掉 ``` 围栏，截到最外层的括号 */
function looseJson(raw: string): unknown {
  const s = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  try { return JSON.parse(s) } catch { /* 再试一次 */ }
  const open = s.search(/[[{]/)
  const close = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'))
  if (open >= 0 && close > open) return JSON.parse(s.slice(open, close + 1))
  throw new Error('不是 JSON')
}

function block(text: string, tag: string): { attrs: string; body: string } | null {
  const m = text.match(new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  return m ? { attrs: m[1] ?? '', body: m[2] } : null
}

/** “参考了：a.md、b.md” → 知识库里真有的路径（没有扩展名的补 .md） */
function refsOf(text: string): string[] {
  const line = text.match(/参考了[:：]\s*(.+)/)?.[1] ?? ''
  const out: string[] = []
  for (const raw of line.split(/[、，,；;\s]+/)) {
    const p = raw.replace(/[`《》「」“”"'()（）[\]]/g, '').replace(/^\.\//, '').trim()
    if (!p || p.includes('..') || p.startsWith('/')) continue
    const withExt = p.endsWith('.md') ? p : `${p}.md`
    if (existsSync(join(ROOT, withExt)) && !out.includes(withExt)) out.push(withExt)
  }
  return out
}

const FIELD_ALIAS: Record<string, Field> = { title: 'title', titles: 'title', 标题: 'title', digest: 'digest', summary: 'digest', 摘要: 'digest', opening: 'opening', hook: 'opening', 开头: 'opening', angle: 'angle', 角度: 'angle' }

/** 候选是哪一项：标签里写了 field 就用它，没写按这次的要求猜 */
export function guessField(request: string): Field {
  if (/摘要/.test(request)) return 'digest'
  if (/开头|第一段|钩子/.test(request)) return 'opening'
  if (/角度|切入|方向/.test(request)) return 'angle'
  return 'title'
}

export function parseReply(raw: string, request = ''): Parsed {
  const out: Parsed = { text: '', refs: refsOf(raw), draft: null, options: null, broken: null }
  const d = block(raw, 'draft'), o = block(raw, 'options')
  try {
    if (d) {
      const v = looseJson(d.body)
      if (v && typeof v === 'object' && !Array.isArray(v)) out.draft = v as Record<string, unknown>
      else out.broken = '稿件'
    }
  } catch { out.broken = '稿件' }
  try {
    if (o) {
      const items = looseJson(o.body)
      const field = FIELD_ALIAS[o.attrs.match(/field\s*=\s*["']?([^"'\s>]+)/)?.[1] ?? ''] ?? guessField(request)
      const list = (Array.isArray(items) ? items : []).map((x) => (typeof x === 'string' ? { text: x, note: '' } : { text: String((x as { text?: unknown }).text ?? ''), note: String((x as { note?: unknown }).note ?? '') }))
      out.options = { field, items: list.filter((x) => x.text.trim()).slice(0, 6) }
    }
  } catch { out.broken = '候选' }
  out.text = raw
    .replace(/<(draft|options)(\s[^>]*)?>[\s\S]*?<\/\1>/gi, '')
    .replace(/^.*参考了[:：].*$/m, '')
    // Codex 偶尔顺嘴说一句“没有改名工具、没完成自动命名”这类和稿子无关的话，去掉（和小红书模块同一条）
    .replace(/[^。！？\n]*(改名工具|自动命名|没有.{0,6}工具)[^。！？\n]*[。！？]?/g, '')
    .replace(/```\s*```/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return out
}
