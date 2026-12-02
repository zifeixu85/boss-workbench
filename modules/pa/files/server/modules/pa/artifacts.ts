import { allowedPart, objectFolder } from './artifact-list.ts'
import { realpathSync } from 'node:fs'
import { posix, relative, resolve, sep } from 'node:path'
import { artifactOrigin } from '../../artifact-origin.ts'
import { ROOT } from '../../db.ts'
import { canReadKbPath } from '../../services/kb.ts'
import type { FocusClass, KbObject } from './types.ts'
import { allObjects } from './kb.ts'
import { roles } from './roles.ts'
import { profileFile } from './places.ts'
import { scanArtifacts, outputNames } from './artifact-files.ts'
import { artifactUrl, serveArtifact } from './artifact-service.ts'

const names = () => outputNames(profileFile()?.text ?? '')
export function objectFolders({cls, object}: {cls: FocusClass; object: KbObject}) {
  const folders = new Set<string>()
  const owner = objectFolder(object.path,cls.match)
  if (owner) folders.add(owner)
  for (const dir of object.workdirs) {
    const abs = resolve(ROOT,dir)
    // macOS 的 /var 和 /private/var 可指向同一库根。只消解根自身的别名，库内仍逐段拒绝链接。
    for (const root of new Set([ROOT, realpathSync(ROOT)])) {
      const path = relative(root,abs).split(sep).join('/')
      if (path.split('/').every(allowedPart) && !path.split('/').includes('工作台')) folders.add(path)
    }
  }
  return [...folders]
}
export function artifactsFor(folder:string|null) {
  if (!folder) return []
  return names().flatMap(name => {
    const base = folder + '/' + name
    return scanArtifacts(ROOT,base,canReadKbPath).map(row => ({
      ...row, href:artifactUrl(base,row.path),
      folderHref:artifactUrl(base,row.path.split('/').slice(0,-1).join('/').replace(/(.+)/,'$1/')),
    }))
  })
}
export function artifactResponse(url:URL) {
  // 核心按模块分发前已去掉 /api/m/pa，资源链接仍须带完整公开路径。
  url.pathname = "/api/m/pa" + url.pathname
  return serveArtifact(url,ROOT,base => {
    if (!names().includes(posix.basename(base))) return false
    const owner = posix.dirname(base)
    return allObjects().some(o => objectFolders(o).includes(owner)) || roles().roles.some(r => r.files.length > 0 && r.folder === owner)
  },canReadKbPath,artifactOrigin)
}
