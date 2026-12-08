// 写作页的对话：老板一句话 → 本机 Codex（只读知识库）写稿或给候选；写成的稿件存成新的一版，右边的稿件和预览跟着换。
// 消息里标清参考了哪些文件、写成了第几版；候选点“用这个”直接写进稿件；进行中能停、失败能重试。和小红书创作页的对话一个样子。归属：公众号写作模块。
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CircleCheck, Loader2, RotateCcw, Send, Square } from 'lucide-react'
import { api, useApi, useWrite } from '@/lib/api'
import { cn } from '@/lib/utils'
import { now } from '@/lib/clock'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { BASE, type ArticleDetail, type CodexStatus, type Field, type Message } from './api'

const FIELD: Record<Field, string> = { title: '标题', digest: '摘要', opening: '开头', angle: '切入角度' }
const kbName = (p: string) => p.split('/').pop()?.replace(/\.md$/, '') ?? p
const hm = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const took = (ms: number | null) => (ms == null ? '' : ms < 60_000 ? `${Math.round(ms / 1000)} 秒` : `${Math.floor(ms / 60_000)} 分 ${Math.round((ms % 60_000) / 1000)} 秒`)

function suggestions(hasDraft: boolean): string[] {
  return hasDraft
    ? ['再给 5 个标题', '开头换成一个具体场景', '正文再短一点', '去掉 AI 味', '写一句摘要', '给 3 个开头']
    : ['直接写一版完整稿', '先给 3 个切入角度', '先问我 2 个关键问题再写']
}

function useElapsed(since: string): number {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t) }, [])
  return Math.max(0, Math.round((now().getTime() - Date.parse(since)) / 1000))
}

function FileChip({ path }: { path: string }) {
  return <span title={path} className="inline-flex max-w-48 truncate rounded border bg-card px-1.5 py-0.5 text-[12px] text-muted-foreground">{kbName(path)}</span>
}

interface RunningProps { m: Message; onStop: () => void; slow: number; limit: number }
function Running({ m, onStop, slow, limit }: RunningProps) {
  const s = useElapsed(m.created_at)
  return (
    <div className="rounded-xl rounded-tl-sm border bg-background px-3.5 py-3">
      <div className="flex items-center gap-2 text-[13px]"><Loader2 className="size-4 animate-spin text-primary" /><span className="min-w-0 flex-1 truncate">{m.progress ?? '正在读资料…'}</span><span className="num text-xs text-muted-foreground">{s} 秒</span></div>
      {m.files_read.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{m.files_read.map((f) => <FileChip key={f} path={f} />)}</div>}
      <div className={cn('mt-2 flex items-center justify-between gap-2 text-[12px]', s > slow ? 'text-warn' : 'text-muted-foreground')}>
        <span>{s > slow ? `比平时慢，还在写（${limit} 秒还没写完才会停）` : '本机 Codex 在翻知识库，一篇长文一般一两分钟'}</span>
        <Button size="xs" variant="ghost" onClick={onStop}><Square className="size-3" />停止</Button>
      </div>
    </div>
  )
}

interface OptionsProps { m: Message; onAdopt: (i: number) => void; busy: boolean }
function Options({ m, onAdopt, busy }: OptionsProps) {
  const o = m.options!
  return (
    <div className="mt-2.5 overflow-hidden rounded-lg border bg-background">
      <div className="border-b bg-surface-2/70 px-3 py-1.5 text-xs text-muted-foreground">{FIELD[o.field] ?? '候选'} · {o.items.length} 个{o.chosen != null && <span className="ml-1 text-ok">已采用第 {o.chosen + 1} 个</span>}</div>
      <ol className="divide-y">
        {o.items.map((it, i) => (
          <li key={i} className={cn('flex items-start gap-2.5 px-3 py-2', o.chosen === i && 'bg-accent/50')}>
            <span className="num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-muted text-[12px] font-medium">{i + 1}</span>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-medium">{it.text}</div>{it.note && <div className="text-xs text-muted-foreground">{it.note}</div>}</div>
            {o.chosen === i ? <span className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 text-xs text-ok"><CircleCheck className="size-3.5" />在用</span>
              : <Button size="xs" variant="outline" disabled={busy} onClick={() => onAdopt(i)}>{o.field === 'angle' ? '按这个写' : '用这个'}</Button>}
          </li>
        ))}
      </ol>
    </div>
  )
}

interface AiMessageProps { m: Message; busy: boolean; slow: number; limit: number; onAdopt: (i: number) => void; onRetry: () => void; onStop: () => void; onShowDraft: () => void }
function AiMessage({ m, busy, slow, limit, onAdopt, onRetry, onStop, onShowDraft }: AiMessageProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm"><span className="font-heading text-sm">写</span></span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-[12px] text-muted-foreground">
          <span className="font-medium text-foreground">Codex</span>
          {m.status === 'done' && <span>本机 · 用时 {took(m.duration_ms)}</span>}
          <span className="num">{hm(m.created_at)}</span>
        </div>
        {m.status === 'running' ? <Running m={m} onStop={onStop} slow={slow} limit={limit} /> : (
          <div className={cn('rounded-xl rounded-tl-sm border bg-background px-3.5 py-2.5', m.status !== 'done' && 'border-danger/40')}>
            {m.text && <div className="text-[13.5px] leading-relaxed whitespace-pre-wrap">{m.text}</div>}
            {m.status !== 'done' && (
              <div className="mt-1.5 flex items-start gap-2 rounded-md bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" /><span className="min-w-0 flex-1">{m.status === 'stopped' ? '这一轮停掉了。' : `没写成：${m.error ?? ''}`}</span>
                <Button size="xs" variant="outline" onClick={onRetry} disabled={busy}><RotateCcw />重试</Button>
              </div>
            )}
            {m.status === 'done' && m.error && <p className="mt-1.5 text-xs text-warn">{m.error}</p>}
            {m.options && <Options m={m} onAdopt={onAdopt} busy={busy} />}
            {m.version != null && (
              <button type="button" onClick={onShowDraft} className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-ok-soft px-2.5 py-1 text-[12.5px] font-medium text-ok hover:brightness-95"><CircleCheck className="size-3.5" />写成第 {m.version} 版 · 看预览</button>
            )}
            {m.refs.length > 0 && <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground">参考了：{m.refs.map((f) => <FileChip key={f} path={f} />)}</div>}
            {m.files_read.length > 0 && (
              <div className="mt-1.5 text-[12px] text-muted-foreground">
                <button type="button" onClick={() => setOpen(!open)} className="hover:text-foreground">{open ? '收起' : `这一轮打开了 ${m.files_read.length} 个文件`}</button>
                {open && <div className="mt-1 flex flex-wrap gap-1">{m.files_read.map((f) => <FileChip key={f} path={f} />)}</div>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function UserMessage({ m }: { m: Message }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[86%]">
        <div className="mb-1 text-right text-[12px] text-muted-foreground"><span className="font-medium text-foreground">{m.author}</span> <span className="num">{hm(m.created_at)}</span></div>
        <div className="rounded-xl rounded-tr-sm bg-foreground px-3.5 py-2 text-[13.5px] leading-relaxed whitespace-pre-wrap text-background">{m.text}</div>
      </div>
    </div>
  )
}

export interface ChatPaneProps {
  data: ArticleDetail
  /** 发之前先把手上没保存的改动存掉，Codex 才看得到 */
  beforeSend: () => Promise<boolean>
  onShowDraft: () => void
  className?: string
}

export function ChatPane({ data, beforeSend, onShowDraft, className }: ChatPaneProps) {
  const id = data.article.id
  const [text, setText] = useState('')
  const { data: codex } = useApi<CodexStatus>(`${BASE}/codex`)
  const send = useWrite((t: string) => api.post<{ ai_id: string }>(`${BASE}/articles/${id}/messages`, { text: t }))
  const stop = useWrite((mid: string) => api.post(`${BASE}/messages/${mid}/stop`, {}))
  const retry = useWrite((mid: string) => api.post(`${BASE}/messages/${mid}/retry`, {}))
  const adopt = useWrite(({ mid, i }: { mid: string; i: number }) => api.post<{ version?: number; followup?: unknown }>(`${BASE}/messages/${mid}/adopt`, { index: i }),
    (r) => (r.version ? `已采用，存成第 ${r.version} 版` : r.followup ? '按这个角度写了，等一会儿' : '已采用，记在选题上'))
  const list = useRef<HTMLDivElement>(null)
  const msgs = data.messages
  const closed = data.article.status === '已发布' || data.article.status === '已放弃'
  const busy = data.running || send.isPending
  const off = closed || (!!codex && !codex.available)

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [msgs.length, data.running])

  const submit = async (t = text) => {
    const s = t.trim()
    if (!s || busy || off) return
    if (!(await beforeSend())) return
    send.mutate(s, { onSuccess: () => setText('') })
  }
  return (
    <section className={cn('flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-paper', className)} aria-label="和 Codex 一起写">
      <div ref={list} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-6">
        {msgs.length === 0 && (
          <div className="rounded-xl border border-dashed bg-surface-2/40 px-4 py-4 text-[13px] leading-relaxed text-muted-foreground">
            <div className="mb-1 font-medium text-foreground">和本机 Codex 一起写</div>
            说一句想怎么写，它按知识库里的账号定位和资料写一版完整稿，存成新的一版，右边马上能看排好的样子。
            只能看知识库、不能改、不能联网；不想用就直接在“稿件”里自己写。
          </div>
        )}
        {msgs.map((m) => m.role === 'user' ? <UserMessage key={m.id} m={m} /> : (
          <AiMessage key={m.id} m={m} busy={busy || adopt.isPending} slow={codex?.slow_s ?? 90} limit={codex?.timeout_s ?? 240}
            onAdopt={async (k) => { if (await beforeSend()) adopt.mutate({ mid: m.id, i: k }) }} onRetry={() => retry.mutate(m.id)} onStop={() => stop.mutate(m.id)} onShowDraft={onShowDraft} />
        ))}
      </div>
      {codex && !codex.available && <p role="status" className="px-4 py-2 text-xs text-warn">{codex.detail}</p>}
      {closed && <p role="status" className="px-4 py-2 text-xs text-muted-foreground">这篇{data.article.status}了，要接着写先点页头的“{data.article.status === '已发布' ? '撤回发布标记' : '恢复'}”。</p>}
      <div className="border-t bg-surface-2/40 px-3 pt-2.5 pb-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {suggestions(!!data.latest).map((s) => (
            <button key={s} type="button" disabled={busy || off} onClick={() => submit(s)} className="shrink-0 rounded-full border bg-card px-2.5 py-1 text-xs text-foreground/80 transition-colors hover:border-primary hover:text-primary disabled:opacity-50">{s}</button>
          ))}
        </div>
        <div className="rounded-xl border bg-card focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} disabled={off} aria-label="跟 Codex 说"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit() } }}
            placeholder={data.latest ? '告诉 Codex 想怎么改，比如：开头换成客户来店里的场景，第二部分再短一点' : '说一句想怎么写，比如：讲清楚小店为什么先别急着买 AI 工具'}
            className="max-h-40 min-h-[56px] resize-none border-0 bg-transparent text-[13.5px] shadow-none focus-visible:ring-0" />
          <div className="flex items-center gap-1 px-2 pb-2">
            <span className="ml-auto hidden text-[10px] text-muted-foreground sm:inline">Enter 发送 · Shift+Enter 换行</span>
            <Button size="sm" aria-label="发送" onClick={() => void submit()} disabled={busy || off || !text.trim()}>{send.isPending ? <Loader2 className="animate-spin" /> : <Send />}发送</Button>
          </div>
        </div>
      </div>
    </section>
  )
}
