// 封面页签（A梦 2026-12-08 定）：这里只出封面，图片页让用户自己上传、能调顺序。
// 左上是固定的大图（默认看封面，下面缩略图点哪张看哪张），下面一排缩略图：封面固定第一张，图片页拖动排序、上传可多选；
// 右边选中封面时是内置风格整张出封面（CoverStyles），选中图片页时是这一页的换图、前后挪、删掉。也可以在左边对话里让 AI 生成图片页。归属：小红书内容模块。
import { useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { CoverArt, PageArt } from '../phone/Cover'
import { uploadPageImage } from '../api'
import type { Draft, DraftPage } from '../types'
import { CoverStyles } from './CoverStyles'
import { PAGE_MAX, PageStrip } from './PageStrip'

type CoverTabProps = { draft: Draft; onChange: (p: Partial<Draft>) => void; readOnly: boolean; pieceId: string; running: boolean; beforeGenerate: () => Promise<void> }

const isImage = (pad?: string | null) => !!pad && /^a_(img|gen)_[0-9a-z]{8}$/.test(pad)

export function CoverTab({ draft, onChange, readOnly, pieceId, running, beforeGenerate }: CoverTabProps) {
  const [sel, setSel] = useState(0)
  const [uploading, setUploading] = useState(false)
  const pages = draft.pages
  const cur = sel > 0 ? pages[sel] : undefined
  const at = cur ? sel : 0
  const whole = draft.cover.template === 'a_image'
  // 没有封面那一格的旧稿（pages 为空）先补上，图片页从第 2 张起
  const base = (): DraftPage[] => (pages.length ? pages : [{ role: '封面', text: draft.cover_text || draft.title }])
  const setPage = (i: number, patch: Partial<DraftPage>) => onChange({ pages: pages.map((p, k) => (k === i ? { ...p, ...patch } : p)) })

  const move = (from: number, to: number) => {
    if (from < 1 || to < 1 || from >= pages.length || to >= pages.length || from === to) return
    const next = [...pages]
    const [it] = next.splice(from, 1)
    next.splice(to, 0, it)
    onChange({ pages: next })
    setSel(to)
  }
  const remove = (i: number) => { onChange({ pages: pages.filter((_, k) => k !== i) }); setSel(Math.min(i, pages.length - 2)) }
  const upload = async (files: FileList, replace?: number) => {
    const list = base()
    const room = replace ? 1 : PAGE_MAX - list.length
    if (room <= 0) { toast.error(`一篇最多 ${PAGE_MAX} 张图`); return }
    setUploading(true)
    try {
      const ids: string[] = []
      for (const f of [...files].slice(0, room)) ids.push(await uploadPageImage(pieceId, f))
      if (replace) {
        onChange({ pages: list.map((p, k) => (k === replace ? { ...p, pad: ids[0] } : p)) })
      } else {
        onChange({ pages: [...list, ...ids.map((id): DraftPage => ({ role: '内页', text: '', pad: id }))] })
        setSel(list.length)
      }
      if (files.length > room) toast.message(`一篇最多 ${PAGE_MAX} 张，多出来的 ${files.length - room} 张没放`)
    } catch (e) { toast.error((e as Error).message) } finally { setUploading(false) }
  }

  return (
    <fieldset disabled={readOnly} className="xhs-cover-tab grid min-w-0 grid-cols-1 gap-6 px-5 py-5 disabled:opacity-70">
      <div className="xhs-cover-layout grid items-start gap-6">
        <div className="xhs-cover-stage grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <div className="w-full min-w-0 overflow-hidden rounded-xl shadow-float">
            {cur ? <PageArt page={cur} index={at} total={pages.length} cover={draft.cover} /> : <CoverArt text={draft.cover_text} cover={draft.cover} pages={pages} seed={draft.title} />}
          </div>
          <p className="text-center text-[12px] text-muted-foreground">
            {cur ? `第 ${at + 1} 张 · ${isImage(cur.pad) ? '上传的图' : '还没放图，先示意'}` : whole ? '封面 · 照内置风格整张出的，改字要重新出一张' : '封面 · 还没出，先按默认版式示意'}
          </p>
          <PageStrip draft={draft} sel={at} onSelect={setSel} onMove={move} onUpload={(f) => void upload(f)} uploading={uploading} readOnly={readOnly} />
        </div>
        {cur ? (
          <section aria-label={`第 ${at + 1} 张图片页`} className="grid gap-3 rounded-xl border bg-surface-2/40 p-4">
            <h3 className="text-[14px] font-semibold">第 {at + 1} 张 · 图片页</h3>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex">
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={uploading || readOnly}
                  onChange={(e) => { if (e.target.files?.length) void upload(e.target.files, at); e.target.value = '' }} />
                <span className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 text-[13px] hover:border-primary hover:text-primary">
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{isImage(cur.pad) ? '换一张图' : '上传这张图'}
                </span>
              </label>
              <Button type="button" size="sm" variant="outline" disabled={at <= 1} onClick={() => move(at, at - 1)}><ArrowLeft />往前挪</Button>
              <Button type="button" size="sm" variant="outline" disabled={at >= pages.length - 1} onClick={() => move(at, at + 1)}><ArrowRight />往后挪</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => remove(at)}><Trash2 />删掉这张</Button>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="xhs-page-note" className="text-[13px] font-medium">这张图讲什么 <span className="font-normal text-muted-foreground">（备注，不印在图上；没放图时先示意）</span></label>
              <Textarea id="xhs-page-note" rows={2} value={cur.text} onChange={(e) => setPage(at, { text: e.target.value })} className="text-[13px]" />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">想让 AI 帮忙生成图片页，在左边对话里说“给第 {at + 1} 张生成一张图”，生成的图会标“AI 生成”。</p>
          </section>
        ) : (
          <CoverStyles pieceId={pieceId} draft={draft} running={running} readOnly={readOnly} beforeGenerate={beforeGenerate} />
        )}
      </div>
    </fieldset>
  )
}
