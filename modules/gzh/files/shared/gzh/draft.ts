// 一版公众号稿件的字段和收拾规则（网页和服务端共用）：标题、摘要、正文（Markdown）、封面、作者、用到的知识库文件。
// 上限照公众号后台：标题 64 字、摘要 120 字、作者 8 字；超了服务端直接拒，网页上先提示。归属：公众号写作模块。

export const LIMITS = { title: 64, digest: 120, author: 8, body: 200_000, sources: 12 } as const
/** 手机上一行半以内的标题读起来最舒服；超过只提示，不拦 */
export const TITLE_HINT = 22
/** 封面比例：公众号首图 2.35:1 */
export const COVER_RATIO = 2.35

export interface Draft {
  title: string
  /** 摘要：公众号后台的摘要栏；空着时后台自动取正文前 54 字 */
  digest: string
  /** 正文 Markdown */
  body: string
  /** 封面：asset:编号（工作台里的图）或 https 地址；空串是还没有 */
  cover: string
  /** 作者署名 */
  author: string
  /** 用到的知识库文件（相对知识库的路径） */
  sources: string[]
}

export const EMPTY_DRAFT: Draft = { title: '', digest: '', body: '', cover: '', author: '', sources: [] }

const chars = (s: string) => [...s].length
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const oneLine = (v: unknown) => str(v).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()

/** 封面地址能不能用：asset:编号、https 地址 */
export function isCoverRef(v: string): boolean {
  return /^asset:[a-z0-9_]{4,40}$/i.test(v) || /^https:\/\/[^\s"'<>]+$/i.test(v)
}

/** 知识库文件路径：去掉 [[ ]]、不许 ..、不许绝对路径 */
export function cleanSource(v: unknown): string {
  const s = str(v).trim().replace(/^\[\[|\]\]$/g, '').replace(/\\/g, '/')
  if (!s || s.startsWith('/') || s.split('/').some((p) => p === '..' || p.startsWith('.'))) return ''
  return s.slice(0, 200)
}

export interface DraftProblem { field: keyof Draft; message: string }

/** 拦的问题：返回空数组就是能存 */
export function draftProblems(d: Draft): DraftProblem[] {
  const out: DraftProblem[] = []
  if (!d.title) out.push({ field: 'title', message: '要有标题' })
  if (chars(d.title) > LIMITS.title) out.push({ field: 'title', message: `标题最多 ${LIMITS.title} 个字（现在 ${chars(d.title)}）` })
  if (chars(d.digest) > LIMITS.digest) out.push({ field: 'digest', message: `摘要最多 ${LIMITS.digest} 个字（现在 ${chars(d.digest)}）` })
  if (chars(d.author) > LIMITS.author) out.push({ field: 'author', message: `作者最多 ${LIMITS.author} 个字（公众号后台的限制）` })
  if (!d.body.trim()) out.push({ field: 'body', message: '正文是空的' })
  if (d.body.length > LIMITS.body) out.push({ field: 'body', message: '正文太长了' })
  if (d.cover && !isCoverRef(d.cover)) out.push({ field: 'cover', message: '封面只认工作台里的图（asset:编号）或 https 地址' })
  return out
}

/** 只提示不拦的 */
export function draftHints(d: Draft): string[] {
  const out: string[] = []
  if (chars(d.title) > TITLE_HINT && chars(d.title) <= LIMITS.title) out.push(`标题 ${chars(d.title)} 个字，手机上会折成两行以上（${TITLE_HINT} 字以内最好）`)
  if (!d.cover) out.push('还没有封面（2.35:1，去后台单独设也行）')
  if (!d.digest) out.push('摘要空着：后台会自动取正文开头')
  return out
}

/** 任意输入收拾成一版稿件；没给的字段沿用上一版（prev），给了空串就是清空 */
export function normalizeDraft(input: unknown, prev: Draft = EMPTY_DRAFT): Draft {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const has = (k: string) => Object.prototype.hasOwnProperty.call(raw, k) && raw[k] !== undefined
  const body = has('body') ? str(raw.body).replace(/\r\n?/g, '\n') : prev.body
  const sources = has('sources') && Array.isArray(raw.sources)
    ? [...new Set(raw.sources.map(cleanSource).filter(Boolean))].slice(0, LIMITS.sources)
    : prev.sources
  return {
    title: has('title') ? oneLine(raw.title) : prev.title,
    digest: has('digest') ? oneLine(raw.digest) : has('summary') ? oneLine(raw.summary) : prev.digest,
    body,
    cover: has('cover') ? str(raw.cover).trim() : prev.cover,
    author: has('author') ? oneLine(raw.author) : prev.author,
    sources,
  }
}

/** 两版是不是一样（一样就不另存一版） */
export function sameDraft(a: Draft, b: Draft): boolean {
  return a.title === b.title && a.digest === b.digest && a.body === b.body && a.cover === b.cover && a.author === b.author && a.sources.join('\n') === b.sources.join('\n')
}
