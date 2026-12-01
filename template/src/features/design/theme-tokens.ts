// 配色预览用的工具：每套配色的说明、读 <html data-theme>、从样式表读出每套配色的令牌。
// 配色清单在 shared/theme-presets.ts，颜色在 src/styles/themes.css（都由 Skill 的 scripts/sync-themes.mjs 生成），这里不抄色值。
import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Theme } from '@/lib/types'
import { DEFAULT_THEME, THEME_PRESETS, normalizeTheme } from '@shared/theme-presets'

export const THEMES: { id: Theme; name: string; note: string; fit: string; dark: boolean }[] = THEME_PRESETS.map((t) => ({ id: t.id, name: t.name, note: `${t.group}（${t.en}）`, fit: t.fit, dark: t.dark }))
const isDark = (t: Theme) => THEME_PRESETS.find((x) => x.id === t)?.dark ?? false

export const htmlTheme = (): Theme => normalizeTheme(document.documentElement.dataset.theme ?? DEFAULT_THEME)

export function setHtmlTheme(t: Theme) {
  const el = document.documentElement
  el.dataset.theme = t
  el.classList.toggle('dark', isDark(t))
}

/** 当前 <html> 上的风格；别处（设置页、服务推送）改了也能跟上 */
export function useHtmlTheme() {
  const [theme, setTheme] = useState<Theme>(htmlTheme)
  useEffect(() => {
    const ob = new MutationObserver(() => setTheme(htmlTheme()))
    ob.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => ob.disconnect()
  }, [])
  return theme
}

export type Preview = { active: Theme; saved: Theme; preview: (t: Theme) => void; reset: () => void }
export const ThemePreviewContext = createContext<Preview | null>(null)

export function useThemePreview() {
  const v = useContext(ThemePreviewContext)
  if (!v) throw new Error('useThemePreview 要放在 ThemePreviewProvider 里面')
  return v
}

type TokenMap = Record<string, string>

function collect(rules: CSSRuleList, root: TokenMap, themes: Record<string, TokenMap>) {
  for (const r of Array.from(rules)) {
    if (r instanceof CSSStyleRule) {
      const sel = r.selectorText.trim()
      const m = sel.match(/^:root\[data-theme=["']?([\w-]+)["']?\]$/)
      const target = sel === ':root' ? root : m ? (themes[m[1]] ??= {}) : null
      if (!target) continue
      for (const prop of Array.from(r.style)) if (prop.startsWith('--')) target[prop] = r.style.getPropertyValue(prop).trim()
    } else if ('cssRules' in r) {
      collect((r as CSSGroupingRule).cssRules, root, themes)
    }
  }
}

/** 从样式表里读出每套配色各自的令牌；读不到（比如样式表跨域）就返回 null */
export function readThemeTokens(): Record<Theme, TokenMap> | null {
  const root: TokenMap = {}
  const themes: Record<string, TokenMap> = {}
  for (const sheet of Array.from(document.styleSheets)) {
    try { collect(sheet.cssRules, root, themes) } catch { /* 跨域样式表读不了，跳过 */ }
  }
  if (!root['--primary']) return null
  return Object.fromEntries(THEMES.map((t) => [t.id, { ...root, ...(themes[t.id] ?? {}) }])) as Record<Theme, TokenMap>
}

/** 把某个风格的令牌变成内联 CSS 变量：包在外面，里面的 bg-primary、text-foreground 就按那个风格显示 */
export const scopeStyle = (tokens: TokenMap): CSSProperties => ({ ...tokens, background: 'var(--background)', color: 'var(--foreground)' }) as CSSProperties

/** 读一个令牌在当前风格下的实际值（显示在色块旁边） */
export function useTokenValue(name: string) {
  const theme = useHtmlTheme()
  // theme 变了要重新读：它不出现在函数体里，但决定了读出来的值
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), [name, theme])
}
