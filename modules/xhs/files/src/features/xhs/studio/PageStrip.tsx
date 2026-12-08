// 封面页签下面那一排缩略图（A梦 2026-12-08）：第一格固定是封面（不能拖走），后面是图片页；点一格在上面大图里看，拖动排序，最后一格上传图片（可多选）。归属：小红书内容模块。
import { useRef, useState, type DragEvent } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CoverArt, PageArt } from '../phone/Cover'
import type { Draft } from '../types'

export const PAGE_MAX = 18

type Props = {
  draft: Draft; sel: number; onSelect: (i: number) => void; onMove: (from: number, to: number) => void
  onUpload: (files: FileList) => void; uploading: boolean; readOnly: boolean
}

export function PageStrip({ draft, sel, onSelect, onMove, onUpload, uploading, readOnly }: Props) {
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const pages = draft.pages
  const total = Math.max(pages.length, 1)
  const full = pages.length >= PAGE_MAX
  const end = () => { setDrag(null); setOver(null) }
  const dropOn = (e: DragEvent, i: number) => {
    e.preventDefault()
    if (drag !== null && drag !== i) onMove(drag, i)
    end()
  }
  const cell = 'relative w-[68px] shrink-0 overflow-hidden rounded-md border-2 bg-background transition-[border-color,opacity,transform]'
  return (
    <div>
      <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="图片顺序：第一张是封面">
        <li>
          <button type="button" onClick={() => onSelect(0)} aria-pressed={sel === 0} title="封面固定在第一张"
            className={cn(cell, sel === 0 ? 'border-primary' : 'border-transparent hover:border-border')}>
            <CoverArt text={draft.cover_text} cover={draft.cover} pages={pages} seed={draft.title} />
            <span className="absolute top-0.5 left-0.5 rounded bg-primary px-1 text-[10px] font-semibold text-primary-foreground">封面</span>
          </button>
        </li>
        {pages.slice(1).map((p, k) => {
          const i = k + 1
          return (
            <li key={`${i}-${p.pad ?? p.text}`} draggable={!readOnly}
              onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = 'move' }}
              onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i) } }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => dropOn(e, i)} onDragEnd={end}
              className={cn(!readOnly && 'cursor-grab active:cursor-grabbing', drag === i && 'opacity-40')}>
              <button type="button" onClick={() => onSelect(i)} aria-pressed={sel === i} aria-label={`第 ${i + 1} 张`}
                className={cn(cell, sel === i ? 'border-primary' : 'border-transparent hover:border-border', over === i && drag !== i && '-translate-y-1 border-dashed border-primary')}>
                <PageArt page={p} index={i} total={total} cover={draft.cover} />
                <span className="num absolute top-0.5 left-0.5 grid size-4 place-items-center rounded bg-background/90 text-[10px] font-semibold text-muted-foreground">{i + 1}</span>
              </button>
            </li>
          )
        })}
        {!readOnly && !full && (
          <li>
            <button type="button" onClick={() => input.current?.click()} disabled={uploading}
              className="flex aspect-[3/4] w-[68px] flex-col items-center justify-center gap-1 rounded-md border border-dashed text-[11px] text-muted-foreground hover:border-primary hover:text-primary">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{uploading ? '在传' : '上传图片'}
            </button>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden
              onChange={(e) => { if (e.target.files?.length) onUpload(e.target.files); e.target.value = '' }} />
          </li>
        )}
      </ol>
      <p className="mt-1.5 text-xs text-muted-foreground">{pages.length} / {PAGE_MAX} 张 · 点一张在上面看，拖动换顺序；封面固定在第一张</p>
    </div>
  )
}
