// 小红书账号（2026-11-27，约定 11.14）：以知识库为准，一个账号一份文件，工作台只读它（不在数据库里另存一份）。
// 放哪：知识库登记“位置”表里登记的“小红书账号”；没登记就放在“关于我”下的 小红书账号/。
// 每份开头：类型 账号、平台 小红书、名称、小红书号、定位、写给谁看、人设、风格、不碰（列表）、状态、更新；正文随老板写，工作台不动。
// 选题、稿子、图都挂在账号下（xhs_pieces.account 记账号名）；只有一个账号时不用写。归属：小红书内容模块。
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, localDate } from '../../db.ts'
import { now } from '../../clock.ts'
import { BadRequest } from '../../services/common.ts'
import { kbRegistration, backupKbFile, canReadKbPath, readKbTextFile, writeKb } from '../../services/kb.ts'
import { splitFrontmatter } from '../../../shared/frontmatter.ts'
import { readPositions } from '../../../scripts/kb-check.mjs'

export type Account = {
  name: string; handle: string; positioning: string; audience: string; persona: string; style: string; avoid: string[]; status: string; updated: string
  /** 发出去的稿子里不出现的词（开头“内部用词”，如“AI”“知识库”）：发布前检查按账号拦，没配不拦 */
  internal: string[]
  /** 开头“写法技能”：勾给这个账号用的本机写法 Skill 名字；没写这一项是 null（老库默认用自带的 xhs-creator） */
  skills: string[] | null
  /** 知识库里的文件 */
  path: string
}
/** 开头的字段名 ↔ 命令的参数 */
const FIELDS: [keyof Account, string][] = [['handle', '小红书号'], ['positioning', '定位'], ['audience', '写给谁看'], ['persona', '人设'], ['style', '风格']]

const profileText = () => kbRegistration().text
const okFolder = (f: string) => f.split('/').every((s) => s && s !== '..' && !s.startsWith('.'))

/** 账号文件放哪 */
export function accountsFolder(): string {
  const text = profileText()
  const row = text.split(/\r?\n/).find((l) => /^\|\s*小红书账号\s*\|/.test(l))
  const reg = row?.split('|')[2]?.trim().replace(/^\/+|\/+$/g, '')
  if (reg && okFolder(reg)) return reg
  return `${(readPositions(text) as Record<string, string>)['关于我'] ?? '01-关于我'}/小红书账号`
}

const unquote = (v: string) => { const t = v.trim(); if (/^".*"$/.test(t)) { try { return JSON.parse(t) as string } catch { /* 原样 */ } } return t.replace(/^'(.*)'$/, '$1') }

function readAccount(path: string): Account | null {
  const { meta } = splitFrontmatter(readKbTextFile(join(ROOT, path)))
  const get = (k: string) => { const m = meta.find((x) => x.key === k); return m ? unquote(m.value) : '' }
  const list = (k: string) => { const m = meta.find((x) => x.key === k); return m ? (m.list.length ? m.list.map(unquote) : m.value ? unquote(m.value).split(/[、,，]/).map((x) => x.trim()).filter(Boolean) : []) : [] }
  if (get('类型') && get('类型') !== '账号') return null
  const name = get('名称') || path.split('/').pop()!.replace(/\.md$/, '')
  return { name, handle: get('小红书号'), positioning: get('定位'), audience: get('写给谁看'), persona: get('人设'), style: get('风格'), avoid: list('不碰'), internal: list('内部用词'), skills: meta.some((x) => x.key === '写法技能') ? list('写法技能').filter((x) => x !== '[]') : null, status: get('状态') || '在用', updated: get('更新'), path }
}

/** 知识库里登记的账号（停用的不算） */
export function listAccounts(): Account[] {
  const folder = accountsFolder()
  const dir = join(ROOT, folder)
  if (!existsSync(dir) || !canReadKbPath(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('.')).sort((a, b) => a.localeCompare(b, 'zh'))
    .map((f) => readAccount(`${folder}/${f}`)).filter((a): a is Account => !!a && a.status !== '停用')
}

/** 这一篇挂哪个账号：写了就要是登记过的；没写时只有一个账号就用它；一个都没登记就不挂 */
export function resolveAccount(name: string | undefined): string | null {
  const all = listAccounts()
  const n = name?.trim()
  if (n) {
    if (!all.some((a) => a.name === n)) throw new BadRequest(`没有“${n}”这个账号。登记过的：${all.map((a) => a.name).join('、') || '还没有'}（用 xhs-account-save 登记）`)
    return n
  }
  if (all.length > 1) throw new BadRequest(`有 ${all.length} 个账号（${all.map((a) => a.name).join('、')}），要用 --account 写是哪一个`)
  return all[0]?.name ?? null
}

const yq = (s: string) => JSON.stringify(s.replace(/\s+/g, ' ').trim())
const safeName = (s: string) => s.replace(/[\\/:*?"<>|#^[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)

/** 登记或改一个账号：只改给了的几项，正文和别的项不动；改之前备份。写知识库前要老板点头（命令说明里写明） */
export function saveAccount(input: Partial<Record<'name' | 'handle' | 'positioning' | 'audience' | 'persona' | 'style' | 'avoid' | 'internal', string>>, by: string) {
  const name = (input.name ?? '').trim().slice(0, 40)
  if (!name) throw new BadRequest('要用 --name 写账号名')
  const old = listAccounts().find((a) => a.name === name)
  const path = old?.path ?? `${accountsFolder()}/${safeName(name)}.md`
  const prev = old ? readKbTextFile(join(ROOT, path)) : ''
  const { meta, body } = splitFrontmatter(prev)
  const keep = meta.filter((m) => !['类型', '平台', '名称', '更新', ...FIELDS.map(([, k]) => k), '不碰', '内部用词'].includes(m.key))
  const val = (key: keyof Account, _label: string) => (input[key as keyof typeof input] ?? (old ? String(old[key] ?? '') : '')).trim()
  const splitList = (v: string) => v.split(/[、,，]/).map((x) => x.trim()).filter(Boolean)
  const avoid = input.avoid !== undefined ? splitList(input.avoid) : old?.avoid ?? []
  const internal = input.internal !== undefined ? splitList(input.internal) : old?.internal ?? []
  const lines = ['---', '类型: 账号', '平台: 小红书', `名称: ${yq(name)}`,
    ...FIELDS.map(([k, label]) => { const v = val(k, label); return v ? `${label}: ${yq(v)}` : '' }).filter(Boolean),
    ...(avoid.length ? ['不碰:', ...avoid.map((x) => `  - ${yq(x)}`)] : []),
    ...(internal.length ? ['内部用词:', ...internal.map((x) => `  - ${yq(x)}`)] : []),
    ...(old ? keep.map((m) => (m.list.length ? [`${m.key}:`, ...m.list.map((x) => `  - ${x}`)].join('\n') : `${m.key}: ${m.value}`)) : ['状态: 在用', '确认: 待确认', '隐私: 内部']),
    `更新: ${localDate(now())}`, '---', '']
  const text = `${lines.join('\n')}${old ? body.replace(/^\n+/, '\n') : `\n# ${name}\n\n账号的定位、写给谁看、人设、风格和不碰的东西写在开头；想多写的（怎么拍、常用的开头）写在下面。小红书助理写稿前先读这一份。（${by} 登记）\n`}`
  if (old) backupKbFile(path, `${localDate(now())}T${String(Date.now()).slice(-6)}`)
  writeKb(path, text)
  return { ...readAccount(path)!, created: !old }
}

/** 只改账号开头的“写法技能”一项（老板在创作页勾的），别的项和正文不动；改之前备份 */
export function setAccountSkills(name: string, skills: string[]) {
  const acc = listAccounts().find((a) => a.name === name)
  if (!acc) throw new BadRequest(`没有“${name}”这个账号`)
  const names = [...new Set(skills.map((x) => String(x).trim()).filter(Boolean))].slice(0, 5)
  if (names.some((n) => n.length > 80 || /[\r\n]/.test(n))) throw new BadRequest('Skill 名字不对')
  const prev = readKbTextFile(join(ROOT, acc.path))
  const m = prev.match(/^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/)
  if (!m) throw new BadRequest('这个账号文件开头没有 --- 字段，先用 xhs-account-save 登记一下')
  const lines = m[2].split(/\r?\n/)
  const kept: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (/^写法技能\s*[:：]/.test(lines[i])) { while (i + 1 < lines.length && /^\s+-/.test(lines[i + 1])) i++; continue }
    kept.push(lines[i])
  }
  const block = names.length ? ['写法技能:', ...names.map((n) => `  - ${yq(n)}`)] : ['写法技能: []']
  const text = `${m[1]}${[...kept, ...block].join('\n')}${m[3]}${prev.slice(m[0].length)}`
  backupKbFile(acc.path, `${localDate(now())}T${String(Date.now()).slice(-6)}`)
  writeKb(acc.path, text)
  return readAccount(acc.path)!
}
