// 按人看：在跟的大客户，每家现在该谁动。该我动的、该团队里谁动的、在等对方的各一栏；每家一行：聊到哪、下一步、哪天前。
// 点“改”改负责人、标在等谁（都要写原因，留在这家的改动记录里）。数据来自模块自己的接口 /api/m/accounts/stuck。
import { useState } from 'react'
import { Hourglass, UserRound, UsersRound } from 'lucide-react'
import { api, useApi, useWrite } from '@/lib/api'
import { relDay, shortDate } from '@/lib/format'
import { useOverlay } from '@/app/overlay'
import { Panel } from '@/components/page'
import { StatusBadge } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Failed } from '@/components/chart-kit'
import { FormDialog } from '@/features/forms/FormDialog'
import { FormField, TextArea, TextInput } from '@/components/form'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

type StuckTodo = { id: string; title: string; due: string | null; owner: string | null; left: number | null }
type StuckClient = {
  id: string; name: string; label: string | null; stage: string; contact_name: string | null; owner: string; waiting_on: string | null
  next_follow: string | null; next_step: string | null; overdue: number | null
  last: { date: string; summary: string } | null; promise: { text: string; due: string; left: number } | null; todos: StuckTodo[]
}
type StuckGroup = { who: string; kind: '我' | '团队' | '对方'; clients: StuckClient[] }
type Stuck = { day: string; boss: string; total: number; groups: StuckGroup[] }
type WaitKind = 'none' | 'them' | 'team'

const ICON = { 我: UserRound, 团队: UsersRound, 对方: Hourglass } as const
const dueText = (left: number) => (left < 0 ? `过了 ${-left} 天` : left === 0 ? '今天到期' : `${left} 天后到期`)

/** 改负责人、标在等谁 */
function WhoDialog({ c, boss, onClose }: { c: StuckClient; boss: string; onClose: () => void }) {
  const [owner, setOwner] = useState(c.owner === boss ? '' : c.owner)
  const [kind, setKind] = useState<WaitKind>(!c.waiting_on ? 'none' : c.waiting_on === '对方' ? 'them' : 'team')
  const [who, setWho] = useState(c.waiting_on && c.waiting_on !== '对方' ? c.waiting_on : '')
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<Record<string, string>>({})
  const w = useWrite((b: Record<string, unknown>) => api.patch(`/m/accounts/who/${c.id}`, b), `${c.name}：已改`)
  const submit = () => {
    const waiting = kind === 'none' ? '' : kind === 'them' ? '对方' : who.trim()
    const b: Record<string, unknown> = { reason: reason.trim() }
    if ((owner.trim() || boss) !== c.owner) b.owner = owner.trim()
    if (waiting !== (c.waiting_on ?? '')) b.waiting_on = waiting || 'none'
    const e: Record<string, string> = {}
    if (kind === 'team' && !who.trim()) e.who = '写团队里那个人的名字'
    if (b.owner === undefined && b.waiting_on === undefined) e.reason = '负责人和在等谁都没变'
    else if (reason.trim().length < 2) e.reason = '写一句为什么改，比如“效果图交给小艾了，周五前出”'
    setErr(e)
    if (Object.keys(e).length) return
    w.mutate(b, { onSuccess: onClose })
  }
  return (
    <FormDialog open onClose={onClose} title={`该谁动：${c.name}`} submitText="保存" submitting={w.isPending} onSubmit={submit}
      desc="负责人是这家归谁跟；在等谁是现在卡在哪一边。改动会留下新旧值、原因和时间。">
      <FormField label="负责人" hint={`空着就是${boss}自己`}><TextInput value={owner} onChange={(e) => setOwner(e.target.value)} placeholder={boss} maxLength={20} /></FormField>
      <FormField label="现在在等谁" error={err.who}>
        <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => v && setKind(v as WaitKind)} className="flex-wrap justify-start">
          <ToggleGroupItem value="none" className="px-3">没在等，该负责人动</ToggleGroupItem>
          <ToggleGroupItem value="them" className="px-3">等对方回</ToggleGroupItem>
          <ToggleGroupItem value="team" className="px-3">等团队里的人</ToggleGroupItem>
        </ToggleGroup>
        {kind === 'team' && <TextInput className="mt-2" value={who} onChange={(e) => setWho(e.target.value)} placeholder="名字，比如 小艾" maxLength={20} />}
      </FormField>
      <FormField label="为什么改" error={err.reason}><TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：报价单 12/8 发过去了，等对方回" /></FormField>
    </FormDialog>
  )
}

export function ByPerson() {
  const ov = useOverlay()
  const { data, error, refetch } = useApi<Stuck>('/m/accounts/stuck')
  const [edit, setEdit] = useState<StuckClient | null>(null)
  if (error) return <Failed message={error.message} onRetry={() => refetch()} />
  if (!data) return <Skeleton className="h-80" />
  if (!data.total) return <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">还没有标成大客户的联系人。在 Codex 里说“把某某标成大客户”，这里就会按人列出该谁动。</p>
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-3">
        {data.groups.map((g) => {
          const Icon = ICON[g.kind]
          return (
            <Panel key={g.who} title={<span className="flex items-center gap-1.5"><Icon className="size-4 text-muted-foreground" />{g.kind === '对方' ? '在等对方回' : `该${g.who}动`}</span>} desc={`${g.clients.length} 家`} bodyClass="p-2">
              {g.clients.map((c) => (
                <div key={c.id} className="rounded-lg px-3 py-2.5 hover:bg-muted/60">
                  <div className="flex items-center gap-2">
                    <button className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-primary" onClick={() => ov.openDetail('client', c.id)}>{c.name}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{c.contact_name}</span></button>
                    <StatusBadge value={c.stage} />
                    <Button size="xs" variant="ghost" onClick={() => setEdit(c)}>改</Button>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.next_step ? `下一步：${c.next_step}` : c.last ? `上次 ${shortDate(c.last.date)}：${c.last.summary}` : '还没有往来记录'}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {c.next_follow ? <StatusBadge value={(c.overdue ?? 0) > 0 ? `约的日子过了 ${c.overdue} 天` : c.overdue === 0 ? '今天跟进' : `${relDay(c.next_follow)}跟进`} tone={(c.overdue ?? -1) > 0 ? 'danger' : c.overdue === 0 ? 'warn' : 'neutral'} /> : <StatusBadge value="没约日子" tone="neutral" />}
                    {c.promise && <StatusBadge value={`答应的事${dueText(c.promise.left)}`} tone={c.promise.left <= 0 ? 'danger' : c.promise.left <= 2 ? 'warn' : 'neutral'} />}
                    {c.owner !== data.boss && g.kind !== '团队' && <span>负责人 {c.owner}</span>}
                    {c.todos.length > 0 && <span>{c.todos.length} 件待办{c.todos[0].owner ? ` · ${c.todos[0].owner}：${c.todos[0].title}` : `：${c.todos[0].title}`}</span>}
                  </div>
                </div>
              ))}
            </Panel>
          )
        })}
      </div>
      {edit && <WhoDialog c={edit} boss={data.boss} onClose={() => setEdit(null)} />}
    </>
  )
}
