import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../db.ts'
import { readKbTextFile } from './kb.ts'
import { moduleHooks } from '../module-hooks.ts'
import { isOn } from './modules.ts'
import { sections, SECTION_KEYS, FIELD_KEYS, STRIP_DATE_KEY, WRITABLE_KEY } from '../../scripts/kb-mapping.mjs'
import { objectMapping, readObjectParts } from './kb-objects.ts'
import { DEFAULT_TABS, PROJECT_CARDS, CLIENT_CARDS, OBJECT_CARDS, sectionTabId, type DetailExtension, type ObjectLayout } from '../../shared/object-layout.ts'

/** 配置只放知识库档案；boss-kb 登记、工作台现读。保留原有 mapping 副本，不另改协议。 */
export function detailProfileText(): string {
  for (const p of ['知识库档案.md', '01-AI协作/建库档案.md']) if (existsSync(join(ROOT, p))) return readKbTextFile(join(ROOT, p))
  return ''
}
const split = (s: string) => s.split(/[、,，;；]/).map((x) => x.trim()).filter(Boolean)
const rows = (text: string, title: string): string[][] => {
  const body = sections(text).find((s) => s.title === title)?.body ?? ''
  return body.split('\n').filter((l) => l.trim().startsWith('|') && !/^\|[\s:|-]+\|?$/.test(l.trim())).slice(1)
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((v) => v.trim().replace(/^`|`$/g, '')))
}
const standard = new Set([...SECTION_KEYS, ...FIELD_KEYS, STRIP_DATE_KEY, WRITABLE_KEY, '状态', '名称', '负责人', '联系人'])

export function layoutFor(type: string, text = '', extensions: DetailExtension[] = []): ObjectLayout {
  const config = rows(text, `详情：${type}`)
  const inheritance = config.find((r) => r[0] === '继承')?.[1] ?? type
  const base = inheritance === '客户' || inheritance === 'client' ? 'client' : inheritance === '项目' || inheritance === 'project' ? 'project' : 'object'
  const tabs = DEFAULT_TABS.map((t) => ({ ...t, sections: [...t.sections] }))
  let cards = (base === 'client' ? CLIENT_CARDS : base === 'project' ? PROJECT_CARDS : OBJECT_CARDS).map((c) => ({ ...c }))
  const warnings: string[] = []
  // 模块只追加；不覆盖基础页签；同名 id 不静默替换。
  for (const e of extensions.filter((e) => e.type === type || e.type === '*')) {
    for (const tab of e.tabs ?? []) {
      if (!tab.id || !tab.label || !Array.isArray(tab.sections) || tabs.some((t) => t.id === tab.id)) { warnings.push(`模块页签“${tab.label || tab.id}”重复或没写完整，已保留原有页签。`); continue }
      tabs.push({ ...tab, sections: [...tab.sections] })
    }
    if (e.cards?.length) cards = e.cards.slice(0, 4).map((c) => ({ ...c }))
  }
  // “详情：类型”表：页签 | 放什么；基础页签可用 id 或显示名，额外的行自动加页签。
  const seen = new Set<string>()
  for (const [label, content = ''] of config) {
    if (!label || label === '继承') continue
    const tab = tabs.find((t) => t.id === label || t.label === label)
    const configId = tab?.id ?? sectionTabId(label)
    if (seen.has(configId)) { warnings.push(`“${label}”登记了两次，采用第一行。`); continue }
    seen.add(configId)
    if (tab) { tab.sections = split(content); delete tab.count }
    else tabs.push({ id: sectionTabId(label), label, sections: split(content) })
  }
  // 只有额外登记的正文小节自动生成页签。boss-kb 的“更新（字段）”等元信息、
  // 自定义“字段:…”都不是小节；字段要在详情 / 小卡表里明确安排。
  for (const [name] of rows(text, `叫法：${type}`)) {
    if (!name || standard.has(name) || /[（(]字段[）)]$|^字段[:：]/.test(name) || tabs.some((t) => t.sections.includes(name))) continue
    const label = name.replace(/^字段[:：]/, '')
    const id = sectionTabId(name)
    if (!tabs.some((t) => t.id === id)) tabs.push({ id, label, sections: [name] })
  }
  const customCards = rows(text, `小卡：${type}`).filter((r) => r[0] && r[1]).map(([label, value]) => ({ label, value }))
  if (customCards.length) cards = customCards.slice(0, 4)
  return { type, base, tabs, cards, warnings }
}
export function detailExtensions(ref?: import('../../shared/object-detail.ts').ObjectRef): DetailExtension[] {
  return moduleHooks().filter((m) => isOn(m.module)).flatMap((m) => { try { return m.hooks.objectDetails?.(ref) ?? [] } catch { return [] } })
}
export function detailLayouts(): ObjectLayout[] {
  let text = '', types = ['项目', '客户']
  try { text = detailProfileText(); types = [...new Set([...types, ...objectMapping().classes.map((c) => c.type)])] } catch { /* 默认版照常可用，详情有读取提示 */ }
  const extensions = detailExtensions()
  types = [...new Set([...types, ...extensions.map((e) => e.type).filter((t) => t && t !== '*')])]
  return types.map((t) => layoutFor(t, text, extensions))
}
/** 扩展内容只取档案登记的小节 / 字段。未登记的正文不会自作主张变成页签。 */
export function detailSections(path: string, type: string, fields: Record<string, string>, text: string, layout: ObjectLayout) {
  const read = readObjectParts(path)
  const all = sections(read.text)
  const names = Object.fromEntries(rows(text, `叫法：${type}`).map(([k, v]) => [k, v]))
  const out: Record<string, string> = { ...read.parts }
  for (const key of layout.tabs.flatMap((t) => t.sections)) {
    if (key in out) continue
    const actual = names[key] || key.replace(/^字段[:：]/, '')
    if (/^字段[:：]/.test(key)) out[key] = fields[actual] ?? ''
    else out[key] = all.filter((s) => actual.split(/\s+\/\s+/).includes(s.title)).map((s) => s.body.trim()).join('\n')
  }
  // 自定义小卡读字段时也沿叫法表取值。
  for (const card of layout.cards) if (/^字段[:：]/.test(card.value)) out[card.value] = fields[names[card.value] || card.value.replace(/^字段[:：]/, '')] ?? ''
  return out
}
