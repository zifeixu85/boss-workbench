// 只扫描助理主目录和两个约定子目录；兼容旧平铺，不跟随符号链接或任意深层文件夹。
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

export function archiveFiles(root: string, folder: string, readable: (rel: string) => boolean): { name: string; path: string }[] {
  if (!readable(folder)) return []
  const files: { name: string; path: string }[] = []
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`
    if (entry.isFile() && entry.name.endsWith('.md') && !entry.name.startsWith('.') && readable(path)) {
      files.push({ name: entry.name.slice(0, -3), path })
    } else if (entry.isDirectory() && ['参考', '招募记录'].includes(entry.name) && readable(path)) {
      for (const child of readdirSync(join(root, path), { withFileTypes: true })) {
        const rel = `${path}/${child.name}`
        if (child.isFile() && child.name.endsWith('.md') && !child.name.startsWith('.') && readable(rel)) files.push({ name: child.name.slice(0, -3), path: rel })
      }
    }
  }
  return files
}
