// 调用者提供已登记的对象目录和当前库的读取权限。拒绝任何路径分段上的符号链接。
import { closeSync, lstatSync, openSync, readSync, readdirSync, realpathSync } from 'node:fs'
import { join, posix } from 'node:path'
import { allowedPart, classifyArtifacts, extension, mediaTypes, type ArtifactInput } from './artifact-list.ts'
import { imageSize } from './image-size.ts'

export function checkedPath(root: string, relative: string, readable: (abs: string) => boolean) {
  const parts = relative.split('/')
  if (!parts.every(allowedPart)) return null
  let path = realpathSync(root)
  for (const [i, part] of parts.entries()) {
    path = join(path, part)
    const stat = lstatSync(path, {throwIfNoEntry:false})
    if (!stat || stat.isSymbolicLink() || i < parts.length - 1 && !stat.isDirectory()) return null
  }
  return readable(path) ? path : null
}
export function outputNames(registration: string) {
  const section = registration.match(/^## 成果\s*\r?\n([\s\S]*?)(?=^#{1,2} |$(?![\s\S]))/m)?.[1] ?? ''
  const name = section.match(/^\|\s*成果文件夹\s*\|\s*([^|\r\n]+?)\s*\|/m)?.[1]
  return [...new Set([...(name && allowedPart(name) && name !== '资料' ? [name] : []), 'output','产出','草稿'])]
}

function peek(path: string) {
  const fd = openSync(path, 'r')
  try { const b = Buffer.alloc(65536); return b.toString('utf8', 0, readSync(fd,b,0,b.length,0)) }
  finally { closeSync(fd) }
}
function webResources(path: string, html: string) {
  return [...html.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)].flatMap(([, raw]) => {
    if (/^[a-z]+:|^[/#]/i.test(raw)) return []
    try { return [posix.join(posix.dirname(path), decodeURIComponent(raw.split(/[?#]/)[0]))] } catch { return [] }
  })
}

export function scanArtifacts(root: string, base: string, readable: (abs:string)=>boolean) {
  const files: ArtifactInput[] = []
  function visit(rel: string) {
    const dir = checkedPath(root, rel ? base + '/' + rel : base, readable)
    if (!dir || !lstatSync(dir).isDirectory()) return
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      if (!allowedPart(entry.name)) continue
      const path = rel ? rel + '/' + entry.name : entry.name
      if (entry.isDirectory()) { visit(path); continue }
      if (!entry.isFile()) continue
      const abs = checkedPath(root, base + '/' + path, readable)
      if (!abs) continue
      const ext = extension(path)
      const head = /^(md|txt|html|csv|svg)$/.test(ext) ? peek(abs) : ''
      const prefix = head.replace(/^\uFEFF/, '').split(/\r?\n/).slice(0,20).join('\n')
      files.push({ path, size:lstatSync(abs).size,
        ...(Object.hasOwn(mediaTypes,ext) && mediaTypes[ext].startsWith('image/') ? imageSize(abs) : {}),
        draft:/^类型[:：]\s*["']?草稿["']?\s*$/m.test(prefix) && /^确认[:：]\s*["']?待确认["']?\s*$/m.test(prefix),
        resources:ext === 'html' ? webResources(path,head) : undefined })
    }
  }
  visit('')
  return classifyArtifacts(files)
}
