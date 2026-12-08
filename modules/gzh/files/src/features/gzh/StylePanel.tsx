// 更多排版：顶部卡片（摸鱼杂志版才有）、封面放不放进正文。样式和色板在上面的样张条（StyleThumbs）里点着换。
// 一改就存（记在这一篇上，不算稿件版本），预览立刻变。归属：公众号写作模块。
import { Panel } from '@/components/page'
import { FormField, Choice } from '@/components/form'
import { themeHasMoyuLayout, resolveTheme } from '@shared/gzh/theme-config.ts'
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
    <Panel title="更多排版" desc="样式在上面的样张里点着换；这里是顶部卡片和封面">
      <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
        {moyu && (
          <FormField label="顶部卡片">
            <Choice value={t.topCard} onChange={(v) => v && set({ topCard: v as TopCard })} options={TOP_CARDS} />
          </FormField>
        )}
        <FormField label="封面" className={moyu ? '' : 'sm:col-span-2'}>
          <Choice value={t.coverPlacement} onChange={(v) => v && set({ coverPlacement: v as CoverPlacement })} options={COVERS} />
        </FormField>
      </fieldset>
    </Panel>
  )
}
