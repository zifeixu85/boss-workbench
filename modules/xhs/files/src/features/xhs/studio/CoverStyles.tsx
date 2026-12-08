// 封面页签里的“内置风格”：选一种风格 → 本机 Codex 照着样张整张出封面（字画进图里，有艺术字效果）。归属：小红书内容模块。
// 方案 A（A梦 2026-12-08 定）：20 种都留、推荐的在前；大字默认用这篇的封面大字（没有就用标题）；带人物 / 实物的风格能上传照片；能加一段补充要求。
// 出图要 1—2 分钟，进度在左边对话里，出好自动存一版、封面换上；不满意在对话里点“重试”。
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { COVER_EXTRA_MAX, COVER_PHOTO_MAX, COVER_TEXT_MAX, coverSampleUrl } from '@shared/xhs-cover-styles'
import { uploadCoverPhoto, useCoverStyles, useGenerateCover } from '../api'
import type { CoverStyleItem, Draft } from '../types'

type Props = { pieceId: string; draft: Draft; running: boolean; readOnly: boolean; beforeGenerate: () => Promise<void> }

const count = (s: string) => [...s].length

function Thumb({ s, on, current, onPick }: { s: CoverStyleItem; on: boolean; current: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} title={`${s.name}：适合${s.fit}`} disabled={!s.sample}
      className={cn('group relative min-w-0 overflow-hidden rounded-lg border-2 bg-background text-left transition-[border-color,transform] focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40',
        on ? 'border-primary' : 'border-transparent hover:-translate-y-0.5 hover:border-border')}>
      <img src={coverSampleUrl(s.id)} alt={`${s.name}样张`} loading="lazy" width={150} height={200} className="aspect-[3/4] w-full object-cover" />
      {s.pick && <span className="absolute top-1 left-1 rounded bg-primary px-1 py-px text-[10px] font-medium text-primary-foreground">推荐</span>}
      {current && <span className="absolute top-1 right-1 rounded bg-black/60 px-1 py-px text-[10px] text-white">在用</span>}
      <div className={cn('truncate px-1.5 py-1 text-[12px]', on ? 'font-medium text-primary' : 'text-muted-foreground')}>{s.name}</div>
    </button>
  )
}

export function CoverStyles({ pieceId, draft, running, readOnly, beforeGenerate }: Props) {
  const { data: styles } = useCoverStyles()
  const generate = useGenerateCover()
  const qc = useQueryClient()
  const [pick, setPick] = useState<string | null>(draft.cover.style ?? null)
  const defaultText = (draft.cover_text || draft.title).replace(/｜/g, ' ').trim()
  const [text, setText] = useState(defaultText)
  const touched = useRef(false)
  const [extra, setExtra] = useState('')
  const [photos, setPhotos] = useState<{ id: string; url: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  // 稿件的封面大字变了（AI 改稿、采用候选），没手动改过这里就跟着变
  useEffect(() => { if (!touched.current) setText(defaultText) }, [defaultText])
  // 预览用的本地地址：离开页面时收掉
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const style = styles?.find((s) => s.id === pick) ?? null
  const picks = styles?.filter((s) => s.pick) ?? []
  const more = styles?.filter((s) => !s.pick) ?? []
  const tooLong = count(text) > COVER_TEXT_MAX
  const busy = running || generate.isPending || uploading

  const choose = (id: string) => {
    setPick(id)
    const next = styles?.find((s) => s.id === id)
    if (next && !next.photo && photos.length) setPhotos([])
  }
  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    const room = COVER_PHOTO_MAX - photos.length
    if (room <= 0) { toast.error(`照片最多 ${COVER_PHOTO_MAX} 张`); return }
    setUploading(true)
    try {
      const added: { id: string; url: string }[] = []
      for (const f of [...files].slice(0, room)) {
        const url = URL.createObjectURL(f)
        urls.current.push(url)
        added.push({ id: await uploadCoverPhoto(pieceId, f), url })
      }
      setPhotos((cur) => [...cur, ...added])
    } catch (e) { toast.error((e as Error).message) } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }
  const go = async () => {
    if (!style) return
    try {
      await beforeGenerate()
      await generate.mutateAsync({ id: pieceId, style: style.id, text: text.trim(), extra: extra.trim(), photos: photos.map((p) => p.id) })
      void qc.invalidateQueries({ queryKey: [`/m/xhs/pieces/${pieceId}/studio`] })
    } catch { /* 出错 useWrite 已经提示 */ }
  }

  return (
    <section aria-labelledby="xhs-cover-styles" className="grid gap-4 rounded-xl border bg-surface-2/40 p-4">
      <div>
        <h3 id="xhs-cover-styles" className="flex items-center gap-1.5 text-[14px] font-semibold"><Sparkles className="size-4 text-primary" />内置风格 · 整张出封面</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">选一种风格，本机 Codex 照着样张把整张封面画出来，字也画进图里（艺术字效果）。每张 1—2 分钟，出好自动存一版、换上封面，标“AI 生成”；不满意在对话里点“重试”。</p>
      </div>
      {!styles ? <div className="h-40 animate-pulse rounded-lg bg-muted" /> : (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
            {picks.map((s) => <Thumb key={s.id} s={s} on={pick === s.id} current={draft.cover.template === 'a_image' && draft.cover.style === s.id} onPick={() => choose(s.id)} />)}
          </div>
          <details className="group">
            <summary className="cursor-pointer text-[13px] text-muted-foreground hover:text-foreground">更多风格（{more.length} 种）</summary>
            <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
              {more.map((s) => <Thumb key={s.id} s={s} on={pick === s.id} current={draft.cover.template === 'a_image' && draft.cover.style === s.id} onPick={() => choose(s.id)} />)}
            </div>
          </details>
        </>
      )}
      {style && (
        <fieldset disabled={readOnly} className="grid gap-3 rounded-lg border bg-background p-3.5">
          <div className="text-[13px]"><span className="font-semibold">{style.name}</span><span className="text-muted-foreground"> · 适合{style.fit}</span></div>
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor="xhs-cover-text" className="text-[13px] font-medium">封面大字</label>
              <span className={cn('num text-xs', tooLong ? 'text-danger' : 'text-muted-foreground')}>{count(text)}/{COVER_TEXT_MAX}</span>
            </div>
            <Input id="xhs-cover-text" value={text} onChange={(e) => { touched.current = true; setText(e.target.value) }} placeholder={draft.title} />
            <p className="text-xs text-muted-foreground">默认用这篇的封面大字；版式里其余的小字从标题和内页要点里摘。字越少越不容易画错。</p>
          </div>
          {style.photo && (
            <div className="grid gap-1.5">
              <span className="text-[13px] font-medium">放自己的照片 <span className="font-normal text-muted-foreground">（可选：{style.photo}，最多 {COVER_PHOTO_MAX} 张）</span></span>
              <div className="flex flex-wrap gap-2">
                {photos.map((p) => (
                  <div key={p.id} className="relative size-16 overflow-hidden rounded-md border">
                    <img src={p.url} alt="要垫进去的照片" className="size-full object-cover" />
                    <button type="button" onClick={() => setPhotos((cur) => cur.filter((x) => x.id !== p.id))} aria-label="去掉这张照片" className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white"><X className="size-3" /></button>
                  </div>
                ))}
                {photos.length < COVER_PHOTO_MAX && (
                  <button type="button" onClick={() => fileInput.current?.click()} disabled={uploading}
                    className="flex size-16 flex-col items-center justify-center gap-0.5 rounded-md border border-dashed text-[11px] text-muted-foreground hover:border-primary hover:text-primary">
                    {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{uploading ? '在传' : '加照片'}
                  </button>
                )}
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => void addPhotos(e.target.files)} />
              </div>
              {style.person && !photos.length && <p className="text-xs text-muted-foreground">不放照片就画一位虚构的人，会换一张和样张不同的脸。</p>}
            </div>
          )}
          <div className="grid gap-1.5">
            <label htmlFor="xhs-cover-extra" className="text-[13px] font-medium">补充要求 <span className="font-normal text-muted-foreground">（可选）</span></label>
            <Textarea id="xhs-cover-extra" rows={2} maxLength={COVER_EXTRA_MAX} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="比如：主色换成墨绿；画面里放一只白瓷盖碗；人物穿浅色棉麻" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void go()} disabled={busy || readOnly || !text.trim() || tooLong}>
              {generate.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}照这个风格出封面
            </Button>
            {running && <span className="text-xs text-muted-foreground">左边这一轮跑完才能再出</span>}
          </div>
        </fieldset>
      )}
    </section>
  )
}
