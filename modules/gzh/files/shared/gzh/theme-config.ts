// 排版设置的收拾和落地（纯函数，网页和服务端共用）：存着的 JSON → StyleConfig → 一整套颜色和尺寸。
// 默认值、色板、自定义主色的配色规则照搬 A梦 公众号写作 Skill 的编辑器（normalizeConfig / activeMoyuPalette / styles 开头几行）。归属：公众号写作模块。
import { CODE_THEMES, DEFAULTS, LEGACY_THEMES, PALETTES, THEMES } from './theme-data.ts'
import { DEFAULT_STYLE, type CodeTheme, type CodeThemeInfo, type CoverPlacement, type PaletteInfo, type StyleConfig, type TableLayout, type ThemeData, type ThemeInfo, type TopCard } from './theme-types.ts'

const HEX = /^#[0-9a-f]{6}$/i
const TOP_CARDS: readonly TopCard[] = ['none', 'author', 'magazine']
const TABLE_LAYOUTS: readonly TableLayout[] = ['auto', 'table', 'cards']
export const COVER_PLACEMENTS: readonly CoverPlacement[] = ['none', 'top', 'afterTopCard', 'afterFirstParagraph']
const FONT_MIN = 14
const FONT_MAX = 20
const own = <T>(record: Record<string, T>, key: unknown): key is string => typeof key === 'string' && Object.prototype.hasOwnProperty.call(record, key)
const isMoyuTheme = (theme: ThemeData) => theme.layoutVariant === 'moyu-green'

export const THEME_LIST: ThemeInfo[] = Object.entries(THEMES).map(([key, t]) => ({ key, name: t.name, note: t.description, swatch: t.accent, moyu: isMoyuTheme(t) }))
export const PALETTE_LIST: PaletteInfo[] = Object.entries(PALETTES).map(([key, p]) => ({ key, name: p.name, note: p.description, swatch: p.accent }))
export const CODE_THEME_LIST: CodeThemeInfo[] = Object.entries(CODE_THEMES).map(([key, t]) => ({ key, name: t.name }))
export const themeHasMoyuLayout = (key: string): boolean => own(THEMES, key) && isMoyuTheme(THEMES[key])
export const isThemeKey = (key: unknown): boolean => own(THEMES, key) || own(LEGACY_THEMES, key)
export const isPaletteKey = (key: unknown): boolean => own(PALETTES, key)

const themeKey = (value: unknown): string => {
  const key = own(LEGACY_THEMES, value) ? LEGACY_THEMES[value] : value
  return own(THEMES, key) ? key : DEFAULT_STYLE.theme
}
const num = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(n) ? n : null
}
const text = (value: unknown, max: number): string => (typeof value === 'string' ? [...value.trim()].slice(0, max).join('') : '')
const line = (value: unknown, max: number): string => (typeof value === 'string' ? text(value.replace(/[\r\n\t]+/g, ' '), max) : '')
const multiline = (value: unknown, max: number): string => (typeof value === 'string' ? text(value.replace(/\r\n?/g, '\n').split('\n').map((p) => p.trim()).filter(Boolean).join('\n'), max) : '')

/** 任意来源的设置收拾成合法的 StyleConfig：不认识的值丢掉（回到默认），键顺序固定 */
export function normalizeStyle(input: unknown): StyleConfig {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
  const cfg: StyleConfig = { theme: themeKey(raw.theme) }
  if (own(PALETTES, raw.palette)) cfg.palette = raw.palette
  if (typeof raw.customColor === 'string' && HEX.test(raw.customColor.trim())) cfg.customColor = raw.customColor.trim().toLowerCase()
  if (own(CODE_THEMES, raw.codeTheme)) cfg.codeTheme = raw.codeTheme
  const size = num(raw.fontSize)
  if (size !== null) cfg.fontSize = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(size)))
  if (TOP_CARDS.includes(raw.topCard as TopCard)) cfg.topCard = raw.topCard as TopCard
  if (TABLE_LAYOUTS.includes(raw.tableLayout as TableLayout)) cfg.tableLayout = raw.tableLayout as TableLayout
  const label = line(raw.topCardLabel, 24); if (label) cfg.topCardLabel = label
  const bio = line(raw.authorBio, 48); if (bio) cfg.authorBio = bio
  const cardTitle = multiline(raw.topCardTitle, 80); if (cardTitle) cfg.topCardTitle = cardTitle
  const meta = line(raw.authorMeta, 60); if (meta) cfg.authorMeta = meta
  if (COVER_PLACEMENTS.includes(raw.coverPlacement as CoverPlacement)) cfg.coverPlacement = raw.coverPlacement as CoverPlacement
  return cfg
}
/** 读存着的 JSON：没有、坏了都回默认 */
export function parseStyle(raw: string | null | undefined): StyleConfig {
  if (!raw?.trim()) return { ...DEFAULT_STYLE }
  try { return normalizeStyle(JSON.parse(raw)) } catch { return { ...DEFAULT_STYLE } }
}
export const serializeStyle = (cfg: StyleConfig): string => JSON.stringify(normalizeStyle(cfg))

/** 两个 #rrggbb 按比例混色 */
export function mixHex(from: string, to: string, amount: number): string {
  const parse = (v: string) => v.match(/[\da-f]{2}/gi)?.map((p) => parseInt(p, 16))
  const a = parse(from); const b = parse(to)
  if (!a || !b || a.length < 3 || b.length < 3) return from
  return `#${a.slice(0, 3).map((c, i) => Math.round(c + (b[i] - c) * amount).toString(16).padStart(2, '0')).join('')}`
}

export interface ThemeColors extends ThemeData { secondary: string; accentSoft: string; underline: string; highlight: string }
export interface ResolvedTheme {
  key: string; name: string; isMoyu: boolean
  /** 色板编号；自定义主色时是 custom；非摸鱼样式是空串 */
  palette: string
  accent: string; colors: ThemeColors
  codeTheme: string; code: CodeTheme
  fontSize: number; lineHeight: number; paragraphSpacing: number; imageRadius: number
  topCard: TopCard; tableLayout: TableLayout; topCardLabel: string; authorBio: string
  topCardTitle: string; authorMeta: string; coverPlacement: CoverPlacement
}

/** 设置 → 具体的颜色和尺寸。摸鱼：自定义主色优先，其次色板（默认青竹绿）；别的样式：自定义主色只换强调色 */
export function resolveTheme(input: StyleConfig = DEFAULT_STYLE): ResolvedTheme {
  const cfg = normalizeStyle(input)
  const base = THEMES[cfg.theme]
  const isMoyu = isMoyuTheme(base)
  let palette = ''
  let colors: ThemeColors
  if (isMoyu && cfg.customColor) {
    const accent = cfg.customColor
    palette = 'custom'
    colors = { ...base, accent, secondary: mixHex(accent, '#ffffff', 0.22), soft: mixHex(accent, '#ffffff', 0.93), accentSoft: mixHex(accent, '#ffffff', 0.72), underline: mixHex(accent, '#ffffff', 0.64), highlight: '#fde68a' }
  } else if (isMoyu) {
    palette = cfg.palette ?? DEFAULTS.moyuPalette
    const p = PALETTES[palette]
    colors = { ...base, accent: p.accent, secondary: p.secondary, soft: p.soft, accentSoft: p.accentSoft, underline: p.underline, highlight: p.highlight }
  } else {
    const accent = cfg.customColor ?? base.accent
    colors = { ...base, accent, secondary: mixHex(accent, '#ffffff', 0.22), accentSoft: base.accentSoft ?? mixHex(accent, '#ffffff', 0.72), underline: base.underline ?? accent, highlight: base.highlight ?? base.soft }
  }
  const codeTheme = cfg.codeTheme ?? (own(CODE_THEMES, DEFAULTS.codeTheme) ? DEFAULTS.codeTheme : Object.keys(CODE_THEMES)[0])
  return {
    key: cfg.theme, name: base.name, isMoyu, palette, accent: colors.accent, colors,
    codeTheme, code: CODE_THEMES[codeTheme],
    fontSize: cfg.fontSize ?? Math.min(FONT_MAX, Math.max(FONT_MIN, DEFAULTS.fontSize)),
    lineHeight: DEFAULTS.lineHeight, paragraphSpacing: DEFAULTS.paragraphSpacing, imageRadius: DEFAULTS.imageRadius,
    topCard: cfg.topCard ?? (TOP_CARDS.includes(DEFAULTS.topCard as TopCard) ? DEFAULTS.topCard as TopCard : 'none'),
    tableLayout: cfg.tableLayout ?? (TABLE_LAYOUTS.includes(DEFAULTS.tableLayout as TableLayout) ? DEFAULTS.tableLayout as TableLayout : 'auto'),
    topCardLabel: cfg.topCardLabel ?? DEFAULTS.topCardLabel, authorBio: cfg.authorBio ?? DEFAULTS.authorBio,
    topCardTitle: cfg.topCardTitle ?? '', authorMeta: cfg.authorMeta ?? '',
    coverPlacement: cfg.coverPlacement ?? 'none',
  }
}

/** 给人看的一句：现在是什么样式（色板） */
export function describeStyle(cfg: StyleConfig): string {
  const t = resolveTheme(cfg)
  const palette = t.isMoyu ? (t.palette === 'custom' ? `自定义 ${t.accent}` : PALETTES[t.palette]?.name ?? '') : ''
  const card = t.isMoyu ? { none: '不加顶部卡片', author: '作者名片', magazine: '杂志封面卡' }[t.topCard] : ''
  return [t.name, palette, card].filter(Boolean).join(' · ')
}
