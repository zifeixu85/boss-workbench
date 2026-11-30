import ReactMarkdown from 'react-markdown'
import { Link, useSearchParams } from 'react-router'
import { kbHref, kbMarkdown } from '@shared/kb-links'

export function KbLink({ href = '', basePath = '', children }: { href?: string; basePath?: string; children?: React.ReactNode }) {
  const [sp] = useSearchParams()
  const wiki = href.startsWith('wbwiki:')
  const to = kbHref(wiki ? href.slice(7) : href, basePath, wiki)
  if (!to) return <span>{children}</span>
  if (!to.startsWith('/kb?')) return <a href={to} onClick={(e) => e.stopPropagation()} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{children}</a>
  const [path, hash] = to.split('#')
  return <Link to={`${path}${sp.get('embed') === '1' ? '&embed=1' : ''}${hash ? `#${hash}` : ''}`} onClick={(e) => e.stopPropagation()} className="text-primary underline underline-offset-2">{children}</Link>
}

/** 详情文字：只放行链接和基本行内格式。HTML、图片、嵌入都不执行。 */
export function KbInline({ text, basePath = '', links = true }: { text?: string | null; basePath?: string; links?: boolean }) {
  return <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
    <ReactMarkdown skipHtml allowedElements={['a', 'strong', 'em', 'del', 'code', 'br']} unwrapDisallowed urlTransform={(url) => url}
      components={{ a: ({ href, children }) => links ? <KbLink href={href} basePath={basePath}>{children}</KbLink> : <span>{children}</span> }}>{kbMarkdown(text ?? '')}</ReactMarkdown>
  </span>
}
