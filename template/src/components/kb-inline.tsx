import ReactMarkdown from 'react-markdown'
import { Link, useSearchParams } from 'react-router'
import { kbHref } from '@shared/kb-links'

/** 详情文字：只放行链接和基本行内格式。HTML、图片、嵌入都不执行。 */
export function KbInline({ text, basePath = '' }: { text?: string | null; basePath?: string }) {
  const [sp] = useSearchParams()
  const source = (text ?? '').replace(/\[\[([^\]\n]+)\]\]/g, (_all, target: string) => {
    const [path, alias] = target.split('|')
    const label = alias || path.split('/').pop()?.replace(/\.md(?=#|$)/i, '') || '原文'
    return `[${label.replace(/[\[\]]/g, '')}](wbwiki:${encodeURIComponent(path)})`
  })
  return <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
    <ReactMarkdown skipHtml allowedElements={['a', 'strong', 'em', 'del', 'code', 'br']} unwrapDisallowed urlTransform={(url) => url}
      components={{ a: ({ href = '', children }) => {
        const wiki = href.startsWith('wbwiki:')
        const to = kbHref(wiki ? href.slice(7) : href, basePath, wiki)
        if (!to) return <span>{children}</span>
        if (!to.startsWith('/kb?')) return <a href={to} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{children}</a>
        const [path, hash] = to.split('#')
        return <Link to={`${path}${sp.get('embed') === '1' ? '&embed=1' : ''}${hash ? `#${hash}` : ''}`} className="text-primary underline underline-offset-2">{children}</Link>
      } }}>{source}</ReactMarkdown>
  </span>
}
