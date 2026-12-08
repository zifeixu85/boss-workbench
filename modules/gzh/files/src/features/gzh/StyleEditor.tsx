// 样式：下拉选样式（选一次大多长期用）+ 样式编辑（主题色、顶部卡片、封面）。一改就存（记在这一篇上，不算稿件版本）。
// StyleSelect 放在写作页预览栏顶上；StyleEditor 是单篇预览浮层右侧展开的那块。2026-12-08 A梦 定：样式用下拉，不全部摊开。归属：公众号写作模块。
import { Palette } from 'lucide-react'
import { FormField, Choice } from '@/components/form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { THEME_LIST, PALETTE_LIST, resolveTheme } from '@shared/gzh/theme-config.ts'
import type { CoverPlacement, StyleConfig, TopCard } from '@shared/gzh/theme-types.ts'

const TOP_CARDS: { value: TopCard; label: string }[] = [{ value: 'none', label: '不加' }, { value: 'author', label: '作者名片' }, { value: 'magazine', label: '杂志封面卡' }]
const COVERS: { value: CoverPlacement; label: string }[] = [
  { value: 'none', label: '不放进正文（后台单独设）' }, { value: 'top', label: '放在最上面' },
  { value: 'afterTopCard', label: '放在顶部卡片下面' }, { value: 'afterFirstParagraph', label: '放在第一段后面' },
]
const Swatch = ({ color, className }: { color: string; className?: string }) => (
  <span aria-hidden className={cn('inline-block size-3.5 shrink-0 rounded-full ring-1 ring-black/10', className)} style={{ background: color }} />
)

interface Props { style: StyleConfig; onChange: (s: StyleConfig) => void; disabled?: boolean }

/** 样式下拉：每项带主色圆点和一句说明。inLayer：在浮层里打开时下拉要盖在浮层上面 */
export function StyleSelect({ style, onChange, disabled, inLayer, className }: Props & { inLayer?: boolean; className?: string }) {
  const t = resolveTheme(style)
  return (
    <Select value={style.theme} disabled={disabled} onValueChange={(v) => v !== style.theme && onChange({ ...style, theme: v, customColor: undefined })}>
      <SelectTrigger aria-label="样式" className={cn('w-full', className)}>
        <SelectValue><span className="flex min-w-0 items-center gap-2"><Swatch color={t.accent} /><span className="truncate">{t.name}</span></span></SelectValue>
      </SelectTrigger>
      <SelectContent className={cn('max-h-80', inLayer && 'z-[70]')}>
        {THEME_LIST.map((t) => (
          <SelectItem key={t.key} value={t.key} textValue={t.name}>
            <span className="flex items-center gap-2"><Swatch color={t.swatch} /><span>{t.name}</span><span className="truncate text-xs text-muted-foreground">{t.note}</span></span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** 主题色：摸鱼杂志版是 5 个色板；别的样式是“样式自带”+ 同几种颜色。都能自定义 */
function ThemeColor({ style, onChange, disabled }: Props) {
  const t = resolveTheme(style)
  const base = THEME_LIST.find((x) => x.key === t.key)?.swatch ?? t.accent
  const value = t.isMoyu ? (t.palette === 'custom' ? 'custom' : t.palette) : (style.customColor ? (PALETTE_LIST.find((p) => p.swatch === style.customColor)?.key ?? 'custom') : 'default')
  const pick = (v: string) => {
    if (!v || v === 'custom') return
    if (t.isMoyu) onChange({ ...style, palette: v, customColor: undefined })
    else onChange({ ...style, customColor: v === 'default' ? undefined : PALETTE_LIST.find((p) => p.key === v)?.swatch })
  }
  const items = [...(t.isMoyu ? [] : [{ key: 'default', name: '样式自带', swatch: base }]), ...PALETTE_LIST]
  return (
    <div className="grid gap-2">
      <ToggleGroup type="single" variant="outline" size="sm" value={value} onValueChange={pick} disabled={disabled} className="flex-wrap justify-start" aria-label="主题色">
        {items.map((p) => <ToggleGroupItem key={p.key} value={p.key} className="gap-1.5 px-2.5"><Swatch color={p.swatch} />{p.name}</ToggleGroupItem>)}
      </ToggleGroup>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <Input type="color" value={t.accent} disabled={disabled} className="h-8 w-12 cursor-pointer p-1" aria-label="自定义主题色"
          onChange={(e) => onChange({ ...style, customColor: e.target.value.toLowerCase() })} />
        {value === 'custom' ? `自定义 ${t.accent}` : '点色块自定义一个颜色'}
      </label>
    </div>
  )
}

export function StyleEditor({ style, onChange, disabled }: Props) {
  const t = resolveTheme(style)
  const set = (patch: Partial<StyleConfig>) => onChange({ ...style, ...patch })
  return (
    <fieldset disabled={disabled} className="grid gap-4">
      <legend className="mb-1 flex items-center gap-2 font-medium"><Palette className="size-4" />样式</legend>
      <p className="-mt-2 text-xs text-muted-foreground">记在这一篇上，不算稿件版本；一改就存，预览立刻变。</p>
      <FormField label="样式"><StyleSelect style={style} onChange={onChange} disabled={disabled} inLayer /></FormField>
      <FormField label="主题色"><ThemeColor style={style} onChange={onChange} disabled={disabled} /></FormField>
      {t.isMoyu && (
        <FormField label="顶部卡片">
          <Choice value={t.topCard} onChange={(v) => v && set({ topCard: v as TopCard })} options={TOP_CARDS} />
        </FormField>
      )}
      <FormField label="封面">
        <Choice value={t.coverPlacement} onChange={(v) => v && set({ coverPlacement: v as CoverPlacement })} options={COVERS} />
      </FormField>
    </fieldset>
  )
}
