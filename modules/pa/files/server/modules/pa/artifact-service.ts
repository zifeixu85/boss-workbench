import { createReadStream, closeSync, constants, fstatSync, lstatSync, openSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import { Readable } from 'node:stream'
import { allowedPart, extension, mediaTypes, resourceTypes } from './artifact-list.ts'
import { checkedPath } from './artifact-files.ts'

const prefix = '/api/m/pa/artifacts/'
const fileTypes = { ...mediaTypes, ...resourceTypes }
const encode = (rel:string) => rel.split('/').map(encodeURIComponent).join('/')
export function artifactUrl(base:string, rel:string) {
  return prefix + Buffer.from(base).toString('base64url') + '/' + encode(rel)
}
const escape = (s:string) => s.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!))
export function serveArtifact(url:URL, root:string, authorized:(base:string)=>boolean, readable:(abs:string)=>boolean, pageOrigin:string): Response {
  const missing = () => new Response(null,{status:404})
  if (!url.pathname.startsWith(prefix)) return missing()
  const [key,...encoded] = url.pathname.slice(prefix.length).split('/')
  const base = Buffer.from(key, 'base64url').toString()
  if (!key || Buffer.from(base).toString('base64url') !== key || !base.split('/').every(allowedPart) || !authorized(base)) return missing()
  const directory = encoded.at(-1) === ''
  if (directory) encoded.pop()
  let parts: string[]
  try { parts = encoded.map(decodeURIComponent) } catch { return missing() }
  if (!parts.every(allowedPart)) return missing()
  const rel = parts.join('/')
  const abs = checkedPath(root, [base,...parts].join('/'), readable)
  if (!abs) return missing()
  const headers = new Headers({
    'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer', 'cache-control':'private, no-store',
  })
  const stat = lstatSync(abs)
  if (directory && stat.isDirectory()) {
    const links = readdirSync(abs,{withFileTypes:true}).flatMap(e => {
      if (!allowedPart(e.name) || !(e.isDirectory() || e.isFile() && Object.hasOwn(fileTypes,extension(e.name)))) return []
      const path = posix.join(rel,e.name)
      if (!checkedPath(root, base + '/' + path, readable)) return []
      return [`<li><a href="${escape(artifactUrl(base,path) + (e.isDirectory() ? '/' : ''))}">${escape(e.name)}</a></li>`]
    })
    headers.set('content-type','text/html; charset=utf-8')
    return new Response('<!doctype html><html lang="zh"><meta charset="utf-8"><title>成果文件夹</title><h1>成果文件夹</h1><ul>'+links.join('')+'</ul></html>',{headers})
  }
  const ext = extension(rel)
  if (directory || !stat.isFile()) return missing()
  // 自定义数据（例如 .bin）也可以作为网页资源读取；仅在成果专用源提供兜底类型。
  const type = Object.hasOwn(fileTypes,ext) ? fileTypes[ext] : undefined
  if (!type && url.origin !== pageOrigin) return missing()
  if (ext === 'html' && url.origin !== pageOrigin) {
    headers.set('location', new URL(url.pathname + url.search, pageOrigin).href)
    return new Response(null, {status:302, headers})
  }
  if (ext === 'svg') headers.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox")
  headers.set('content-type', type?.startsWith('text/') ? type + '; charset=utf-8' : type ?? 'application/octet-stream')
  if (/^(docx|xlsx|pptx|csv)$/.test(ext)) headers.set('content-disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(posix.basename(rel)))
  let fd: number
  try { fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)) }
  catch { return missing() }
  const opened = fstatSync(fd)
  if (!opened.isFile() || opened.dev !== stat.dev || opened.ino !== stat.ino || checkedPath(root, [base,...parts].join('/'), readable) !== abs) {
    closeSync(fd)
    return missing()
  }
  headers.set('content-length', String(opened.size))
  return new Response(Readable.toWeb(createReadStream(abs, {fd, autoClose:true})) as ReadableStream,{headers})
}
