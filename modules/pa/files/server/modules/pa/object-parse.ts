// 对象文件（约定第 3 节）：开头几行固定信息 + 现在 / 下一步 / 往来记录 / 来源 四个小节。项目和“我关注的”各类对象都是这一种格式。
import { bullets, front, list, sections, str, unlink } from './text.ts'
import { typeDef } from './type-library.ts'
import { stageOf, UNMATCHED } from './stages.ts'
import type { FocusClass, KbObject } from './types.ts'

export const REQUIRED = ['类型', '名称', '状态', '更新', '确认', '隐私', '来源']
const KNOWN = new Set([...REQUIRED, 'aliases', '别名', '关联', '工作文件夹'])

/** 对象叫什么：<文件夹>/<名称>.md 取文件名；<文件夹>/<名称>/README.md 取文件夹名 */
export function objectNameFromPath(path: string, cls?: Pick<FocusClass, 'match' | 'nameFrom'>): string {
  const parts = path.split('/')
  const full = parts[parts.length - 1]
  const file = full.replace(/\.md$/i, '')
  const parent = parts.length > 1 ? parts[parts.length - 2] : ''
  // “名称取自”登记了就照登记（和知识库工具 objectName 一个口径）
  if (cls?.nameFrom?.includes('文件夹') && parent) return parent
  if (cls?.nameFrom?.includes('文件名')) return file
  // 文件夹式的对象：入口文件不一定叫 README。“文件怎么认”里写明了文件名的（*/_INDEX.md、*/*/项目总览.md），名字是文件夹的，不是那个固定的文件名
  const fixed = (cls?.match ?? []).filter((p) => p.includes('/')).map((p) => p.split('/').pop() ?? '').filter((n) => n && !n.includes('*')).map((n) => n.toLowerCase())
  return parent && (/^readme$/i.test(file) || fixed.includes(full.toLowerCase())) ? parent : file
}

/** 往来记录的一行：“日期｜渠道｜内容”；竖线全角半角都认；带“待确认”的标出来 */
function logLine(text: string): KbObject['log'][number] {
  const m = text.match(/^(\d{4}-\d{2}-\d{2})\s*[｜|]\s*([^｜|]*?)\s*[｜|]\s*([\s\S]*)$/)
  const pending = /待确认/.test(text)
  return m ? { date: m[1], channel: m[2], text: m[3].trim(), pending } : { date: '', channel: '', text, pending }
}

/** 独立文件常带文件标题、日期小标题和多行正文；标题不算一条往来。 */
function fileLog(md: string): KbObject['log'] {
  const out: KbObject['log'] = []
  for (const raw of front(md).body.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const dated = line.match(/^(?:#{1,6}\s+|[-*]\s+)(\d{4}-\d{2}-\d{2})\b(.*)$/)
    if (dated) {
      const text = `${dated[1]}${dated[2]}`
      const parsed = logLine(text)
      out.push(parsed.date ? parsed : { date: dated[1], channel: '', text: dated[2].trim(), pending: /待确认/.test(text) })
    } else if (/^#\s/.test(line)) continue
    else if (out.length) { const last = out[out.length - 1]; last.text += `${last.text ? '\n' : ''}${raw}`; last.pending ||= /待确认/.test(raw) }
    else out.push(logLine(line.replace(/^[-*]\s+/, '')))
  }
  return out
}

export function parseObject(md: string, path: string, parts?: Record<string, string>, externalLog = false, cls?: FocusClass): KbObject {
  const { meta, body } = front(md)
  const sec = parts ?? Object.fromEntries(sections(body).map((s) => [s.title, s.text]))
  const fields = Object.fromEntries(Object.entries(meta).filter(([k]) => !KNOWN.has(k)).map(([k, v]) => [k, Array.isArray(v) ? v.map(unlink).join('、') : unlink(v)]))
  const warnings: string[] = []
  if (meta['别名'] !== undefined) warnings.push('“别名”要改成 aliases（Obsidian 只认这个名字）')
  if (['aliases', '别名', '关联', '工作文件夹', '来源'].some((k) => typeof meta[k] === 'string' && /[、,，]/.test(meta[k] as string))) warnings.push('多个值要写成列表（每行一个“  - ”），不用顿号')
  if (list(meta['关联']).some((v) => !/^\[\[.+\]\]$/.test(v))) warnings.push('关联要写成带引号的双链，比如 "[[02-项目/春节茶礼]]"')
  const type = str(meta['类型'])
  if (type && !typeDef(type)) warnings.push(`类型“${type}”不在类型库里`)
  // 开头没写“类型”的，是老板自己的写法（按对照表登记进来的，升级检查承诺不用搬、不用改名；2026-11-26 A梦 实测）：
  // 不报缺字段、不报写法要改；“现在”“下一步”读不到就留空，页面上不显示那一块（约定 9.4）
  const own = !type
  const statusField = cls?.statusField || '状态'
  const status = cls?.statusOff ? '' : str(meta[statusField])
  const missing = own ? [] : REQUIRED.filter((k) => !(k === '状态' && cls?.statusOff) && !str(meta[k === '状态' ? statusField : k])).map((k) => k === '状态' ? statusField : k)
  const visibleWarnings = own ? [] : warnings
  if (cls && status && stageOf(cls, status) === UNMATCHED) visibleWarnings.push(`状态“${status}”在对照表里没有对应的阶段；请到 ${cls.statusLocation || `AGENTS.md 里的登记“我关注的”中“${cls.name}”这一行`}，在“状态对照”里补上或改正“${status}=未开始 / 进行中 / 已结束”（先确认它算哪个阶段）。`)
  return {
    type, name: (cls?.nameFrom?.includes('文件夹') ? '' : str(meta['名称'])) || objectNameFromPath(path, cls), path,
    status, updated: str(meta['更新']), confirm: str(meta['确认']), privacy: str(meta['隐私']),
    source: list(meta['来源']).map(unlink), aliases: list(meta['aliases'] ?? meta['别名']).map(unlink),
    links: list(meta['关联']).map(unlink).map((l) => l.replace(/\.md$/i, '')), workdirs: list(meta['工作文件夹']),
    fields,
    now: sec['现在'] ?? '',
    next: (sec['下一步'] ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^[-*+]\s+\[([ xX])\]\s*(.*)$/); return { text: m ? m[2] : l.replace(/^(?:[-*+]|\d+[.、])\s+/, ''), done: !!m && m[1] !== ' ', checkbox: !!m } }),
    log: externalLog ? fileLog(sec['往来记录'] ?? '') : bullets(sec['往来记录'] ?? '').map(logLine),
    sources: bullets(sec['来源'] ?? '').map(unlink),
    missing,
    warnings: visibleWarnings,
    own,
  }
}
