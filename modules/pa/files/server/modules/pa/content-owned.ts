// 内容中心持有的稿件不再作为关注对象或通用文件产出重复展示。
// 兼容旧“类型: 作品 + 平台: 小红书”；不按目录名或文件名猜，也不改原文件。
import { resolve, relative, isAbsolute } from 'node:path'
import { ROOT } from '../../db.ts'
import { canReadKbPath, readKbTextFile } from '../../services/kb.ts'
import { splitFrontmatter } from '../../../shared/frontmatter.ts'
import { objectFiles } from '../../../scripts/kb-check.mjs'

export function isContentDraft(text: string): boolean {
  const meta = splitFrontmatter(text).meta
  const value = (key: string) => (meta.find((m) => m.key === key)?.value ?? '').replace(/^["']|["']$/g, '')
  return /^xhs-piece:/.test(value('工作台')) || value('类型') === '小红书稿件' || (value('类型') === '作品' && value('平台') === '小红书')
}
export function isContentDraftFile(path: string): boolean {
  const abs = resolve(ROOT, path), rel = relative(ROOT, abs)
  if (rel.startsWith('..') || isAbsolute(rel) || !/\.md$/i.test(rel) || !canReadKbPath(abs)) return false
  try { return isContentDraft(readKbTextFile(abs)) } catch { return false }
}

/** 仅过滤读入的关注表：旧稿件专属类不留空入口，混有其他作品则保留。 */
export function focusProfileText(text: string): string {
  let focus = false, head: string[] = []
  return text.split(/\r?\n/).map((line) => {
    if (/^##\s/.test(line)) focus = /^##\s*我关注的\s*$/.test(line)
    if (!focus || !line.trim().startsWith('|')) return line
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((s) => s.trim().replace(/^`|`$/g, ''))
    if (cells[0] === '类型') { head = cells; return line }
    const [name, folder] = cells
    if (name === '小红书账号') return ''
    if (!folder || folder.startsWith('/') || folder.split('/').includes('..') || !canReadKbPath(resolve(ROOT, folder))) return line
    const patterns = (cells[head.indexOf('文件怎么认')] ?? '').split(/[;；]/).map((s) => s.trim()).filter(Boolean)
    const files = objectFiles(ROOT, folder, patterns, undefined)
    return files.length > 0 && files.every(isContentDraftFile) ? '' : line
  }).join('\n')
}
