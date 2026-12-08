// 知识库里的公众号稿件文件：助理存稿、老板定稿或标记发布时写一份（网页上随手保存只存进工作台，不每次都写知识库）。
// 放哪：知识库登记“位置”表里的“公众号稿件”；没登记就不写，回一句话让助理去问老板。写之前先备份原文件。
// 一篇一份，开头写着 工作台: gzh-article:<编号>，之后的版本覆盖同一份。归属：公众号写作模块。
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, localDate } from '../../db.ts'
import { now } from '../../clock.ts'
import { kbRegistration, backupKbFile, canReadKbPath, readKbTextFile, writeKb } from '../../services/kb.ts'
import { articleRow, latestVersion, setKbPath } from './articles.ts'

export const NO_WORKS_FOLDER = '还没登记公众号稿件放哪：稿子存进了工作台，知识库里没存稿件文件。问老板稿子平时放哪个文件夹，在知识库登记“位置”表里加一行“| 公众号稿件 | <文件夹> |”，再存一次就会写进去'

/** 稿件文件夹的名字：不出知识库、不是隐藏文件夹、不是工作台自己的 */
const okFolder = (f: string) => f.split('/').every((s) => s && s !== '..' && !s.startsWith('.') && !['程序', '数据', '备份', '工作台', 'node_modules'].includes(s))
const safeName = (s: string) => s.replace(/[\\/:*?"<>|#^[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
const yamlString = (s: string) => JSON.stringify(s.replace(/\s+/g, ' ').trim())

export function worksFolder(): string | null {
  const text = kbRegistration().text
  const position = text.match(/^##\s*位置\s*\r?\n([\s\S]*?)(?=^##\s|$(?![\s\S]))/m)?.[1] ?? ''
  const row = position.split(/\r?\n/).find((l) => /^\|\s*公众号稿件\s*\|/.test(l))
  const folder = row?.split('|')[2]?.trim().replace(/^\/+|\/+$/g, '')
  return folder && okFolder(folder) ? folder : null
}

function findWorkFile(folder: string, id: string): string | null {
  const dir = join(ROOT, folder)
  if (!existsSync(dir) || !canReadKbPath(dir)) return null
  const mark = `工作台: gzh-article:${id}`
  const hit = readdirSync(dir).filter((f) => f.endsWith('.md')).find((f) => readKbTextFile(join(dir, f)).includes(mark))
  return hit ? `${folder}/${hit}` : null
}

/** 知识库里的状态：工作台的状态照写，选题和写稿中都算草稿 */
const kbStatus = (s: string) => (s === '定稿' || s === '已发布' || s === '已放弃' ? s : '草稿')

export function workText(id: string, o: { day: string; created: string }): string {
  const a = articleRow(id)
  const v = latestVersion(id)
  if (!v) throw new Error('这篇还没有稿子')
  const d = v.draft
  const src = d.sources.map((x) => x.replace(/\.md$/, ''))
  return [
    '---', '类型: 公众号稿件', `名称: ${yamlString(d.title)}`, `状态: ${kbStatus(a.status)}`, '平台: 公众号',
    ...(a.account ? [`账号: ${yamlString(a.account)}`] : []), `日期: ${o.created}`, `更新: ${o.day}`,
    ...(a.published_on ? [`发布日期: ${a.published_on}`] : []), ...(a.published_url ? [`发布链接: ${a.published_url}`] : []),
    '确认: 待确认', '隐私: 内部',
    '来源:', ...(src.length ? src.map((x) => `  - "[[${x}]]"`) : [`  - 和${v.by}的对话`]),
    `写的人: ${v.by}`, `版本: ${v.version}`, `工作台: gzh-article:${id}`, '---', '',
    `# ${d.title}`, '',
    ...(d.digest ? ['> 摘要：' + d.digest, ''] : []),
    ...(d.author ? [`作者：${d.author}`, ''] : []),
    d.body.trim(), '',
    '## 来源', ...(src.length ? src.map((x) => `- [[${x}]]`) : [`- 和${v.by}的对话`]), '',
  ].join('\n')
}

export interface WorkSync { kb: string | null; backup?: string; note?: string }
/** 把这一篇最新的一版写进知识库（先备份旧文件）。没登记位置就不写，回一句提示 */
export function syncWork(id: string): WorkSync {
  const folder = worksFolder()
  if (!folder) return { kb: null, note: NO_WORKS_FOLDER }
  const a = articleRow(id)
  const d = now()
  const day = localDate(d)
  const existing = (a.kb_path && existsSync(join(ROOT, a.kb_path)) && readKbTextFile(join(ROOT, a.kb_path)).includes(`工作台: gzh-article:${id}`) ? a.kb_path : null) ?? findWorkFile(folder, id)
  const created = existing ? (readKbTextFile(join(ROOT, existing)).match(/^日期: (\d{4}-\d{2}-\d{2})$/m)?.[1] ?? day) : day
  const kb = existing ?? `${folder}/${day} ${safeName(a.title) || id}.md`
  const stamp = `${day}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`
  const backup = existing ? backupKbFile(existing, stamp) ?? undefined : undefined
  mkdirSync(join(ROOT, folder), { recursive: true })
  writeKb(kb, workText(id, { day, created }))
  setKbPath(id, kb)
  return { kb, ...(backup ? { backup } : {}) }
}
