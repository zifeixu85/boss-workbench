// 按设置选择导航样式和风格；详情抽屉、新建弹窗挂在最外层
import { useEffect } from 'react'
import { Outlet, ScrollRestoration, useSearchParams } from 'react-router'
import { AssistantDock } from '@/features/assistant/AssistantDock'
import { useApi, useLiveRefresh } from '@/lib/api'
import type { Appearance, Settings, Theme } from '@/lib/types'
import { NavModeContext } from './nav-mode'
import { SimpleShell } from './SimpleShell'
import { ComplexShell } from './ComplexShell'
import { DualShell } from './DualShell'
import { TopShell } from './TopShell'
import { Overlays } from './Overlays'
import { PanelShell } from './PanelShell'
import { EmbedContext } from '@/lib/embed'
import { bootView, showAsPanel } from '@/lib/embed-wide'
import { legacyAppearance, normalizeAppearance, normalizeTheme } from '@shared/theme-presets'

function DemoBadge({ demo }: { demo?: boolean }) { return demo ? <div role="note" className="pointer-events-none fixed bottom-2 left-2 z-50 rounded-md border border-warn/30 bg-card/95 px-2 py-1 text-[11px] text-warn shadow-sm">演示数据 · 全部虚构</div> : null }

const THEME_KEY = 'wb.theme'

const LOOK_KEY = 'wb.appearance'
const systemDark = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
let currentLook: Appearance = 'light'
/** 把配色写到 <html data-theme>，深色时另加 .dark（选哪套和浅深是两个独立的设置）；先用上次的缓存，避免刷新时闪一下。旧编号换成新的 */
export function applyTheme(theme: Theme | string, appearance?: Appearance | string) {
  const id = normalizeTheme(theme)
  currentLook = normalizeAppearance(appearance ?? legacyAppearance(theme) ?? currentLook)
  const el = document.documentElement
  el.dataset.theme = id
  el.dataset.appearance = currentLook
  el.classList.toggle('dark', currentLook === 'dark' || (currentLook === 'system' && systemDark()))
  try { localStorage.setItem(THEME_KEY, id); localStorage.setItem(LOOK_KEY, currentLook) } catch { /* 隐私模式 */ }
}
try { const t = localStorage.getItem(THEME_KEY); if (t) applyTheme(t, localStorage.getItem(LOOK_KEY) ?? undefined) } catch { /* 隐私模式 */ }
// 跟随系统：系统换了深浅，页面跟着换
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (currentLook === 'system') applyTheme(document.documentElement.dataset.theme ?? 'jade', 'system') }) } catch { /* 老浏览器 */ }

function useSettingsEffects() {
  const { data } = useApi<Settings>('/settings')
  useEffect(() => { if (data) applyTheme(data.theme, data.appearance ?? 'light') }, [data])
  return data
}

const EMBED_KEY = 'wb.embed'
// 面板地址被拿到普通浏览器的宽窗口里打开时，按完整工作台显示（lib/embed-wide.ts）；打开页面时看一次
const BOOT_VIEW = bootView()
/** 地址带 ?embed=1：不显示导航，只显示内容（Codex 右边的浏览器里打开工作台用）。这个标签页里之后换页也保持 */
function useEmbed() {
  const [sp] = useSearchParams()
  const flag = sp.get('embed')
  try {
    if (flag === '1') sessionStorage.setItem(EMBED_KEY, '1')
    if (flag === '0') sessionStorage.removeItem(EMBED_KEY)
    return showAsPanel(sessionStorage.getItem(EMBED_KEY) === '1', BOOT_VIEW)
  } catch { return showAsPanel(flag === '1', BOOT_VIEW) }
}

export function AppShell() {
  const live = useLiveRefresh()
  const data = useSettingsEffects()
  const embed = useEmbed()
  const mode = data?.nav_mode ?? 'dual'
  // 整页滚动以后，换页时回到顶上、后退时回到原来的位置；只按路径记，打开详情抽屉（?client=…）不算换页，不跳
  const scroll = <ScrollRestoration getKey={(loc) => loc.pathname} />
  if (embed) return <NavModeContext.Provider value={mode}><EmbedContext.Provider value><DemoBadge demo={data?.demo} /><PanelShell><Outlet /></PanelShell><Overlays />{scroll}</EmbedContext.Provider></NavModeContext.Provider>
  return (
    <NavModeContext.Provider value={mode}>
      {scroll}
      {mode === 'simple' ? <SimpleShell live={live} /> : mode === 'top' ? <TopShell live={live} /> : mode === 'dual' ? <DualShell live={live} /> : <ComplexShell live={live} />}
      <DemoBadge demo={data?.demo} />
      <Overlays />
      <AssistantDock />
    </NavModeContext.Provider>
  )
}

/** 嵌入模式：没有导航，只显示内容（给 Codex 插件侧栏、浏览器小窗用） */
export function EmbedShell({ children }: { children: React.ReactNode }) {
  useLiveRefresh()
  const data = useSettingsEffects()
  return <NavModeContext.Provider value="complex"><DemoBadge demo={data?.demo} /><div className="min-h-dvh bg-card">{children}</div><Overlays /></NavModeContext.Provider>
}
