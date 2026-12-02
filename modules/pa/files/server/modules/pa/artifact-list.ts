// 输入是相对于一个成果目录的快照。分类不读取文件系统。
import { posix } from 'node:path'

export type ArtifactInput = { path: string; size: number; width?: number; height?: number; draft?: boolean; resources?: string[] }
export type Artifact = { path: string; name: string; related: number; draft: boolean }
export const mediaTypes: Record<string, string> = {
  html:'text/html', md:'text/plain', txt:'text/plain', csv:'text/csv', pdf:'application/pdf',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', svg:'image/svg+xml',
  mp3:'audio/mpeg', m4a:'audio/mp4', mp4:'video/mp4', mov:'video/quicktime',
}
// 网页可引用的配套资源只参与传输和附属文件计数。
export const resourceTypes: Record<string, string> = {
  js:'text/javascript', mjs:'text/javascript', json:'application/json', map:'application/json',
  wasm:'application/wasm', webmanifest:'application/manifest+json', ico:'image/x-icon', avif:'image/avif',
  css:'text/css', woff:'font/woff', woff2:'font/woff2', ttf:'font/ttf', otf:'font/otf',
}
// 只有 README 或登记为固定入口文件名的对象才独占父目录。平铺档案没有自己的成果目录。
export function objectFolder(path: string, patterns: string[] = []) {
  const normalized = path.replaceAll('\\','/')
  const name = posix.basename(normalized)
  const ownsFolder = /^README\.md$/i.test(name) || patterns.some(p => p.includes('/') && posix.basename(p) === name)
  return ownsFolder && normalized.includes('/') ? posix.dirname(normalized) : null
}
export const extension = (path: string) => posix.extname(path).slice(1).toLowerCase()
export const allowedPart = (part: string) => !!part && !part.startsWith('.') && !/[\\/:*?"<>|\x00-\x1f]/.test(part)
  && !/[ .]$/.test(part) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)
  && !/^(?:node_modules$|~\$)|(?:~|\.tmp|\.bak|\.swp)$/i.test(part)
const resourcesDir = /^(?:assets?|css|js|fonts?|images?|img|scripts?|styles?|.+_files)$/i
function displayable(f: ArtifactInput) {
  const ext = extension(f.path)
  if (!Object.hasOwn(mediaTypes, ext)) return false
  if (mediaTypes[ext].startsWith('image/')) return !/icon|logo/i.test(posix.basename(f.path))
    && f.size >= 20 * 1024 && Math.min(f.width ?? Infinity, f.height ?? Infinity) > 256
  return true
}

export function classifyArtifacts(files: ArtifactInput[]): Artifact[] {
  const valid = files.filter(f => f.path.split('/').every(allowedPart))
  const paths = new Set(valid.map(f => f.path))
  const rows = new Map<string, Artifact>()
  const attachments = new Map<string, number>()
  const pages = valid.filter(f => extension(f.path) === 'html').sort((a,b) => a.path.localeCompare(b.path))
  const byFolder = new Map<string, string>()
  const referenced = new Map<string, string>()
  for (const page of pages) {
    const folder = posix.dirname(page.path)
    if (!byFolder.has(folder)) byFolder.set(folder, page.path)
    for (const ref of page.resources ?? []) referenced.set(ref, page.path)
  }
  for (const file of valid) {
    const parts = file.path.split('/')
    let owner: string | undefined
    let resource = false
    for (let i = 0; i < parts.length - 1; i++) {
      const folder = parts.slice(0, i + 1).join('/')
      if (resourcesDir.test(parts[i])) {
        const parent = posix.dirname(folder)
        const sibling = folder.replace(/_files$/i, '.html')
        owner = paths.has(sibling) && sibling !== folder ? sibling : byFolder.get(parent)
        resource = !!owner
        break
      }
      const index = folder + '/index.html'
      if (paths.has(index)) { owner = index; break }
    }
    owner ??= referenced.get(file.path)
    if (!owner && !displayable(file)) owner = byFolder.get(posix.dirname(file.path))
    if (owner && owner !== file.path) { attachments.set(owner, (attachments.get(owner) ?? 0) + 1); continue }
    if (resource || !displayable(file)) continue
    const name = owner === file.path && parts.at(-1) === 'index.html' ? parts.at(-2)! : parts.at(-1)!
    rows.set(file.path, { name, path: file.path, related: 0, draft: !!file.draft })
  }
  return [...rows.values()].map(row => ({...row, related: attachments.get(row.path) ?? 0})).sort((a,b) => a.path.localeCompare(b.path,'zh'))
}
