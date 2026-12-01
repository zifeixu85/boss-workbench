/** 链接只允许网页、邮件和库内路径。拒绝越界、危险协议和坏转义；不拼文件系统 URL。 */
export function kbHref(raw: string, basePath = '', wiki = false): string | null {
  let href: string
  try { href = decodeURIComponent(raw).trim() } catch { return null }
  if (!href || [...href].some((c) => c.charCodeAt(0) < 32) || /[<>]/.test(href) || /^(?:原对话链接|原文链接|待补(?:充)?(?:链接|地址)?|链接地址|URL)$/i.test(href) || href.includes('\\') || href.startsWith('//')) return null
  if (/^codex:\/\/threads\/[a-zA-Z0-9-]+$/.test(href)) return href
  if (/^claude:\/\/code\/continue\?session=[a-zA-Z0-9_-]+$/.test(href)) return href
  if (!wiki && /^\/(progress|focus\/-)\?/.test(href)) {
    const url = new URL(href, 'http://workbench.local')
    const key = url.pathname === '/progress' ? 's' : 'o'
    const value = url.searchParams.get(key)
    if (value && !value.split('/').includes('..') && (key !== 's' || /^(codex|claude):[a-zA-Z0-9-]+$/.test(value))) return `${url.pathname}?${key}=${encodeURIComponent(value)}`
    return null
  }
  if (/^(https?:|mailto:)/i.test(href)) return href
  if (/^[a-z][\w+.-]*:/i.test(href)) return null
  const [file, anchor = ''] = href.split('#')
  const parts = file.startsWith('/') || wiki ? [] : basePath.split('/').slice(0, -1)
  if (!file) return basePath ? `/kb?path=${encodeURIComponent(basePath)}${anchor ? `#${encodeURIComponent(anchor)}` : ''}` : null
  for (const segment of file.split('/')) {
    if (segment === '..') { if (!parts.length) return null; parts.pop() }
    else if (segment && segment !== '.') parts.push(segment)
  }
  let path = parts.join('/')
  if (wiki && !/\.[^/]+$/.test(path)) path += '.md'
  return path ? `/kb?path=${encodeURIComponent(path)}${anchor ? `#${encodeURIComponent(anchor)}` : ''}` : null
}

/** 双链转为 Markdown 链接，供行内片段和整篇阅读共用；占位地址只留标题。 */
export function kbMarkdown(text: string): string {
  return text.replace(/(`{3,}[\s\S]*?`{3,}|~{3,}[\s\S]*?~{3,}|`+[^`\n]*`+)|\[([^\]\n]+)\]\(\s*<([^<>\n]+)>\s*\)|\[\[([^\]\n]+)\]\]/g,
    (all, code: string | undefined, label: string | undefined, target: string | undefined, wiki: string | undefined) => {
      if (code) return code // 代码里的双链示例原样显示，不改写成 wbwiki 地址。
      if (target) return /^(?:https?:|mailto:|codex:\/\/threads\/|claude:\/\/code\/continue\?)/i.test(target) || /\.md(?:#|$)/i.test(target) ? all : label!
      if (!wiki) return all
      const [path, alias] = wiki.split('|')
      const wikiLabel = alias || path.split('/').pop()?.replace(/\.md(?=#|$)/i, '') || '原文'
      return `[${wikiLabel.replace(/[[\]]/g, '')}](wbwiki:${encodeURIComponent(path)})`
    })
}

/** 来源里已经有 Markdown / 双链就交给行内渲染；裸文件路径显示短名，根路径与相对路径分开。 */
export function kbSourceFile(raw: string, basePath: string): { name: string; to?: string } {
  const text = raw.trim().replace(/^[-*]\s+/, '')
  if (!text || /[[\]\n]/.test(text) || !/^(?:[^\s]+\/[^\s]+|[^\s]+\.md)$/i.test(text)) return { name: text }
  const to = kbHref(text, basePath, !/^\.{1,2}\//.test(text))
  return to ? { name: text.split('/').pop()!.replace(/\.md$/i, ''), to } : { name: '来源地址无法打开' }
}
