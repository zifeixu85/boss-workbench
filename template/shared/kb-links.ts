/** 链接只允许网页、邮件和库内路径。拒绝越界、危险协议和坏转义；不拼文件系统 URL。 */
export function kbHref(raw: string, basePath = '', wiki = false): string | null {
  let href: string
  try { href = decodeURIComponent(raw).trim() } catch { return null }
  if (!href || [...href].some((c) => c.charCodeAt(0) < 32) || href.includes('\\') || href.startsWith('//')) return null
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

/** 来源里已经有 Markdown / 双链就交给行内渲染；裸文件路径显示短名，根路径与相对路径分开。 */
export function kbSourceFile(raw: string, basePath: string): { name: string; to?: string } {
  const text = raw.trim().replace(/^[-*]\s+/, '')
  if (!text || /[[\]\n]/.test(text) || !/^(?:[^\s]+\/[^\s]+|[^\s]+\.md)$/i.test(text)) return { name: text }
  const to = kbHref(text, basePath, !/^\.{1,2}\//.test(text))
  return to ? { name: text.split('/').pop()!.replace(/\.md$/i, ''), to } : { name: '来源地址无法打开' }
}
