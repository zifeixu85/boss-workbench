#!/usr/bin/env node
// 知识库检测（约定第 9.6 节“检测怎么说”）：按档案看这个知识库现在能撑起工作台的哪些页面。
// 对得上的照常用；对不上的一屏说清：现在就能用的页面；缺的是知识库这一半（客户、项目、报告放在哪）的，下一步说“检查一下我的知识库”
// （知识库工具的升级检查）；缺的是助理的，下一步说“认识一下我的总助”（建助理的引导工具）。两种都缺就两句都给，先知识库后助理。
// 知识库和助理是分开的（2026-11-26 A梦 定）：没有助理不算知识库有问题。
// 工作台不替用户改知识库的结构：这里只看、只说，不写任何文件。
//
// 用法（搭工作台之前，对老板说的那个知识库文件夹跑；不在电脑上到处找）：
//   node scripts/kb-check.mjs "<知识库文件夹>" [--json]
// 搭好以后个人助理模块的页面、命令 pa-check 用的也是这一份（checkKb）；认对象文件（objectFiles）也共用。故意写成普通 JS，零依赖。
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handbookFormat, sectionTable } from './kb-mapping.mjs'
// 对象小节的登记和追加顺序也从这里接入；副本原样来自 boss-kb，见 scripts/sync-kb-rules.mjs。
export { readMapping, sections as objectSections, SECTION_KEYS, DATED_HEADINGS, writable, safeRel, isNewSkeleton } from './kb-mapping.mjs'
export { appendLogText, logOrder } from './object-log.mjs'

export const NEXT_SAY = '检查一下我的知识库'
export const ASSISTANT_SAY = '认识一下我的总助'
/** 已经登记好的库只差放报告、收件箱的文件夹时，不用再做一遍升级检查：点名建这一处就行（boss-kb 3.1.2 升级检查里的“建报告”“建收件箱”，只建一个空文件夹并登记） */
export const FOLDER_SAY = { reports: '建报告', confirm: '建收件箱' }

import { resolveRegistration } from './registration.mjs'
/** 建库还没做完：知识库档案开头“建库方式”的这几个值（知识库工具 b577aec） */
export const BUILDING = /^(梳理进行中|快速版进行中|完整版进行中)$/
export const CONTINUE_SAY = '继续建库'
const LOG_KEY = '往来记录（写不进原文件时放这）'
/** “位置”小节的七个名字和没填时的默认位置（约定 9.2） */
export const DEFAULT_POSITIONS = { 关于我: '01-关于我', 你是谁这一页: '01-关于我/USER.md', 助理: '01-关于我/助理', 报告: '90-日志与报告', 原件: '99-原始材料', 收件箱: '00-收件箱', [LOG_KEY]: '90-日志与报告/往来记录' }
/** 类型库里出页面的几类（和个人助理模块的 type-library.ts、知识库工具的 mapping.mjs 一致；那边改了这里跟着改） */
const PAGE_TYPES = ['项目', '客户', '产品', '案例', '作品', '渠道', '门店', '伙伴', '主题']
const ALL_TYPES = [...PAGE_TYPES, '渠道', '门店', '伙伴', '主题']
/** 用户自己的“类型”值（英文的）当成哪一类 */
const TYPE_ALIAS = { project: '项目', client: '客户', customer: '客户', product: '产品', case: '案例' }
/** 没写“文件怎么认”时的默认（约定 9.3）：<名称>.md 或 <名称>/README.md */
export const DEFAULT_PATTERNS = ['*.md', '*/README.md']
// 用 * 认到的这些不算对象；最后一段写明了文件名（比如 README.md）才算
const NOT_OBJECT = /^(readme|readme-知识库|index|索引|agents|claude)\.md$/i
const SKIP_DIRS = new Set(['工作台', 'node_modules'])
/**
 * 一份写着很多个对象的汇总（客户原话集、成交反馈、价格表、商机总表……）不算一个对象（约定 9.7）。
 * 只看文件名的结尾；“文件怎么认”里写明了文件名的照认。和知识库工具 scripts/mapping.mjs 的 SUMMARY_NAME 是同一份词表，改要两边一起改。
 */
export const SUMMARY_NAME = /(总表|汇总|清单|列表|价格表|价目表|报价单|原话集|合集|集锦|反馈|模板|索引|目录)\.md$/i
export const isSummaryName = (name) => SUMMARY_NAME.test(name)

const isDir = (p) => { try { return statSync(p).isDirectory() } catch { return false } }
const isFile = (p) => { try { return statSync(p).isFile() } catch { return false } }
const clean = (s) => String(s ?? '').trim().replace(/^\/+|\/+$/g, '')

/** “## 标题”下的那张表：返回表头和每一行（单元格去掉空格） */
function table(text, heading) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const at = lines.findIndex((l) => new RegExp(`^##\\s*${heading}\\s*$`).test(l.trim()))
  if (at < 0) return null
  const rows = []
  for (let i = at + 1; i < lines.length && !/^##\s/.test(lines[i]); i++) {
    const l = lines[i].trim()
    if (!l.startsWith('|') || /^\|[\s:|-]+\|$/.test(l)) continue
    rows.push(l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
  }
  return rows.length ? { head: rows[0], rows: rows.slice(1) } : { head: [], rows: [] }
}

/** “文件怎么认”一格：几种放法用分号隔开（中文、英文分号都认） */
export const splitPatterns = (cell) => String(cell ?? '').split(/[;；]/).map((s) => s.trim().replace(/^\/+/, '')).filter(Boolean)

/** 文件开头属性里的“类型”（只读开头一小段） */
function typeOf(abs) {
  let head = ''
  try { const fd = openSync(abs, 'r'); try { const buf = Buffer.alloc(4096); head = buf.subarray(0, readSync(fd, buf, 0, 4096, 0)).toString('utf8') } finally { closeSync(fd) } } catch { return '' }
  const m = head.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/)
  return (m?.[1].match(/^类型\s*:\s*["']?([^"'\r\n]+?)["']?\s*$/m)?.[1] ?? '').trim()
}

/**
 * 一类对象的文件（约定 9.3）：按“文件怎么认”找，* 代表任意一段名字、一段一层；没写就是 <名称>.md 或 <名称>/README.md。
 * 用 * 认到的 README、索引、汇总（原话集、价格表……）这类不算，写明了文件名的才算；开头写了“类型”、又不是这一类的不算（项目层里“类型: 待办”的近期要事）。
 * 返回从知识库根目录起的路径，排好序。
 */
export function objectFiles(root, folder, patterns, type, { skip = () => false } = {}) {
  const pats = patterns && patterns.length ? patterns : DEFAULT_PATTERNS
  const found = new Set()
  const toRe = (seg) => new RegExp(`^${seg.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i')
  for (const pat of pats) {
    const segs = pat.split('/').filter(Boolean)
    const literal = !segs.at(-1)?.includes('*')
    const walk = (dirRel, rest) => {
      let entries = []
      try { entries = readdirSync(join(root, dirRel), { withFileTypes: true }) } catch { return }
      const re = toRe(rest[0])
      for (const e of entries) {
        if (e.name.startsWith('.') || SKIP_DIRS.has(e.name) || !re.test(e.name)) continue
        const rel = `${dirRel}/${e.name}`.replace(/^\.\//, '')
        if (skip(rel)) continue
        if (rest.length > 1) { if (e.isDirectory()) walk(rel, rest.slice(1)); continue }
        if (!e.isFile() || !/\.md$/i.test(e.name) || (!literal && (NOT_OBJECT.test(e.name) || isSummaryName(e.name)))) continue
        const t = type ? typeOf(join(root, rel)) : ''
        if (t && t !== type && TYPE_ALIAS[t.toLowerCase()] !== type) continue
        found.add(rel)
      }
    }
    if (segs.length && !skip(clean(folder))) walk(clean(folder), segs)
  }
  return [...found].sort((a, b) => a.localeCompare(b, 'zh'))
}

/** 旧结构（老板知识库工具建的）里客户、项目在哪一层，和各自的放法（客户有的在分组文件夹里）；和知识库工具 mapping.mjs 的 OLD_CLASS 一致 */
const LAYERS = [{ name: '客户', layer: '04-客户', patterns: ['*.md', '*/*.md'] }, { name: '项目', layer: '06-项目', patterns: ['*.md', '*/README.md'] }]

/**
 * 知识库登记中没有“我关注的”表时，按“目录对应”推出客户、项目在哪（约定 9.1，2026-11-25 A梦 定）。probe(folder, patterns, type) 看那个文件夹：
 * true / 'ok' 有对象文件；'empty' 文件夹在但认不出对象文件；false / 'missing' 没有这个文件夹。推出来的都要用户确认（待确认）。
 */
export function deriveClasses(text, probe) {
  const map = {}
  const t = table(text, '目录对应')
  if (t) {
    const iLayer = Math.max(0, t.head.indexOf('层'))
    const iPlace = (() => { const i = t.head.findIndex((h) => ['实际位置', '位置', '文件夹'].includes(h)); return i < 0 ? 1 : i })()
    for (const row of t.rows) { const layer = clean(row[iLayer]); const place = clean(row[iPlace]); if (layer && place && !place.includes('..')) map[layer] = place }
  }
  return LAYERS.map(({ name, layer, patterns }) => {
    const folder = map[layer] ?? layer
    const p = probe(folder, patterns, name)
    return { name, layer, folder, patterns, state: p === true ? 'ok' : p === false ? 'missing' : p }
  })
}

/** “位置”小节：登记的优先，没登记的用默认（“往来记录”一行左边带不带括号里的说明都认） */
export function readPositions(text, root) {
  const out = { ...DEFAULT_POSITIONS }
  if (handbookFormat(text)) Object.assign(out, { 助理: "全局/助理", 你是谁这一页: "全局/USER.md" })
  // 先建总助、后建知识库时，沿用总助已经在当前项目留下的位置。
  if (!text && root && isFile(join(root, '助理', '花名册.md'))) {
    out['助理'] = '助理'
    out['报告'] = '报告'
  }
  for (const [what, where] of table(text, '位置')?.rows ?? []) {
    const key = what === '往来记录' ? LOG_KEY : what
    if (key in out && clean(where) && !clean(where).includes('..')) out[key] = clean(where)
  }
  return out
}

/** “位置”小节里真登记了的几样（没登记的用的是默认位置，说给老板听时不写那个默认路径：实际建在哪由升级检查按库的习惯定，2026-12-01） */
export function registeredPositions(text, root) {
  const out = new Set()
  if (!text && root && isFile(join(root, '助理', '花名册.md'))) { out.add('助理'); out.add('报告') }
  for (const [what, where] of table(text, '位置')?.rows ?? []) { const key = what === '往来记录' ? LOG_KEY : what; if (clean(where)) out.add(key) }
  return out
}

/** 档案：按顺序找到的第一份（根目录的优先）和它的全文 */
export function readProfile(root) {
  const source = resolveRegistration(root)
  return source.path ? { ...source, kind: source.old ? '旧结构的建库档案' : '知识库登记' } : null
}

/** 扫描和页面检查共用的身份判断；认出知识库不代表每一页资料都齐。 */
export function knowledgeBaseIdentity(root) {
  const profile = readProfile(root)
  const registered = profile && !profile.old
    && ['位置', '我关注的'].some((name) => sectionTable(profile.text, name)?.head.length > 0)
  const oldProfile = profile?.old
  const legacy = isFile(join(root, '知识库说明.md'))
  let marked = false
  try { marked = /<!--\s*老板知识库 v\d+/.test(readFileSync(join(root, 'AGENTS.md'), 'utf8')) } catch { /* 没有入口 */ }
  return { kb: Boolean(registered || oldProfile || legacy || marked), registered: Boolean(registered), profile }
}

/**
 * 看一个知识库。返回：exists、profile（找到的档案和是哪种）、positions（七个位置，登记的优先）、
 * pages（每页：能用 / 要升级检查 / 还没建助理，缺什么、在哪）、ready（全都对得上）、kbReady（知识库这一半对得上）、
 * says（下一步说的话：先知识库后助理）、next（第一句，旧的调用方用）。
 */
export function checkKb(rootIn) {
  const root = resolve(String(rootIn ?? ''))
  if (!isDir(root)) return { root, kb: false, exists: false, profile: { path: null, kind: null }, positions: { ...DEFAULT_POSITIONS }, pages: [], ready: false, kbReady: false, says: [{ say: NEXT_SAY, for: '知识库' }], next: NEXT_SAY }
  const found = readProfile(root)
  const text = found?.text ?? ''
  const positions = readPositions(text, root)
  const registered = registeredPositions(text, root)
  const at = (rel) => join(root, rel)

  // 我关注的：档案里的表（文件怎么认那一列按表头找），每一类的文件夹在不在、认得出几份、是不是类型库里有页面的类
  const focusTable = table(text, '我关注的')
  const iPat = focusTable?.head.indexOf('文件怎么认') ?? -1
  const classes = (focusTable?.rows ?? []).filter((r) => r[0]).map((row) => {
    const [name, folder] = row
    const f = clean(folder)
    // 类型库里没有的是老板自己登记的一类（约定 11.8，比如“学员”）：用通用的列表和详情，照样算对得上
    const custom = !ALL_TYPES.includes(name)
    const why = !custom && !PAGE_TYPES.includes(name) ? `“${name}”这一类还没做页面` : !f || f.includes('..') ? '没写文件夹' : !isDir(at(f)) ? `登记的文件夹 ${f} 没有` : ''
    return { name, folder: f, ok: !why, ...(custom ? { custom: true } : {}), ...(why ? { why } : { count: objectFiles(root, f, iPat >= 0 ? splitPatterns(row[iPat]) : [], name).length }) }
  })
  // 老结构没有“我关注的”表：按目录对应推出客户、项目（推出来的标待确认）；推不出来的说清是没有还是认不出文件
  const derived = found?.kind === '旧结构的建库档案' && !focusTable
    ? deriveClasses(text, (f, pats, type) => (!isDir(at(f)) ? 'missing' : objectFiles(root, f, pats, type).length ? 'ok' : 'empty')) : []
  for (const d of derived.filter((x) => x.state === 'ok')) classes.push({ name: d.name, folder: d.folder, ok: true, derived: true, count: objectFiles(root, d.folder, d.patterns, d.name).length })
  const okClasses = classes.filter((c) => c.ok)
  const lost = (d) => (d.state === 'missing' ? `${d.folder} 没有` : `${d.folder} 里没有文件`)
  const focusNeed = !found ? '还没有 AGENTS.md 里的登记，不知道项目、客户这些放在哪'
    : derived.length && !okClasses.length ? `知识库登记中没有“我关注的”表，按目录对应也推不出来：${derived.map(lost).join('；')}。客户、项目要是放在别处或散在几个地方，先做一次升级检查`
    : !focusTable && !derived.length ? '知识库登记中没有“我关注的”表，不知道项目、客户这些放在哪'
    : !okClasses.length ? `“我关注的”表里登记的类都对不上：${classes.map((c) => c.why).join('；') || '表是空的'}`
    : ''

  // 档案在、“我关注的”也对得上，只差放报告、收件箱的文件夹：下一步是点名建这一处（fix），不是再做一遍升级检查
  const registeredOk = !!found && !focusNeed
  const folderPage = (id, label, what, does, missing) => {
    const where = positions[what]
    const ok = isDir(at(where)) && (id !== "roles" || !handbookFormat(text) || readdirSync(at(where), {withFileTypes:true}).some(e => e.isDirectory() && !e.name.startsWith(".")))
    // 没登记的位置是默认值，不一定就建在那：不把它说出来
    const shown = registered.has(what) || ok ? where : null
    return { id, label, status: ok ? '能用' : missing.status, ...(shown ? { where } : {}), does, ...(ok ? {} : { need: missing.need(shown), ...(registeredOk && FOLDER_SAY[id] ? { fix: FOLDER_SAY[id] } : {}) }) }
  }
  const pages = [
    { id: 'progress', label: '进展', status: '能用', does: '所有 AI 对话做到哪了', kb: false },
    { id: 'outputs', label: '产出', status: '能用', does: 'AI 生成的图和写出来的文件', kb: false },
    { id: 'focus', label: '我关注的', status: focusNeed ? '要升级检查' : '能用', does: '项目、客户这些对象的列表和详情', classes, ...(focusNeed ? { need: focusNeed } : {}),
      ...(!focusNeed && derived.length ? { note: `按建库档案的“目录对应”推出来的（${okClasses.map((c) => `${c.name}：${c.folder}`).join('，')}），待确认${derived.filter((d) => d.state !== 'ok').map((d) => `；${d.name}没推出来（${lost(d)}）`).join('')}` } : {}) },
    // 助理和知识库分开：还没建助理不是知识库的问题，下一步是建总助，不是升级检查
    folderPage('roles', '助理', '助理', '总助、内容助理、分身的文件齐不齐', { status: '还没建助理', need: (w) => `还没有助理${w ? `（助理放在 ${w}）` : ''}。建第一个总助时会自动建好` }),
    folderPage('reports', '报告', '报告', '日报、周报', { status: '要升级检查', need: (w) => (w ? `还没有放报告的文件夹（${w}）` : '还没有放报告的文件夹（建的时候按你的库来定位置）') }),
    folderPage('confirm', '驾驶舱里“要你确认的资料”', '收件箱', '收件箱里等你看的材料', { status: '要升级检查', need: (w) => (w ? `还没有收件箱文件夹（${w}）` : '还没有收件箱文件夹（建的时候按你的库来定位置）') }),
  ]
  const kbReady = pages.every((p) => p.status !== '要升级检查') && classes.every((c) => c.ok && !c.derived)
  const assistantMissing = pages.some((p) => p.status === '还没建助理')
  // 建库还没做完（梳理、采访做到一半）：先说“继续建库”做完，再谈升级检查和助理
  const way = sectionTable(text, '建库信息')?.rows.find(([key]) => key === '建库方式')?.[1] ?? (text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1].match(/^建库方式\s*[:：]\s*(.+?)\s*$/m)?.[1] ?? '').trim()
  const building = BUILDING.test(way) ? way : null
  // 只差文件夹（每一页缺的都有 fix，各类也都登记好了）：说“建报告”“建收件箱”；别的对不上才说“检查一下我的知识库”
  const folderOnly = !kbReady && pages.every((p) => p.status !== '要升级检查' || p.fix) && classes.every((c) => c.ok && !c.derived)
  const kbSays = kbReady || building ? [] : folderOnly ? pages.filter((p) => p.fix).map((p) => ({ say: p.fix, for: '知识库', page: p.id })) : [{ say: NEXT_SAY, for: '知识库' }]
  const says = [...(building ? [{ say: CONTINUE_SAY, for: '知识库' }] : []), ...kbSays, ...(assistantMissing ? [{ say: ASSISTANT_SAY, for: '助理' }] : [])]
  const unclaimed = unclaimedFolders(root, [...Object.values(positions), ...classes.filter((c) => c.ok && c.folder && c.folder !== '.').map((c) => c.folder)])
  return { root, kb: knowledgeBaseIdentity(root).kb, exists: true, profile: { path: found?.path ?? null, kind: found?.kind ?? null }, warnings: found?.warnings ?? resolveRegistration(root).warnings, positions, pages, unclaimed, building, ready: kbReady && !assistantMissing && !building, kbReady, says, next: says[0]?.say ?? NEXT_SAY }
}

/**
 * 没认进任何一类、也不是哪个位置的最外层文件夹（0.11.1）：各说一句为什么、想放上工作台怎么办。
 * 这些在“我关注的”里看不到，在“资料”里照样能翻。口径和老板知识库升级检查清单里的那一段一样（boss-kb 3.5.1）。
 */
function unclaimedFolders(root, used) {
  const taken = used.map((u) => String(u || '').replace(/^\.\//, '').replace(/\/+$/, '')).filter(Boolean)
  const notesIn = (rel, depth) => {
    let n = 0
    let names = []
    try { names = readdirSync(join(root, rel), { withFileTypes: true }) } catch { return 0 }
    for (const e of names) {
      if (e.name.startsWith('.')) continue
      if (e.isDirectory()) { if (depth > 1) n += notesIn(`${rel}/${e.name}`, depth - 1) }
      else if (/\.md$/i.test(e.name) && !/^(readme|index|索引|agents|claude)\.md$/i.test(e.name)) n += 1
    }
    return n
  }
  let tops = []
  try { tops = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort((a, b) => a.localeCompare(b, 'zh')) } catch { return [] }
  const out = []
  for (const name of tops) {
    if (/^(工作台|助理|node_modules)$/.test(name)) continue
    if (taken.some((u) => u === name || u.startsWith(`${name}/`))) continue
    const notes = notesIn(name, 4)
    let entries = []
    try { entries = readdirSync(join(root, name)).filter((n) => !n.startsWith('.')) } catch { /* 读不了当空的 */ }
    const why = /^(?:\d+[-_、 ]*)?(规范|规则)$/.test(name) ? '是给 AI 看的规矩，AI 照样会读，不当成一类放上工作台'
      : /^(?:\d+[-_、 ]*)?(收件箱|inbox)$/i.test(name) ? '是收件箱，放还没整理的东西，不当成一类'
      : /^(?:\d+[-_、 ]*)?AI协作$/i.test(name) ? '是知识库工具自己用的（登记、原件清单），不当成一类'
      : /^(?:\d+[-_、 ]*)?(关于我|生意|方法与判断|方法论)$/.test(name) ? '是给 AI 看的背景（你是谁、生意怎么做、怎么判断），AI 照样会读，不当成一类；“资料”里能翻到'
      : /归档|存档|备份|旧版|archive/i.test(name) ? '像归档、旧版或备份，里面的不算在办的事；还在办的挪回原来的文件夹就认得到'
      : /^(?:\d+[-_、 ]*)?(data|模板|附件|assets?|templates?)$/i.test(name) ? '是原件、模板或附件，不当成一类；“资料”里照样能翻到'
      : !entries.length ? '是空的'
      : !notes ? '里面没有 .md 笔记，没法当成一类；“资料”里能看到这些文件'
      : `里面有 ${notes} 份笔记，没认出是哪一类。想放上工作台，对 AI 说“把 ${name} 登记成一类”；只是记下来看看的，再加一句“不用状态”`
    out.push({ folder: name, notes, why })
  }
  return out
}

/** 只差文件夹时的那句话（boss-kb 3.1.3 起：说“建报告”“建收件箱”，或再说一次“检查一下我的知识库”，都会建好并登记） */
export function folderLine(says) {
  if (!says.length) return ''
  return `跟我说${says.map((x) => `“${x.say}”`).join('')}，或者再说一次“${NEXT_SAY}”，它会帮你建好。`
}

/** 一屏说清：现在就能用的、要先做升级检查才能用的（各缺什么）、还没建的助理、下一步说哪一句 */
export function checkText(r) {
  if (!r.exists) return `找不到这个文件夹：${r.root}\n请老板确认知识库放在哪个文件夹，再检测一次。`
  const notes = (r.warnings ?? []).join("\n")
  const loose = r.unclaimed?.length ? ['', '没认进任何一类的最外层文件夹：', ...r.unclaimed.map((u) => `- ${u.folder}：${u.why}`), '这些在“我关注的”里看不到，在“资料”里照样能翻。'] : []
  if (r.ready) return `知识库：${r.root}\n档案：${r.profile.path}\n结构对得上，个人助理的页面都能用。${notes ? "\n" + notes : ""}${loose.length ? "\n" + loose.join("\n") : ""}`
  const ok = r.pages.filter((p) => p.status === '能用')
  const need = r.pages.filter((p) => p.status === '要升级检查')
  const helper = r.pages.filter((p) => p.status === '还没建助理')
  const focus = r.pages.find((p) => p.id === 'focus')
  const bad = (focus?.classes ?? []).filter((c) => !c.ok)
  const sayLine = (s) => (s.say === CONTINUE_SAY ? `先对 AI 说“${s.say}”，把建库做完。`
    : s.for === '知识库'
    ? `想把知识库这一半也用起来，对 AI 说“${s.say}”（知识库工具会读你的结构、列出差异，你确认了才改）。`
    : `想用助理，对 AI 说“${s.say}”（会问你几件事，建好第一个总助）。`)
  return [
    `知识库：${r.root}`,
    ...(notes ? [notes] : []),
    `档案：${r.profile.path ? `${r.profile.path}${r.profile.kind && r.profile.kind !== '知识库登记' ? `（${r.profile.kind}）` : ''}` : '还没有'}${r.kbReady ? '；知识库对得上' : ''}`,
    '',
    ...(r.building ? [`建库还没做完（${r.building}）：资料还在整理，整理完客户、项目这些才齐。`, ''] : []),
    `现在就能用：${ok.map((p) => p.label).join('、') || '（没有）'}；待办、日程、收件箱这些不靠知识库，也都能用。`,
    ...(need.some((p) => !p.fix) ? ['', '要先做升级检查才能用：', ...need.filter((p) => !p.fix).map((p) => `- ${p.label}：${p.need}`)] : []),
    ...(need.some((p) => p.fix) ? ['', '知识库已经登记好了，只差文件夹：', ...need.filter((p) => p.fix).map((p) => `- ${p.label}：${p.need}`)] : []),
    ...(bad.length && !need.some((p) => p.id === 'focus') ? ['', '我关注的里有几类对不上：', ...bad.map((c) => `- ${c.name}：${c.why}`)] : []),
    ...(focus?.note ? ['', `我关注的：${focus.note}；做一次升级检查就能登记下来`] : []),
    ...(helper.length ? ['', ...helper.map((p) => `${p.label}：${p.need}`)] : []),
    '',
    `下一步：可以先搭能用的部分。${folderLine(r.says.filter((x) => x.page))}${r.says.filter((x) => !x.page).map(sayLine).join('')}`,
    ...loose,
  ].join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const dir = args.find((a) => !a.startsWith('--'))
  if (!dir) { console.error('用法：node scripts/kb-check.mjs "<知识库文件夹>" [--json]'); process.exit(2) }
  const r = checkKb(dir)
  console.log(args.includes('--json') ? JSON.stringify(r, null, 2) : checkText(r))
}
