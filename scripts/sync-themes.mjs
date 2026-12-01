#!/usr/bin/env node
// 配色预设只有一份：scripts/confirm_ui/themes.json（确认页和工作台模板共用）。改了它以后运行这个脚本，生成：
//   scripts/confirm_ui/page/themes.js      确认页用（直接 <script> 引入，双击打开的演示页也能用）
//   template/shared/theme-presets.ts       工作台的配色清单（设置页、命令行、校验、旧编号换算）
//   template/src/styles/themes.css         每套配色浅色、深色两组 CSS 变量（<html data-theme="…">，深色另加 .dark）
// 每套不只是颜色：圆角（--radius）、阴影（--theme-shadow-*）、间距（--spacing）、字距（--tracking-normal）、字体倾向都跟着变。
// node scripts/sync-themes.mjs [--check]   --check 只核对，不写；不一致就报错（测试里用）
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const SOURCE = 'scripts/confirm_ui/themes.json'
const data = JSON.parse(readFileSync(resolve(ROOT, SOURCE), 'utf8'))

/** 深色时另外换的一组：状态色、涨跌、图表都换成深底上看得清的（原来夜墨那组，已用色盲模拟校验过）。任何一套切到深色都用它 */
const DARK_EXTRA = {
  ok: '#5fbf8c', 'ok-soft': '#1f3a2c', warn: '#e2b04f', 'warn-soft': '#3a2f1b', danger: '#e5826e', 'danger-soft': '#3d231e', info: '#8fb0f0', 'info-soft': '#1f2a3d',
  rise: '#ef6b5e', fall: '#4fbf7f', destructive: '#e5826e',
  'chart-1': '#33a174', 'chart-2': '#c97f30', 'chart-3': '#5b8de6', 'chart-4': '#c06a98', 'chart-5': '#9a8a34',
}
/** Tailwind 自带的阴影（原有两套用它，样子和以前一样）；深色底上同样的阴影几乎看不见，原样留着 */
const TW_SHADOWS = {
  '2xs': '0 1px rgb(0 0 0 / 0.05)', xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)', sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)', lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)', '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
}
/** 字体倾向：不联网拉字体。等宽那几套换成系统自带的等宽字体（中文回退到黑体）；衬线那几套中文照旧用黑体（10/10 定：网页里不用宋体），不换 */
const FONTS = {
  sans: '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", system-ui, sans-serif',
  mono: '"SF Mono", ui-monospace, Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace',
}

/** 一套配色在某个明暗下的阴影：原有的两套照旧（纸面、浮起两级是它们自己的），tweakcn 的按它的公式算出来的几级 */
export function shadowsOf(t, mode) {
  const own = t.style.shadow.paper
  const sizes = own ? TW_SHADOWS : t.style.shadow[mode]
  return { ...sizes, paper: own ? t.style.shadow.paper : sizes.sm, float: own ? t.style.shadow.float : sizes.xl }
}
/** 列表里每套配色左边的四个小色点：底色、主色、强调底色、正文 */
export const swatch = (k) => [k.background, k.primary, k.accent, k.foreground]

function vars(t, mode) {
  const k = t[mode]
  const sh = shadowsOf(t, mode)
  return {
    ...Object.fromEntries(Object.entries(k).filter(([n]) => n !== 'surface-2')), 'surface-2': k['surface-2'] ?? k.muted,
    ...(mode === 'dark' ? DARK_EXTRA : {}),
    radius: t.style.radius, spacing: t.style.spacing, 'tracking-normal': t.style.tracking, 'app-font-sans': FONTS[t.style.font] ?? FONTS.sans,
    ...Object.fromEntries(Object.entries(sh).map(([n, v]) => [`theme-shadow-${n}`, v])),
  }
}

function css() {
  const head = `/* 由 scripts/sync-themes.mjs 按 ${SOURCE} 生成，别直接改这里。\n   每套配色浅色一组（<html data-theme="…">）、深色一组（再加 .dark）：颜色、圆角、阴影、间距、字距、字体倾向都在里面。\n   除 Jade、Wood 外取自 tweakcn 的开源主题预设（Apache-2.0，见 NOTICE.md），个别颜色为对比度调过。 */\n`
  return head + data.themes.map((t) => ['light', 'dark'].map((mode) => {
    const lines = Object.entries(vars(t, mode)).map(([k, v]) => `  --${k}: ${v};`)
    lines.push(`  color-scheme: ${mode};`)
    const sel = mode === 'light' ? `:root[data-theme="${t.id}"]` : `:root[data-theme="${t.id}"].dark`
    return `\n/* ${t.name} · ${mode === 'light' ? '浅色' : '深色'} */\n${sel} {\n${lines.join('\n')}\n}\n`
  }).join('')).join('')
}

function ts() {
  const presets = data.themes.map((t) => ({ id: t.id, name: t.name, source: t.source.from, swatch: swatch(t.light), swatchDark: swatch(t.dark) }))
  return `// 由 scripts/sync-themes.mjs 按 Skill 的 ${SOURCE} 生成，别直接改这里。
// 工作台能用的配色：设置页的配色列表、命令行 settings-set --theme、接口校验都用这一份；颜色和样子在 src/styles/themes.css。
// 选哪一套（theme）和浅色还是深色（appearance）是两个独立的设置：任何一套都能切到深色。

export const THEME_IDS = ${JSON.stringify(data.themes.map((t) => t.id))} as const
export type ThemeId = (typeof THEME_IDS)[number]
export const DEFAULT_THEME: ThemeId = ${JSON.stringify(data.default)}
export const APPEARANCES = ['light', 'dark', 'system'] as const
export type Appearance = (typeof APPEARANCES)[number]
export const DEFAULT_APPEARANCE: Appearance = ${JSON.stringify(data.appearanceDefault)}
export const APPEARANCE_NAMES: Record<Appearance, string> = { light: '浅色', dark: '深色', system: '跟随系统' }

export type ThemePreset = { id: ThemeId; name: string; source: string; swatch: string[]; swatchDark: string[] }
export const THEME_PRESETS: ThemePreset[] = ${JSON.stringify(presets, null, 2)}

/** 以前的配色编号换成了哪一套（2026-12-01 前的五套、0.5.14 的十六套）；以前单独一项的深色（夜墨、星空）换成“某一套 + 深色” */
export const LEGACY_THEMES: Record<string, { theme: ThemeId; appearance?: Appearance }> = ${JSON.stringify(data.legacy)}

/** 任何写法 → 一个能用的配色编号：旧编号换成新的，认不出的用默认 */
export function normalizeTheme(id: unknown): ThemeId {
  const s = typeof id === 'string' ? id.trim() : ''
  if ((THEME_IDS as readonly string[]).includes(s)) return s as ThemeId
  return LEGACY_THEMES[s]?.theme ?? DEFAULT_THEME
}
/** 旧编号本身带着深色（夜墨这类）：换算时一起换成深色 */
export const legacyAppearance = (id: unknown): Appearance | undefined => (typeof id === 'string' ? LEGACY_THEMES[id.trim()]?.appearance : undefined)
/** 浅色、深色、跟随系统；认不出的用默认（浅色） */
export const normalizeAppearance = (v: unknown): Appearance => ((APPEARANCES as readonly string[]).includes(String(v)) ? (v as Appearance) : DEFAULT_APPEARANCE)
/** 认得出（新编号或旧编号）才算；命令行写错了要报出来，不悄悄换成默认 */
export const isThemeId = (id: unknown): boolean => typeof id === 'string' && ((THEME_IDS as readonly string[]).includes(id.trim()) || Object.hasOwn(LEGACY_THEMES, id.trim()))
export const themeName = (id: unknown): string => THEME_PRESETS.find((t) => t.id === normalizeTheme(id))?.name ?? String(id)
`
}

function pageJs() {
  const themes = data.themes.map((t) => ({ id: t.id, name: t.name, style: { radius: t.style.radius, font: t.style.font, tracking: t.style.tracking }, light: { ...t.light, shadow: shadowsOf(t, 'light') }, dark: { ...t.dark, shadow: shadowsOf(t, 'dark') } }))
  return `/* 由 scripts/sync-themes.mjs 按 ${SOURCE} 生成，别直接改这里。确认页第三步的配色预设（浅色、深色两份，带圆角和阴影）。 */\nwindow.BossThemes = ${JSON.stringify({ default: data.default, appearanceDefault: data.appearanceDefault, legacy: data.legacy, fonts: FONTS, themes })};\n`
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
