// 对象正文和独立往来文件共用这一个入口：档案登记用 boss-kb 的副本，读写仍过工作台的范围检查。
import { existsSync, lstatSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { ROOT } from '../db.ts'
import { BadRequest } from './common.ts'
import { assertKbAccess, canReadKbPath, kbPath, readKbTextFile } from './kb.ts'
import { readMapping, objectFiles, objectSections, SECTION_KEYS, DATED_HEADINGS, safeRel, writable, isNewSkeleton, logOrder, type ObjectClass } from '../../scripts/kb-check.mjs'

export function objectMapping() {
  for (const rel of ['知识库档案.md', '01-AI协作/建库档案.md']) if (existsSync(join(ROOT, rel))) assertKbAccess(join(ROOT, rel))
  return readMapping(ROOT)
}
export function objectClasses(rel: string): ObjectClass[] {
  return objectMapping().classes.filter((c) => canReadKbPath(join(ROOT, c.folder)) && objectFiles(ROOT, c.folder, c.patterns, c.type).some((p) => p.replace(/^\.\//, '') === rel))
}
export const objectClass = (rel: string) => objectClasses(rel).sort((a, b) => b.folder.length - a.folder.length)[0]

/** 外置往来只认文件夹对象的同目录文件名；单文件对象仍读写自己的正文，不借别人的记录。没登记仍用正文。 */
export function externalLogPath(rel: string, cls?: ObjectClass): string | null {
  const name = cls?.names.sections.往来记录
  if (!name || !/\.md$/i.test(name) || !/\/README\.md$/i.test(rel)) return null
  if (!safeRel(name) || /[\\/]/.test(name) || /^readme\.md$/i.test(name)) throw new BadRequest('往来记录只能登记对象同目录的一份 .md 文件，不能越出对象文件夹，也不能指回 README.md')
  return `${dirname(rel)}/${name}`
}

/** 文件及对象目录都不能是链接；缺文件不自动建，留给老板在知识库里处理。 */
export function plainKbFile(rel: string, write = false): string {
  const abs = resolve(ROOT, rel)
  if (!abs.startsWith(ROOT + sep)) throw new BadRequest(`路径越出了知识库：${rel}`)
  let p = ROOT
  for (const part of relative(ROOT, abs).split(sep)) {
    p = join(p, part)
    let stat
    try { stat = lstatSync(p) } catch { throw new BadRequest(`文件现在没有：${rel}，先回知识库确认要建的文件`) }
    if (stat.isSymbolicLink()) throw new BadRequest(`这个位置是链接（或路径上有链接），不顺着链接读写：${rel}`)
  }
  if (!lstatSync(abs).isFile()) throw new BadRequest(`这不是一份普通文件：${rel}`)
  return assertKbAccess(kbPath(rel), write)
}

export function readObjectParts(rel: string, cls = objectClass(rel)) {
  const text = readKbTextFile(join(ROOT, rel))
  const secs = objectSections(text)
  const parts: Record<string, string> = {}
  const problems: string[] = []
  let logPath: string | null = null
  for (const key of SECTION_KEYS) {
    const registered = cls?.names.sections[key]
    const name = registered && !/\.md$/i.test(registered) ? registered : key
    if (key === '往来记录') {
      try {
        logPath = externalLogPath(rel, cls)
        if (logPath) { parts[key] = readKbTextFile(plainKbFile(logPath)); continue }
      } catch (e) { parts[key] = ''; problems.push((e as Error).message); continue }
    }
    parts[key] = secs.filter((s) => name === DATED_HEADINGS ? /^\d{4}[-./年]\d{1,2}/.test(s.title) : s.title === name || name.split(/\s+\/\s+/).includes(s.title)).map((s) => s.body).join('\n').trim()
  }
  return { text, parts, logPath, problems, sectionNames: { ...cls?.names.sections } }
}

/** 写独立记录前的规矩和 find_kb.mjs 一致：自己的结构要登记可写，四处叫法齐；标准骨架可追加。 */
export function writableLog(rel: string, cls = objectClass(rel)): { path: string; text: string } | null {
  plainKbFile(rel, true)
  const path = externalLogPath(rel, cls)
  if (!path) return null
  const mapping = objectMapping()
  if (mapping.overlaps.length) throw new BadRequest(`登记有问题，先不写：${mapping.overlaps[0]}`)
  const owners = objectClasses(rel)
  if (!owners.length || !owners.every((c) => writable(c) || (isNewSkeleton(ROOT) && !c.custom))) throw new BadRequest('这类还没登记可写；先在知识库对齐四处叫法，并确认“可写 | 是”')
  const text = readKbTextFile(plainKbFile(path, true))
  try { logOrder(text) } catch (e) { throw new BadRequest((e as Error).message) }
  return { path, text }
}
