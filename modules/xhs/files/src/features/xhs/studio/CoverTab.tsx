// 封面页签：3:4 大封面 + 换模板、换垫图、换底色、改大字；内置风格整张出封面（CoverStyles，2026-12-08 方案 A）；下面逐页改每张图上的字和垫图、加页删页（2026-12-05 并到这里）。封面用模板实时画，不依赖生图。归属：小红书内容模块。 封面设置随稿件栏实际宽度排列。
import { Plus, Trash2 } from 'lucide-react'
import { charCount } from '@shared/xhs-check'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Choice } from '@/components/form'
import { CoverArt, PageArt, TEMPLATE_NAMES, TONE_NAMES } from '../phone/Cover'
import { Pad, PAD_NAMES } from '../phone/pads'
import type { Draft } from '../types'
import { CoverStyles } from './CoverStyles'

function Opt({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={label}
      className={cn('min-w-0 overflow-hidden rounded-lg border-2 bg-background text-left transition-colors', on ? 'border-primary' : 'border-transparent hover:border-border')}>
      {children}
      <div className={cn('truncate px-1.5 py-1 text-[12px]', on ? 'font-medium text-primary' : 'text-muted-foreground')}>{label}</div>
    </button>
  )
}

type CoverTabProps = { draft: Draft; onChange: (p: Partial<Draft>) => void; readOnly: boolean; pieceId: string; running: boolean; beforeGenerate: () => Promise<void> }

export function CoverTab({ draft, onChange, readOnly, pieceId, running, beforeGenerate }: CoverTabProps) {
  const whole = draft.cover.template === 'a_image'
  const set = (k: 'template' | 'pad' | 'tone', v: string) => onChange({ cover: { ...draft.cover, [k]: v } })
  const setPage = (i: number, patch: Partial<Draft['pages'][number]>) => onChange({ pages: draft.pages.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  return (
    <fieldset disabled={readOnly} className="xhs-cover-tab grid min-w-0 grid-cols-1 gap-6 px-5 py-5 disabled:opacity-70">
      <div className="xhs-cover-layout grid gap-6">
        <div>
          <div className="overflow-hidden rounded-xl shadow-float"><CoverArt text={draft.cover_text} cover={draft.cover} pages={draft.pages} seed={draft.title} /></div>
          <p className="mt-2 text-center text-[12px] text-muted-foreground">{whole ? '3:4 · 内置风格整张生成的，改字要重新出图' : '3:4 · 按模板实时画，改字马上变'}</p>
        </div>
        <div className="grid content-start gap-5">
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between"><label className="text-[13px] font-semibold">封面大字</label><span className={cn('num text-xs', charCount(draft.cover_text) > 12 ? 'text-danger' : 'text-muted-foreground')}>{charCount(draft.cover_text)}/12</span></div>
            <Input value={draft.cover_text} onChange={(e) => onChange({ cover_text: e.target.value, pages: draft.pages.length ? [{ ...draft.pages[0], text: e.target.value.replace(/｜/g, '\n') }, ...draft.pages.slice(1)] : [{ role: '封面', text: e.target.value }] })} />
            <p className="text-xs text-muted-foreground">{whole ? '现在的封面是整张生成的图，这里改字图不会跟着变；要改字就在下面重新出一张' : '用“｜”分两行，第二行会加一道底色'}</p>
          </div>
          <div>
            <div className="mb-1.5 text-[13px] font-semibold">模板 <span className="font-normal text-muted-foreground">（实时画，不用出图{whole ? '；点一个就换回模板画法' : ''}）</span></div>
            <div className="grid grid-cols-4 gap-2">
              {Object.entries(TEMPLATE_NAMES).map(([k, v]) => (
                <Opt key={k} on={draft.cover.template === k} onClick={() => set('template', k)} label={v}>
                  <CoverArt text={draft.cover_text} cover={{ ...draft.cover, template: k }} pages={draft.pages} seed={draft.title} />
                </Opt>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[13px] font-semibold">垫图 <span className="font-normal text-muted-foreground">（当前图片、占位和示例插画）</span></div>
            <div className="grid grid-cols-5 gap-2">
              {/^a_(img|gen)_/.test(draft.cover.pad) && (
                <Opt on onClick={() => {}} label={draft.cover.pad.startsWith('a_gen_') ? 'AI 生成的图' : '放进来的图'}>
                  <div className="aspect-[5/4]"><Pad pad={draft.cover.pad} className="size-full" /></div>
                </Opt>
              )}
              {Object.entries(PAD_NAMES).map(([k, v]) => (
                <Opt key={k} on={draft.cover.pad === k} onClick={() => set('pad', k)} label={v.split('：')[0].replace('+', '')}>
                  <div className="aspect-[5/4]"><Pad pad={k} className="size-full" /></div>
                </Opt>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[13px] font-semibold">底色</div>
            <div className="flex flex-wrap gap-2">
              {TONE_NAMES.map((t) => (
                <button key={t} type="button" onClick={() => set('tone', t)} aria-pressed={draft.cover.tone === t}
                  className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs', draft.cover.tone === t ? 'border-primary text-primary' : 'text-muted-foreground hover:border-foreground/30')}>
                  <span className="xc-swatch" data-tone={t} />{t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <CoverStyles pieceId={pieceId} draft={draft} running={running} readOnly={readOnly} beforeGenerate={beforeGenerate} />
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-2"><span className="text-[13px] font-semibold">图片页 · {draft.pages.length} 张</span><span className="text-xs text-muted-foreground">第一行是大字，换行后是小字</span></div>
        <ol className="grid gap-2">
          {draft.pages.map((p, i) => (
            <li key={i} className="xhs-page-row grid grid-cols-[52px_minmax(0,1fr)] items-start gap-2.5">
              <div className="relative overflow-hidden rounded-md shadow-paper">
                {i === 0 ? <CoverArt text={draft.cover_text} cover={draft.cover} pages={draft.pages} seed={draft.title} /> : <PageArt page={p} index={i} total={draft.pages.length} cover={draft.cover} />}
                <span className={cn('num absolute top-0.5 left-0.5 grid size-4 place-items-center rounded text-[10px] font-semibold', i === 0 ? 'bg-primary text-primary-foreground' : 'bg-background/90 text-muted-foreground')}>{i === 0 ? '封' : i + 1}</span>
              </div>
              {i === 0 ? (
                <p className="pt-1 text-xs leading-relaxed text-muted-foreground">封面的字就是上面的“封面大字”。</p>
              ) : (
                <div className="grid min-w-0 gap-1">
                  <Textarea aria-label={`第 ${i + 1} 张图上的字`} rows={2} value={p.text} onChange={(e) => setPage(i, { text: e.target.value })} className={cn('min-h-0 text-[13px]', /【待补/.test(p.text) && 'border-warn bg-warn-soft/40')} />
                  <div className="flex flex-wrap items-center gap-1">
                    <Choice className="h-7 w-[104px] text-xs" value={p.pad ?? null} onChange={(v) => setPage(i, { pad: v })} allowEmpty emptyLabel="垫图自动挑"
                      options={Object.entries(PAD_NAMES).map(([k, v]) => ({ value: k, label: v.split('：')[0].slice(0, 7) }))} />
                    <Button type="button" size="icon-xs" variant="ghost" aria-label="删掉这页" title="删掉这页" onClick={() => onChange({ pages: draft.pages.filter((_, k) => k !== i) })}><Trash2 /></Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
        <Button type="button" size="xs" variant="outline" className="mt-2 w-fit" onClick={() => onChange({ pages: [...draft.pages, { role: '内页', text: '' }] })}><Plus />加一页</Button>
      </div>
      <p className="rounded-lg bg-muted/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">可以在对话里放入图片，再选作封面。AI 生成的图会标明来源；没放图的内页保留实拍占位。</p>
    </fieldset>
  )
}
