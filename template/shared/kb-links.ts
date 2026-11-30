/** 链接只允许网页、邮件和库内路径。拒绝越界、危险协议和坏转义；不拼文件系统 URL。 */
export function kbHref(raw: string, basePath = '', wiki = false): string | null {
  let href: string
  try { href = decodeURIComponent(raw).trim() } catch { return null }
  if (!href || /[\u0000-\u001f\\]/.test(href) || href.startsWith('//')) return null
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
