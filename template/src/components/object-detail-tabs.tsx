import { useEffect, type KeyboardEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { KbInline } from '@/components/kb-inline'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { selectedDetailTab, type DetailTab } from '@shared/object-layout'

export type ObjectHealthCard = { label: string; value: ReactNode; hint?: ReactNode; tone?: 'warn' }
/** 对象详情共用积木：小卡 + 一排可横滑的页签。各业务只登记内容，不再自建第二种详情。 */
export function ObjectDetailTabs({ cards, tabs, renderSection }: {
  cards: ObjectHealthCard[]; tabs: DetailTab[]; renderSection: (key: string) => ReactNode
}) {
  const [sp, setSp] = useSearchParams()
  const raw = sp.get('tab') ?? sp.get('ctab')
  const value = selectedDetailTab(raw, tabs)
  const select = (tab: string) => setSp((prev) => { const next = new URLSearchParams(prev); next.set('tab', tab); next.delete('ctab'); return next }, { replace: true, preventScrollReset: true })
  // 同步移动，避免 Radix 的 setTimeout 焦点调度在后台嵌入面板被降速。
  const navigate = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'))
    const at = buttons.indexOf(e.target as HTMLButtonElement)
    if (at < 0) return
    const index = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    e.preventDefault()
    buttons[index].focus({ preventScroll: true })
  }
  // 过期直达地址回到概览；改配置、刷新、浏览器前进后退均跟地址一致。
  useEffect(() => {
    if (raw && (raw !== value || sp.has('ctab'))) setSp((prev) => { const next = new URLSearchParams(prev); next.set('tab', value); next.delete('ctab'); return next }, { replace: true, preventScrollReset: true })
  }, [raw, value, sp, setSp])
  return <div className="min-w-0 max-w-full">
    <div className="mb-5 grid min-w-0 grid-cols-2 gap-2 @min-[720px]:grid-cols-4">
      {cards.map((c, i) => <div key={i} className="min-w-0 rounded-xl border bg-background/60 p-3">
        <div className="text-xs text-muted-foreground">{c.label}</div>
        <div className={`mt-1 break-words text-base font-semibold [overflow-wrap:anywhere] ${c.tone === 'warn' ? 'text-warn' : ''}`}>{typeof c.value === 'string' ? <KbInline text={c.value} /> : c.value}</div>
        {c.hint && <div className="mt-1 text-xs text-muted-foreground">{c.hint}</div>}
      </div>)}
    </div>
    <Tabs value={value} onValueChange={select} activationMode="automatic" dir="ltr" className="min-w-0 max-w-full gap-4">
      <div className="sticky top-0 z-10 min-w-0 max-w-full overflow-x-auto bg-card px-1 py-2">
        <TabsList aria-label="对象详情" onKeyDownCapture={navigate} className="w-max min-w-full flex-nowrap justify-start">
          {tabs.map((t) => {
            const count = t.id !== 'overview' && Number.isInteger(t.count) && t.count! > 0 ? t.count : undefined
            return <TabsTrigger key={t.id} value={t.id} aria-label={count ? `${t.label}，${count} 条` : t.label} className="shrink-0 px-3" onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })}>{t.label}{count && <span aria-hidden="true" className="text-xs leading-none font-normal text-muted-foreground tabular-nums">{count}</span>}</TabsTrigger>
          })}
        </TabsList>
      </div>
      {tabs.map((t) => <TabsContent key={t.id} value={t.id} className="min-w-0 break-words">
        {t.sections.length ? [...new Set(t.sections)].map((key) => <div key={key}>{renderSection(key)}</div>) : <p className="text-sm text-muted-foreground">这一页还没有登记要显示的内容。在对话里告诉助理要放什么。</p>}
      </TabsContent>)}
    </Tabs>
  </div>
}
