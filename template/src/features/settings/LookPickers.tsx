// 配色与手机导航：点一下马上保存、马上生效。建台时可以让老板选，或按行业推荐一个
import { Check } from 'lucide-react'
import type { Settings, Theme } from '@/lib/types'
import { api, useWrite } from '@/lib/api'
import { applyTheme } from '@/app/AppShell'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { THEME_PRESETS } from '@shared/theme-presets'

/** 配色清单（shared/theme-presets.ts，和搭建确认页同一份）；value 沿用以前的字段名 */
export const THEMES: { value: Theme; name: string; en: string; group: string; fit: string; swatch: string[] }[] = THEME_PRESETS.map((t) => ({ value: t.id, name: t.name, en: t.en, group: t.group, fit: t.fit, swatch: t.swatch }))
const GROUPS = [...new Set(THEMES.map((t) => t.group))]

function Option({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cn('min-w-0 rounded-xl border bg-background/50 p-3 text-left transition-[border-color,box-shadow] hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-80', on && 'border-primary ring-2 ring-primary/25')}>
      {children}
    </button>
  )
}

const Using = () => <span className="inline-flex items-center gap-1 rounded-md bg-primary px-1.5 py-0.5 text-[12px] font-medium text-primary-foreground"><Check className="size-3" />正在用</span>

/** 配色：像 tweakcn 那样一行一套（四个色点 + 名字 + 适合谁），按分组排；点一下马上换、马上保存 */
export function ThemePicker({ value }: { value?: Theme }) {
  const save = useWrite((theme: Theme) => api.patch<Settings>('/settings', { theme }), (o) => `已换成「${THEMES.find((t) => t.value === o.theme)?.name}」配色`)
  if (!value) return <Skeleton className="h-36" />
  const current = save.isPending ? save.variables : value
  return (
    <div className="grid gap-4" role="radiogroup" aria-label="配色">
      {GROUPS.map((g) => (
        <div key={g} className="grid gap-1.5">
          <div className="px-1 text-xs font-medium text-muted-foreground">{g}</div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {THEMES.filter((t) => t.group === g).map((t) => {
              const on = current === t.value
              return (
                <button key={t.value} type="button" role="radio" aria-checked={on} disabled={save.isPending}
                  onClick={() => { applyTheme(t.value); save.mutate(t.value) }}
                  className={cn('flex min-w-0 items-center gap-3 rounded-lg border bg-background/50 px-3 py-2 text-left transition-[border-color,box-shadow] hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-80', on && 'border-primary ring-2 ring-primary/25')}>
                  <span aria-hidden className="flex shrink-0 gap-1">{t.swatch.map((c, i) => <span key={i} className="size-3.5 rounded-full border border-black/10" style={{ background: c }} />)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2"><span className="font-semibold">{t.name}</span><span className="truncate text-xs text-muted-foreground">{t.en}</span>{on && <Using />}</span>
                    <span className="block truncate text-xs text-muted-foreground">{t.fit}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export function MobileNavPicker({ value }: { value?: Settings['mobile_nav'] }) {
  const save = useWrite((mobile_nav: Settings['mobile_nav']) => api.patch<Settings>('/settings', { mobile_nav }), (o) => `手机导航已换成${o.mobile_nav === 'tabs' ? '底部标签' : '汉堡菜单'}`)
  if (!value) return <Skeleton className="h-48" />
  const opts = [
    { v: 'tabs' as const, name: '底部标签', desc: '每个分区一个入口放在底部（今日、客户、经营这些），大拇指一点就到；全部页面按分区放在“更多”里。' },
    { v: 'drawer' as const, name: '汉堡菜单', desc: '左上角一个菜单按钮，点开是按分区分段的完整菜单；屏幕留给内容。' },
  ]
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="手机导航">
      {opts.map((o) => {
        const on = (save.isPending ? save.variables : value) === o.v
        return (
          <Option key={o.v} on={on} disabled={save.isPending} onClick={() => save.mutate(o.v)}>
            <div className="flex gap-4">
              <PhoneSketch drawer={o.v === 'drawer'} />
              <div className="min-w-0 pt-1">
                <div className="flex items-center gap-2"><span className="font-semibold">{o.name}</span>{on && <Using />}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{o.desc}</p>
              </div>
            </div>
          </Option>
        )
      })}
    </div>
  )
}

function PhoneSketch({ drawer }: { drawer: boolean }) {
  return (
    <div aria-hidden className="relative flex h-32 w-[68px] shrink-0 flex-col overflow-hidden rounded-[12px] border-2 border-foreground/25 bg-background">
      <div className="flex h-5 items-center gap-1 border-b px-1.5">
        {drawer && <div className="grid gap-[2px]"><span className="h-[2px] w-2.5 bg-foreground/50" /><span className="h-[2px] w-2.5 bg-foreground/50" /><span className="h-[2px] w-2.5 bg-foreground/50" /></div>}
        <div className="size-2 rounded-[2px] bg-primary" />
      </div>
      <div className="grid flex-1 content-start gap-1 p-1.5">{[0, 1, 2].map((i) => <div key={i} className="h-4 rounded-sm border bg-card" />)}</div>
      {!drawer && <div className="grid h-5 grid-cols-4 items-center border-t px-1">{[0, 1, 2, 3].map((i) => <span key={i} className={cn('mx-auto size-1.5 rounded-full', i === 0 ? 'bg-primary' : 'bg-foreground/25')} />)}</div>}
      {drawer && <div className="absolute inset-y-0 left-0 w-[58%] border-r bg-sidebar p-1.5 opacity-90"><div className="grid gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1 rounded-full', i === 1 ? 'bg-primary/70' : 'bg-foreground/20')} />)}</div></div>}
    </div>
  )
}
