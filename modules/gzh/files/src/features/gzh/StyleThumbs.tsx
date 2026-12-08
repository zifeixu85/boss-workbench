// 样式切换条：一排样张缩略图，每张都是用那个样式真排出来的一小段（小标题、正文、重点、引用、列表），看样子挑，不靠名字猜。
// 摸鱼杂志版几种还多一排色板圆点。点一下就换、就存（记在这一篇上，不算稿件版本）。
// 用在两处：写作页预览栏顶上（固定）、预览浮层底下（固定）。2026-12-08 A梦 要求“带样式参考，不只靠文字切换”。归属：公众号写作模块。
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { renderArticle } from '@shared/gzh/render.ts'
import { THEME_LIST, PALETTE_LIST, themeHasMoyuLayout, resolveTheme } from '@shared/gzh/theme-config.ts'
import type { StyleConfig } from '@shared/gzh/theme-types.ts'
import './phone-preview.css'

const SAMPLE = '## 小标题长这样\n\n正文是这个样子，**重点**会这样标出来。\n\n> 引用一句话，看看引用框。\n\n- 列表第一条\n- 列表第二条'

/** 每个样式排一份样张；摸鱼杂志版跟着当前色板走，别的样式和色板无关 */
function useSamples(palette?: string, customColor?: string) {
  return useMemo(() => THEME_LIST.map((t) => {
    const style: StyleConfig = { theme: t.key, topCard: 'none', coverPlacement: 'none', ...(t.moyu ? { palette, customColor } : {}) }
    return { ...t, html: renderArticle(SAMPLE, { style }).html }
  }), [palette, customColor])
}

export function StyleThumbs({ style, onChange, disabled, dark, className }: { style: StyleConfig; onChange: (s: StyleConfig) => void; disabled?: boolean; dark?: boolean; className?: string }) {
  const t = resolveTheme(style)
  const samples = useSamples(style.palette, style.customColor)
  const moyu = themeHasMoyuLayout(style.theme)
  return (
    <div className={cn('gzh-thumbs', dark && 'is-dark', className)}>
      <div className="gzh-thumbs__row" role="group" aria-label="排版样式">
        {samples.map((s) => (
          <button key={s.key} type="button" className="gzh-thumb" aria-pressed={style.theme === s.key} disabled={disabled}
            title={`${s.name}：${s.note}`} onClick={() => style.theme !== s.key && onChange({ ...style, theme: s.key })}>
            <span className="gzh-thumb__page" aria-hidden><span className="gzh-thumb__inner" dangerouslySetInnerHTML={{ __html: s.html }} /></span>
            <span className="gzh-thumb__name">{s.name}</span>
          </button>
        ))}
      </div>
      {moyu && (
        <div className="gzh-thumbs__palette" role="group" aria-label="色板">
          {PALETTE_LIST.map((p) => (
            <button key={p.key} type="button" className="gzh-dot" aria-pressed={t.palette === p.key} disabled={disabled} title={`${p.name}：${p.note}`}
              onClick={() => onChange({ ...style, palette: p.key, customColor: undefined })}>
              <span style={{ background: p.swatch }} aria-hidden />{p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
