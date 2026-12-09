// 项目的类别（2026-12-09）：从项目挂的知识库文件现读——开头字段优先，文件所在的分组文件夹兜底，都没有归“未分类”。口径在 shared/category.ts。
// 不存进数据库：知识库里改了字段、挪了文件夹，下一次读就是新的。读文件照样过知识库的范围检查（不读 / 只读照样生效）。
import { existsSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { ROOT } from '../db.ts'
import { canReadKbPath, readKbTextFile } from './kb.ts'
import { objectMapping } from './kb-objects.ts'
import { splitFrontmatter } from '../../shared/frontmatter.ts'
import { NAV_SECTION_NAMES, UNCATEGORIZED, categoryCounts, categoryNav, categoryOf, clashLabel, type Category, type CategoryLink } from '../../shared/category.ts'

type ClassFolder = { folder: string; patterns: string[] }

/** 知识库登记“我关注的”里的各类文件夹（项目在哪个类文件夹下面，才知道哪一层是分组）；没有登记、读不了就是空的 */
function classFolders(): ClassFolder[] {
  try { return objectMapping().classes.map((c) => ({ folder: c.folder.replace(/^\.\//, '').replace(/\/+$/, ''), patterns: c.patterns ?? [] })) } catch { return [] }
}

/** 这份文件归哪个类文件夹：登记里最长的那个前缀；没登记的库按最上面那一层文件夹算 */
function folderOf(rel: string, classes: ClassFolder[]): ClassFolder | null {
  const hit = classes.filter((c) => c.folder === '.' || c.folder === '' || rel.startsWith(`${c.folder}/`)).sort((a, b) => b.folder.length - a.folder.length)[0]
  if (hit) return hit
  const top = rel.split('/')[0]
  return rel.includes('/') && top ? { folder: top, patterns: [] } : null
}

/** 文件开头的字段，读不了（不存在、设成不读、越出知识库）就是空的 */
const fieldCache = new Map<string, { stamp: string; fields: Record<string, unknown> }>()
function fieldsOf(rel: string): Record<string, unknown> {
  const abs = join(ROOT, rel)
  try {
    if (!existsSync(abs) || !canReadKbPath(abs)) return {}
    const s = statSync(abs)
    if (!s.isFile()) return {}
    const stamp = `${s.mtimeMs}:${s.size}`
    const cached = fieldCache.get(rel)
    if (cached?.stamp === stamp) return cached.fields
    const fields = Object.fromEntries(splitFrontmatter(readKbTextFile(abs)).meta.map((m) => [m.key, m.value || m.list[0] || '']))
    fieldCache.set(rel, { stamp, fields })
    return fields
  } catch { return {} }
}

const NONE: Category = { name: UNCATEGORIZED, from: '' }

/**
 * 一个项目的类别。kbPath 是项目记下的知识库位置。位置上的文件不在了（挪走、改名）就只按记下的位置认文件夹，
 * 不去全库按名字找：列表和概况每次都要算，一个项目扫一遍库太慢；在项目详情里重新挂上文件后类别就跟上。
 */
export function projectCategory(kbPath: string | null | undefined, _name = '', classes: ClassFolder[] = classFolders()): Category {
  if (!kbPath) return NONE
  // 先把反斜杠换成 /，再收拢 ..：顺序反了 a\\..\\..\\x 会漏过去
  const rel = posix.normalize(kbPath.replace(/\\/g, '/')).replace(/^\.\//, '')
  if (rel === '.' || rel === '..' || rel.startsWith('../') || rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) return NONE
  const cls = folderOf(rel, classes)
  return categoryOf({ fields: fieldsOf(rel), path: rel, folder: cls?.folder, patterns: cls?.patterns })
}

/** 给一批项目标上类别（登记只读一次） */
export function withCategory<T extends { kb_path: string | null; name: string }>(rows: T[]): (T & { category: string; category_from: Category['from'] })[] {
  const classes = classFolders()
  return rows.map((p) => { const c = projectCategory(p.kb_path, p.name, classes); return { ...p, category: c.name, category_from: c.from } })
}

/** 导航“项目”下面的子入口：只算项目页上列的（没完成的）；只有一个类别或都没类别时是空的，导航保持原样 */
export function projectNavChildren(rows: { category: string; stage: string }[]): CategoryLink[] {
  return categoryNav('/projects', categoryCounts(rows.filter((p) => p.stage !== '已完成').map((p) => p.category)), '全部项目', undefined, clashLabel('项目', [...NAV_SECTION_NAMES, '联系人']))
}
