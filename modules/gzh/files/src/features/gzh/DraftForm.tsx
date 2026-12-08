// 写作页左边：标题、摘要、作者、封面（2.35:1）、正文（Markdown）。整篇式编辑：改完点“保存”或 ⌘+回车存成新的一版。
// 图片：上传进工作台（公众号素材/），封面填 asset:编号，正文插在光标处。归属：公众号写作模块。
import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { FormField, TextInput, TextArea } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { api, useWrite } from '@/lib/api'
import { assetUrl } from '@shared/gzh/render.ts'
import { LIMITS, COVER_RATIO, type Draft } from '@shared/gzh/draft.ts'
import { BASE } from './api'

const len = (s: string) => [...s].length
const readFile = (f: File) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(f) })

export function DraftForm({ id, draft, onChange, errors, generated, onSave }: {
  id: string; draft: Draft; onChange: (d: Draft) => void; errors: Partial<Record<keyof Draft, string>>; generated: string[]; onSave: () => void
}) {
  const body = useRef<HTMLTextAreaElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const bodyInput = useRef<HTMLInputElement>(null)
  const [aiMade, setAiMade] = useState(false)
  const upload = useWrite((f: File) => readFile(f).then((data) => api.post<{ ref: string }>(`${BASE}/articles/${id}/assets`, { name: f.name, data, origin: aiMade ? '生成' : '实拍' })))
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch })
  const pick = (where: 'cover' | 'body') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    upload.mutate(f, {
      onSuccess: (r) => {
        if (where === 'cover') { set({ cover: r.ref }); return }
        const el = body.current
        const at = el ? el.selectionStart : draft.body.length
        const snippet = `\n\n![](${r.ref})\n\n`
        set({ body: draft.body.slice(0, at) + snippet + draft.body.slice(at) })
      },
    })
  }
  const keys = (e: React.KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); onSave() } }
  const coverSrc = draft.cover ? assetUrl(draft.cover) : null
  const coverAi = draft.cover.startsWith('asset:') && generated.includes(draft.cover.slice(6))

  return (
    <div className="grid gap-4" onKeyDown={keys}>
      <FormField label="标题" error={errors.title} hint={`${len(draft.title)} / ${LIMITS.title}`}>
        <TextInput value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="公众号标题" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <FormField label="摘要" error={errors.digest} hint={`${len(draft.digest)} / ${LIMITS.digest}，空着后台自动取开头`}>
          <TextArea value={draft.digest} onChange={(e) => set({ digest: e.target.value })} rows={2} />
        </FormField>
        <FormField label="作者" error={errors.author} hint={`${LIMITS.author} 字以内`}>
          <TextInput value={draft.author} onChange={(e) => set({ author: e.target.value })} />
        </FormField>
      </div>
      <FormField label="封面" error={errors.cover} hint={`比例 ${COVER_RATIO}:1；去后台还要单独设一次封面`}>
        <div className="flex flex-wrap items-center gap-3">
          {coverSrc ? (
            <div className="relative w-56 overflow-hidden rounded-md border bg-muted" style={{ aspectRatio: `${COVER_RATIO}` }}>
              <img src={coverSrc} alt="封面" className="size-full object-cover" referrerPolicy="no-referrer" />
              {coverAi && <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1 text-[11px] text-muted-foreground">AI 生成</span>}
            </div>
          ) : <div className="grid w-56 place-items-center rounded-md border border-dashed text-xs text-muted-foreground" style={{ aspectRatio: `${COVER_RATIO}` }}>还没有封面</div>}
          <div className="flex flex-col gap-2">
            <Button type="button" size="sm" variant="outline" disabled={upload.isPending} onClick={() => coverInput.current?.click()}><ImagePlus />{draft.cover ? '换一张' : '上传封面'}</Button>
            {draft.cover && <Button type="button" size="sm" variant="ghost" onClick={() => set({ cover: '' })}><X />去掉</Button>}
          </div>
        </div>
      </FormField>
      <FormField label="正文" error={errors.body} hint="Markdown：## 小标题、**加粗**、==重点==、> 引用、- 列表、| 表格 |；外部链接只留文字">
        <TextArea ref={body} value={draft.body} onChange={(e) => set({ body: e.target.value })} rows={22} className="min-h-[24rem] font-mono text-[13px] leading-relaxed" placeholder={'开头一段……\n\n## 第一部分\n\n……'} />
      </FormField>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="outline" disabled={upload.isPending} onClick={() => bodyInput.current?.click()}><ImagePlus />在光标处插图</Button>
        <div className="flex items-center gap-2">
          <Checkbox id="gzh-ai-made" checked={aiMade} onCheckedChange={(v) => setAiMade(v === true)} />
          <Label htmlFor="gzh-ai-made" className="text-xs font-normal text-muted-foreground">要上传的图是 AI 生成的（页面上会标出来）</Label>
        </div>
      </div>
      <input ref={coverInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={pick('cover')} />
      <input ref={bodyInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={pick('body')} />
    </div>
  )
}
