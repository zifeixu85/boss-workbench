import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { History } from 'lucide-react'
import type { Overview } from '@/lib/types'
import { ago } from '@/lib/format'
import { StatusBadge } from './status'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog'
import { cn } from '@/lib/utils'

/** 卡片和顶栏弹层共用三段布局；只有中间列表能缩小和滚动。 */
export function RecentChangesCard({ changes, className, onNavigate, previewLimit = 6 }: { previewLimit?: number | null; changes: Overview['changes']; className?: string; onNavigate?: () => void }) {
  const [sp] = useSearchParams()
  const moreRef = useRef<HTMLButtonElement>(null)
  const [allOpen, setAllOpen] = useState(false)
  const shown = previewLimit === null ? changes : changes.slice(0, previewLimit)
  const left = changes.length - shown.length
  return <section data-slot="recent-changes" data-home-card={previewLimit === null ? undefined : ''} aria-label="最近改动" className={cn('flex max-h-112 min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-paper', className)}>
    <header className="shrink-0 border-b px-4 py-3">
      <h2 className="text-[15px] font-semibold">最近改动</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">网页、Codex、定时任务改的都记在这里</p>
    </header>
    <div data-slot="changes-list" tabIndex={0} aria-label="改动记录" className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-2">
      {changes.length ? <ol className="grid gap-1">{shown.map((c) => <li key={c.id} className="flex min-w-0 items-start gap-2 px-2 py-1.5 text-[13px]">
        <StatusBadge value={c.actor} tone={c.actor === 'Codex' ? 'info' : c.actor === '导入' ? 'primary' : 'neutral'} />
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{c.summary}</span>
        <time dateTime={c.at} className="shrink-0 whitespace-nowrap text-right text-xs text-muted-foreground tabular-nums">{ago(c.at)}</time>
      </li>)}</ol> : <p className="px-2 py-5 text-sm text-muted-foreground">还没有改动。网页或 Codex 改了什么都会记在这里。</p>}
    </div>
    <footer className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">
      {left > 0 && <Button ref={moreRef} variant="link" size="sm" className="h-auto max-w-full whitespace-normal px-0 pb-2" onClick={() => setAllOpen(true)}>还有 {left} 条 · 看本次全部记录 →</Button>}
      <div><Link to={`/settings${sp.get('embed') === '1' ? '?embed=1' : ''}`} onClick={onNavigate} className="hover:text-primary">数据放在哪 →</Link></div></footer>
    {previewLimit !== null && <Dialog open={allOpen} onOpenChange={setAllOpen}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); moreRef.current?.focus() }} className="max-h-[calc(100dvh-2rem)] overflow-hidden sm:max-w-2xl">
        <DialogHeader><DialogTitle>本次读取的改动记录</DialogTitle><DialogDescription>共 {changes.length} 条，仅包含首页接口本次返回的记录，不代表全部历史。</DialogDescription></DialogHeader>
        <RecentChangesCard changes={changes} previewLimit={null} onNavigate={() => { setAllOpen(false); onNavigate?.() }} className="max-h-[calc(100dvh-12rem)]" />
      </DialogContent>
    </Dialog>}
  </section>
}

export function RecentChangesButton({ changes }: { changes?: Overview['changes'] }) {
  const [open, setOpen] = useState(false)
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label="最近改动" title="最近改动" disabled={!changes}><History /></Button></PopoverTrigger>
    <PopoverContent align="end" className="w-96 gap-0 overflow-hidden rounded-xl p-0">
      <RecentChangesCard changes={changes ?? []} onNavigate={() => setOpen(false)} className="max-h-[min(32rem,calc(100dvh-2rem),var(--radix-popover-content-available-height))] border-0 shadow-none" />
    </PopoverContent>
  </Popover>
}
