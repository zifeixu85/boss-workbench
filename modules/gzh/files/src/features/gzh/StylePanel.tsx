// 排版：样式（16 种）、摸鱼杂志版的色板（5 种）、顶部卡片、封面放不放进正文。一改就存（记在这一篇上，不算稿件版本），右边预览立刻变。
// 归属：公众号写作模块。
import { Panel } from '@/components/page'
import { FormField, Choice } from '@/components/form'
import { THEME_LIST, PALETTE_LIST, themeHasMoyuLayout, resolveTheme } from '@shared/gzh/theme-config.ts'
import type { CoverPlacement, StyleConfig, TopCard } from '@shared/gzh/theme-types.ts'

const TOP_CARDS: { value: TopCard; label: string }[] = [{ value: 'none', label: '不加' }, { value: 'author', label: '作者名片' }, { value: 'magazine', label: '杂志封面卡' }]
const COVERS: { value: CoverPlacement; label: string }[] = [
  { value: 'none', label: '不放进正文（后台单独设）' }, { value: 'top', label: '放在最上面' },
  { value: 'afterTopCard', label: '放在顶部卡片下面' }, { value: 'afterFirstParagraph', label: '放在第一段后面' },
]

export function StylePanel({ style, onChange, disabled }: { style: StyleConfig; onChange: (s: StyleConfig) => void; disabled?: boolean }) {
  const moyu = themeHasMoyuLayout(style.theme)
  const t = resolveTheme(style)
  const set = (patch: Partial<StyleConfig>) => onChange({ ...style, ...patch })
  return (
    <Panel title="排版" desc="样式记在这一篇上，不算稿件版本">
      <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
        <FormField label="样式" className="sm:col-span-2">
          <Choice value={style.theme} onChange={(v) => v && set({ theme: v })} options={THEME_LIST.map((x) => ({ value: x.key, label: `${x.name} · ${x.note}` }))} />
        </FormField>
        {moyu && (
          <>
            <FormField label="色板">
              <Choice value={t.palette === 'custom' ? null : t.palette} onChange={(v) => v && set({ palette: v, customColor: undefined })} options={PALETTE_LIST.map((p) => ({ value: p.key, label: p.name }))} placeholder="自定义主色" />
            </FormField>
            <FormField label="顶部卡片">
              <Choice value={t.topCard} onChange={(v) => v && set({ topCard: v as TopCard })} options={TOP_CARDS} />
            </FormField>
          </>
        )}
        <FormField label="封面" className="sm:col-span-2">
          <Choice value={t.coverPlacement} onChange={(v) => v && set({ coverPlacement: v as CoverPlacement })} options={COVERS} />
        </FormField>
      </fieldset>
    </Panel>
  )
}
