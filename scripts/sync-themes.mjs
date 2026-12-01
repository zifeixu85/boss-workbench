#!/usr/bin/env node
// 配色预设只有一份：scripts/confirm_ui/themes.json（确认页和工作台模板共用）。改了它以后运行这个脚本，生成：
//   scripts/confirm_ui/page/themes.js      确认页用（直接 <script> 引入，双击打开的演示页也能用）
//   template/shared/theme-presets.ts       工作台的配色清单（设置页、命令行、校验）
//   template/src/styles/themes.css         每套配色的 CSS 变量（<html data-theme="…">）
// node scripts/sync-themes.mjs [--check]   --check 只核对，不写；不一致就报错（测试里用）
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const SOURCE = 'scripts/confirm_ui/themes.json'
const data = JSON.parse(readFileSync(resolve(ROOT, SOURCE), 'utf8'))

/** 深色配色另外带上的一组：状态色、涨跌、图表都换成深底上看得清的（和原来夜墨的一样，已用色盲模拟校验过） */
const DARK_EXTRA = {
  ok: '#5fbf8c', 'ok-soft': '#1f3a2c', warn: '#e2b04f', 'warn-soft': '#3a2f1b', danger: '#e5826e', 'danger-soft': '#3d231e', info: '#8fb0f0', 'info-soft': '#1f2a3d',
  rise: '#ef6b5e', fall: '#4fbf7f',
  'chart-1': '#33a174', 'chart-2': '#c97f30', 'chart-3': '#5b8de6', 'chart-4': '#c06a98', 'chart-5': '#9a8a34',
}

/** 列表里每套配色左边的四个小色点：底色、主色、强调底色、正文 */
export const swatch = (t) => [t.tokens.background, t.tokens.primary, t.tokens.accent, t.tokens.foreground]

function css() {
  const head = `/* 由 scripts/sync-themes.mjs 按 ${SOURCE} 生成，别直接改这里。\n   每套配色一组变量，写在 <html data-theme="…"> 上；松石也有一组，和 index.css 里 :root 的默认值一样。\n   除松石、夜墨外取自 tweakcn 的开源主题预设（Apache-2.0，见 NOTICE.md），个别颜色为对比度调过。 */\n`
  return head + data.themes.map((t) => {
    const vars = { ...t.tokens, 'surface-2': t.tokens.muted, ...(t.dark ? DARK_EXTRA : {}) }
    const lines = Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`)
    if (t.dark) lines.push('  color-scheme: dark;')
    return `\n/* ${t.name}（${t.en}）：${t.fit} */\n:root[data-theme="${t.id}"] {\n${lines.join('\n')}\n}\n`
  }).join('')
}

function ts() {
  const presets = data.themes.map((t) => ({ id: t.id, name: t.name, en: t.en, group: t.group, fit: t.fit, dark: t.dark, swatch: swatch(t) }))
  return `// 由 scripts/sync-themes.mjs 按 Skill 的 ${SOURCE} 生成，别直接改这里。
// 工作台能用的配色：设置页的配色列表、命令行 settings-set --theme、接口校验都用这一份；颜色本身在 src/styles/themes.css。

export const THEME_IDS = ${JSON.stringify(data.themes.map((t) => t.id))} as const
export type ThemeId = (typeof THEME_IDS)[number]
export const DEFAULT_THEME: ThemeId = ${JSON.stringify(data.default)}

export type ThemePreset = { id: ThemeId; name: string; en: string; group: string; fit: string; dark: boolean; swatch: string[] }
export const THEME_PRESETS: ThemePreset[] = ${JSON.stringify(presets, null, 2)}

/** 以前的配色（2026-12-01 前只有五套）换成了哪一套：老工作台存的旧编号照样能用 */
export const LEGACY_THEMES: Record<string, ThemeId> = ${JSON.stringify(data.legacy)}

/** 任何写法 → 一个能用的配色编号：旧编号换成新的，认不出的用默认 */
export function normalizeTheme(id: unknown): ThemeId {
  const s = typeof id === 'string' ? id.trim() : ''
  if ((THEME_IDS as readonly string[]).includes(s)) return s as ThemeId
  return LEGACY_THEMES[s] ?? DEFAULT_THEME
}
/** 认得出（新编号或旧编号）才算；命令行写错了要报出来，不悄悄换成默认 */
export const isThemeId = (id: unknown): boolean => typeof id === 'string' && ((THEME_IDS as readonly string[]).includes(id.trim()) || Object.hasOwn(LEGACY_THEMES, id.trim()))
export const themeName = (id: unknown): string => THEME_PRESETS.find((t) => t.id === normalizeTheme(id))?.name ?? String(id)
`
}

function pageJs() {
  return `/* 由 scripts/sync-themes.mjs 按 ${SOURCE} 生成，别直接改这里。确认页第三步的配色预设。 */\nwindow.BossThemes = ${JSON.stringify({ default: data.default, legacy: data.legacy, themes: data.themes.map((t) => ({ id: t.id, name: t.name, en: t.en, group: t.group, fit: t.fit, dark: t.dark, tokens: t.tokens })) })};\n`
}

export const TARGETS = { 'scripts/confirm_ui/page/themes.js': pageJs, 'template/shared/theme-presets.ts': ts, 'template/src/styles/themes.css': css }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const bad = []
  for (const [rel, make] of Object.entries(TARGETS)) {
    const text = make()
    const path = resolve(ROOT, rel)
    if (check) { let now = ''; try { now = readFileSync(path, 'utf8') } catch { /* 没有 */ } if (now !== text) bad.push(rel) }
    else writeFileSync(path, text)
  }
  if (bad.length) { console.error(`配色生成的文件和 ${SOURCE} 对不上：${bad.join('、')}。运行 node scripts/sync-themes.mjs 重新生成`); process.exit(1) }
  console.log(check ? '配色文件一致' : `已按 ${SOURCE} 生成：${Object.keys(TARGETS).join('、')}`)
}
