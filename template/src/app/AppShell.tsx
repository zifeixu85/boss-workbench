// 按设置选择导航样式和风格；详情抽屉、新建弹窗挂在最外层
import { useEffect } from 'react'
import { Outlet, useSearchParams } from 'react-router'
import { AssistantDock } from '@/features/assistant/AssistantDock'
import { useApi, useLiveRefresh } from '@/lib/api'
import type { Settings, Theme } from '@/lib/types'
import { NavModeContext } from './nav-mode'
import { SimpleShell } from './SimpleShell'
import { ComplexShell } from './ComplexShell'
import { DualShell } from './DualShell'
import { TopShell } from './TopShell'
import { Overlays } from './Overlays'
import { PanelShell } from './PanelShell'
import { EmbedContext } from '@/lib/embed'
import { THEME_PRESETS, normalizeTheme } from '@shared/theme-presets'

function DemoBadge({ demo }: { demo?: boolean }) { return demo ? <div role="note" className="pointer-events-none fixed bottom-2 left-2 z-50 rounded-md border border-warn/30 bg-card/95 px-2 py-1 text-[11px] text-warn shadow-sm">演示数据 · 全部虚构</div> : null }

const THEME_KEY = 'wb.theme'

/** 把配色写到 <html data-theme>（深色配色另加 .dark）；先用上次的缓存，避免刷新时闪一下。旧编号（wood 这些）换成新的 */
export function applyTheme(theme: Theme | string) {
  const id = normalizeTheme(theme)
  const el = document.documentElement
  el.dataset.theme = id
  el.classList.toggle('dark', THEME_PRESETS.find((t) => t.id === id)?.dark ?? false)
  try { localStorage.setItem(THEME_KEY, id) } catch { /* 隐私模式 */ }
}
try { const t = localStorage.getItem(THEME_KEY); if (t) applyTheme(t) } catch { /* 隐私模式 */ }

function useSettingsEffects() {
  const { data } = useApi<Settings>('/settings')
  useEffect(() => { if (data) applyTheme(data.theme) }, [data])
  return data
}

const EMBED_KEY = 'wb.embed'
/** 地址带 ?embed=1：不显示导航，只显示内容（Codex 右边的浏览器里打开工作台用）。这个标签页里之后换页也保持 */
function useEmbed() {
  const [sp] = useSearchParams()
  const flag = sp.get('embed')
  try {
    if (flag === '1') sessionStorage.setItem(EMBED_KEY, '1')
    if (flag === '0') sessionStorage.removeItem(EMBED_KEY)
    return sessionStorage.getItem(EMBED_KEY) === '1'
  } catch { return flag === '1' }
}

export function AppShell() {
  const live = useLiveRefresh()
  const data = useSettingsEffects()
  const embed = useEmbed()
  const mode = data?.nav_mode ?? 'dual'
  if (embed) return <NavModeContext.Provider value={mode}><EmbedContext.Provider value><DemoBadge demo={data?.demo} /><PanelShell><Outlet /></PanelShell><Overlays /></EmbedContext.Provider></NavModeContext.Provider>
  return (
    <NavModeContext.Provider value={mode}>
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
