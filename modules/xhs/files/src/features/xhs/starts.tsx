// 开写的起点：一句话、今天的选题、旧笔记翻新。今天页和创作开始页共用。归属：小红书内容模块。
// 2026-12-10：“从一款产品开始”（真实库里候选是写死的示例商品）、“从对标笔记开始”（没有录对标笔记的入口，永远是空的）先拿掉；
// 以前从这两处建的稿子照常显示（source、start.kind 的叫法都还认）。旧笔记：后台导入的只有标题、发布时间、类型和数据，没有正文，候选上照实说。
// 一句话入口只是入口：建好一篇、把这句话作为第一条消息发给 Codex，然后进创作页（对话只在创作页）。
import { useCallback, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowRight, CornerDownLeft, Lightbulb, Loader2, NotebookPen, Search } from 'lucide-react'
import { api, useApi, useWrite } from '@/lib/api'
import { md, thousands } from '@/lib/format'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { StatusBadge } from '@/components/status'
import { CoverArt } from './phone/Cover'
import { SOURCE_SHORT } from './lib'
import type { Piece, Starts } from './types'

type StartKind = 'topic' | 'note'
export const START_ITEMS: { kind: StartKind; label: string; desc: string; icon: typeof Lightbulb }[] = [
  { kind: 'topic', label: '从今天的选题', desc: '早上 Codex 出的 10 个', icon: Lightbulb },
  { kind: 'note', label: '从我的旧笔记翻新', desc: '收藏高的再写一版（正文要你补）', icon: NotebookPen },
]
/** 旧笔记只有标题和数据时，候选上和给 Codex 的话都照实说 */
export const NOTE_NO_BODY = '只有标题和数据，正文要你补一段或贴原文'

export function useStartParam() {
  const [sp, setSp] = useSearchParams()
  const open = useCallback((k: StartKind) => setSp((p) => { const n = new URLSearchParams(p); n.set('start', k); return n }), [setSp])
  const close = useCallback(() => setSp((p) => { const n = new URLSearchParams(p); n.delete('start'); return n }), [setSp])
  // 旧链接里的 ?start=tea / bench 这两个入口已经拿掉：当没写，不弹空窗
  const raw = sp.get('start')
  return { kind: START_ITEMS.some((s) => s.kind === raw) ? raw as StartKind : null, open, close }
}

/** 建一篇（或把选题推进到写稿中），可选地先发第一句话，然后进创作页 */
export function useBegin() {
  const nav = useNavigate()
  const go = useWrite(async (b: { piece?: Piece; create?: Record<string, unknown>; say?: string }) => {
    let id = b.piece?.id
    if (b.piece) await api.patch(`/m/xhs/pieces/${b.piece.id}`, { status: '写稿中', start: b.piece.start ?? { kind: '选题', ref: b.piece.id, label: `${md(b.piece.topic_date ?? '')} 早上的选题`, text: b.piece.reason ?? '' } })
    else id = (await api.post<Piece>('/m/xhs/pieces', { status: '写稿中', ...b.create })).id
    if (b.say) await api.post(`/m/xhs/pieces/${id}/messages`, { text: b.say })
    return id!
  })
  return { begin: (b: Parameters<typeof go.mutate>[0]) => go.mutate(b, { onSuccess: (id) => nav(`/content/studio/${id}`) }), pending: go.isPending }
}

/** 一句话开写 */
export function OneLine({ className, autoFocus }: { className?: string; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const { begin, pending } = useBegin()
  const st = useStartParam()
  const submit = () => {
    const t = text.trim()
    if (!t) { toast('先说一句想写什么'); return }
    begin({ create: { title: t.replace(/^(帮我)?写一篇/, '').slice(0, 30) || t.slice(0, 30), source: '自己想的', start: { kind: '一句话', label: '一句话开写', text: t } }, say: t })
  }
  return (
    <div className={className}>
      <div className="relative rounded-xl border bg-background shadow-[inset_0_1px_0_var(--border)] focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20">
        <Textarea autoFocus={autoFocus} value={text} onChange={(e) => setText(e.target.value)} rows={2}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }}
          placeholder="说一句就行，比如：第一次买的人最容易踩的三个坑" className="min-h-[68px] resize-none border-0 bg-transparent pr-28 text-[15px] shadow-none focus-visible:ring-0" />
        <Button className="absolute right-2.5 bottom-2.5" onClick={submit} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <ArrowRight />}开始</Button>
      </div>
      <div className="mt-1.5 flex items-center gap-1 text-[12px] text-muted-foreground"><CornerDownLeft className="size-3" />⌘ + 回车也能开始。进创作页后，本机 Codex 按小红书的写法翻资料，写第一版。</div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {START_ITEMS.map((s) => (
          <button key={s.kind} type="button" onClick={() => st.open(s.kind)}
            className="group flex min-w-0 items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:border-primary hover:bg-accent/40">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground"><s.icon className="size-4" /></span>
            <span className="min-w-0"><span className="block truncate text-[13px] font-medium group-hover:text-primary">{s.label}</span><span className="block truncate text-[12px] text-muted-foreground">{s.desc}</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Pick({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="flex w-full min-w-0 items-center gap-3 rounded-lg border bg-card p-2.5 text-left transition-colors hover:border-primary hover:bg-accent/30 disabled:opacity-60">{children}</button>
}

/** 选起点的弹窗（?start=topic|note） */
export function StartPicker() {
  const st = useStartParam()
  const { data } = useApi<Starts>(st.kind ? '/m/xhs/starts' : null)
  const { begin, pending } = useBegin()
  const [q, setQ] = useState('')
  const item = START_ITEMS.find((s) => s.kind === st.kind)
  const has = (s: string) => !q || s.includes(q)
  return (
    <Dialog open={!!st.kind} onOpenChange={(o) => { if (!o) { st.close(); setQ('') } }}>
      <DialogContent className="max-h-[84vh] overflow-y-auto sm:max-w-[620px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg">{item?.label}</DialogTitle>
          <DialogDescription>选一条就进创作页：左边和 AI 聊，右边是稿件和手机预览。</DialogDescription>
        </DialogHeader>
        <div className="relative"><Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜一下" className="pl-8" /></div>
        {!data ? <p className="py-8 text-center text-sm text-muted-foreground">读取中…</p> : (
          <div className="grid gap-2">
            {st.kind === 'topic' && data.topics.filter((t) => has(t.title)).map((t) => (
              <Pick key={t.id} disabled={pending} onClick={() => begin({ piece: t })}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><StatusBadge value={SOURCE_SHORT[t.source] ?? t.source} tone="primary" />{t.pillar_name ?? '不在支柱里'}</div>
                  <div className="mt-1 truncate text-sm font-medium">{t.title}</div>
                  <div className="line-clamp-1 text-xs text-muted-foreground">{t.reason}</div>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Pick>
            ))}
            {st.kind === 'note' && data.notes.filter((n) => has(n.title)).map((n) => (
              <Pick key={n.id} disabled={pending} onClick={() => begin({ create: { title: `${n.title}（翻新）`.slice(0, 40), source: '旧笔记翻新', reason: `翻新 ${md(n.date)} 发的「${n.title}」：自然收藏 ${n.saves}`, start: { kind: '旧笔记', ref: n.piece_id, label: n.title, text: `原来那篇《${n.title}》${md(n.date)} 发，自然阅读 ${n.reads}、收藏 ${n.saves}。${n.has_body ? '' : '工作台里只有这篇的标题和数据，没有原文正文：要先补一段要点或贴原文，不照标题猜原文写了什么。'}换个角度再写一版，别和原文重复。` } } })}>
                <div className="w-12 shrink-0 overflow-hidden rounded-md">{n.cover && <CoverArt text={n.cover_text ?? n.title} cover={n.cover} pages={n.pages} seed={n.title} />}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{n.title}</div>
                  <div className="num text-xs text-muted-foreground">{md(n.date)}{n.pillar_name ? ` · ${n.pillar_name}` : ''} · 自然阅读 {thousands(n.reads)} · 收藏 {thousands(n.saves)}</div>
                  {!n.has_body && <div className="text-xs text-warn">{NOTE_NO_BODY}</div>}
                </div>
              </Pick>
            ))}
            {st.kind === 'topic' && !data.topics.length && <p className="py-6 text-center text-sm text-muted-foreground">这两天还没有选题。可以直接在上面说一句开写。</p>}
            {st.kind === 'note' && !data.notes.length && <p className="py-6 text-center text-sm text-muted-foreground">还没有带数据的已发笔记。到“导入数据”导一份笔记数据表就有了。</p>}
            {st.kind === 'note' && <p className="text-center text-[12px] text-muted-foreground">按自然收藏排，前 12 篇</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

