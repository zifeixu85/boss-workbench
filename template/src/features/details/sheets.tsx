import { ObjectDetail } from '@/features/objects/ObjectDetail'
// 日程、待办、项目的详情抽屉。默认只读排版，点“编辑”后字段才变成输入框（失焦或选择即保存）
import { useState } from 'react'
import { FolderKanban, MapPin, CheckCircle2, CalendarSync } from 'lucide-react'
import { SYNCED_EVENT_SOURCE, TODO_PRIORITY, TODO_STATUS } from '@shared/schema'
import { eventKindChoices } from '@/lib/event-kinds'
import { api, useApi, useWrite } from '@/lib/api'
import type { CalEvent, Todo } from '@/lib/types'
import { dueText, fullDate, relDay, shortDate, timeOf } from '@/lib/format'
import { useOverlay } from '@/app/overlay'
import { DetailSheet, SheetSection } from '@/components/sheet-shell'
import { StatusBadge, EVENT_COLORS } from '@/components/status'
import { Choice, ClientChoice, DatePicker, DateTimePicker, ProjectChoice, FormField, TimeInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { DeleteButton, EditToggle, HeroFact, InlineText, LinkChip, Prose, ReadRow } from '@/components/detail-parts'

function duration(start: string, end: string | null) {
  if (!end || !start.includes('T')) return null
  const m = (new Date(end).getTime() - new Date(start).getTime()) / 60000
  return m >= 60 ? `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分钟`
}

export function EventSheet({ id }: { id: string }) {
  const ov = useOverlay()
  const [editing, setEditing] = useState(false)
  const { data: e } = useApi<CalEvent>(`/events/${id}`)
  const patch = useWrite((b: Record<string, unknown>) => api.patch(`/events/${id}`, b), '日程已更新')
  const del = useWrite(() => api.del(`/events/${id}`), '已删除日程')
  const color = e ? EVENT_COLORS[e.kind] : undefined
  // 从老板自己的日历同步来的：只读，不给编辑、删除（服务端也会拒绝）
  const synced = e?.source === SYNCED_EVENT_SOURCE
  return (
    <DetailSheet open onClose={() => ov.closeDetail('event')} eyebrow="日程" title={e?.title}
      meta={e && <><span className="inline-flex h-5 items-center rounded-md px-1.5 text-[12px] font-medium" style={{ background: color?.bg, color: color?.text }}>{e.kind}</span>{e.source !== '手动' && !synced && <span>来自 {e.source}</span>}</>}
      actions={e && <>{!synced && <EditToggle editing={editing} onChange={setEditing} />}{e.client_id && <Button size="sm" variant="outline" onClick={() => ov.openNew('log', { for: e.client_id! })}>会后写一条跟进</Button>}</>}>
      {e && (synced || !editing) && (
        <div className="grid gap-5">
          {synced && (
            <p className="flex items-start gap-2 rounded-lg border bg-muted/50 px-3 py-2.5 text-[13px] leading-relaxed text-muted-foreground">
              <CalendarSync className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{e.note ? `${e.note}。` : ''}这条来自你的日历，工作台里只能看；要改时间、地点或删掉，请在日历里改，工作台每 10 分钟同步一次。</span>
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <HeroFact label={fullDate(e.start)} value={e.all_day ? '全天' : e.end ? `${timeOf(e.start)}–${timeOf(e.end)}` : timeOf(e.start)} sub={duration(e.start, e.end) ?? relDay(e.start)} />
            <HeroFact label="地点" value={<span className="text-base">{e.location || '未填'}</span>} sub={e.location ? <span className="inline-flex items-center gap-1"><MapPin className="size-3" />到场前确认</span> : synced ? '日历里没写地点' : '可以点“编辑”补上'} />
          </div>
          <dl>
            <ReadRow label="和谁">{e.client_id ? <LinkChip label={e.client_name ?? '客户'} onClick={() => ov.openDetail('client', e.client_id!)} /> : <span className="text-muted-foreground">没有关联客户</span>}</ReadRow>
            <ReadRow label="项目">{e.project_id ? <LinkChip icon={FolderKanban} label={e.project_name ?? '项目'} onClick={() => ov.openDetail('project', e.project_id!)} /> : <span className="text-muted-foreground">—</span>}</ReadRow>
          </dl>
          {!synced && <SheetSection title="备注"><Prose text={e.note} empty="还没有备注。会前要准备什么、会上谈了什么，点“编辑”写在这里。" /></SheetSection>}
        </div>
      )}
      {e && editing && !synced && (
        <FieldGroup className="gap-4">
          <FormField label="标题"><InlineText value={e.title} onSave={(v) => patch.mutate({ title: v })} /></FormField>
          <FormField label="类型"><Choice value={e.kind} onChange={(v) => v && patch.mutate({ kind: v })} options={eventKindChoices(e.kind)} /></FormField>
          <FormField label="开始"><DateTimePicker value={e.start} allDay={!!e.all_day} onChange={(v) => v && patch.mutate({ start: v })} /></FormField>
          {!e.all_day && <FormField label="结束"><DateTimePicker value={e.end} onChange={(v) => patch.mutate({ end: v })} /></FormField>}
          <FormField label="地点"><InlineText value={e.location} onSave={(v) => patch.mutate({ location: v })} /></FormField>
          <FormField label="关联客户"><ClientChoice value={e.client_id} onChange={(v) => patch.mutate({ client_id: v })} /></FormField>
          <FormField label="备注"><InlineText multiline value={e.note} onSave={(v) => patch.mutate({ note: v })} placeholder="会前要准备什么、会上谈了什么" /></FormField>
          <div className="flex justify-end border-t pt-4"><DeleteButton what="日程" onConfirm={() => del.mutate(undefined, { onSuccess: () => ov.closeDetail('event') })} /></div>
        </FieldGroup>
      )}
    </DetailSheet>
  )
}

/** 到期时间：改完离开输入框（或按回车）才保存，不在每次按键时保存（删掉一格会变成空，提醒也会跟着乱） */
function DueTimeEdit({ value, disabled, onSave }: { value: string | null; disabled?: boolean; onSave: (v: string | null) => void }) {
  const [v, setV] = useState(value)
  const commit = () => { if (!disabled && v !== value) onSave(v) }
  return (
    <div onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }}>
      <TimeInput label="到期时间" value={v} onChange={setV} className={disabled ? 'opacity-60' : undefined} />
    </div>
  )
}

export function TodoSheet({ id }: { id: string }) {
  const ov = useOverlay()
  const [editing, setEditing] = useState(false)
  const { data: t } = useApi<Todo>(`/todos/${id}`, ['todo', id])
  const patch = useWrite((b: Record<string, unknown>) => api.patch(`/todos/${id}`, b), '待办已更新')
  const del = useWrite(() => api.del(`/todos/${id}`), '已删除待办')
  const late = t?.due && t.status !== '完成' && relDay(t.due).startsWith('已过')
  return (
    <DetailSheet open onClose={() => ov.closeDetail('todo')} eyebrow="待办" title={t?.title}
      meta={t && <><StatusBadge value={t.status} />{t.priority !== '普通' && <StatusBadge value={t.priority} />}</>}
      actions={t && <>
        <EditToggle editing={editing} onChange={setEditing} />
        {t.status !== '完成' ? <Button size="sm" variant="outline" onClick={() => patch.mutate({ status: '完成' })}><CheckCircle2 />标记完成</Button> : <Button size="sm" variant="ghost" onClick={() => patch.mutate({ status: '待办' })}>重新打开</Button>}
      </>}>
      {t && !editing && (
        <div className="grid gap-5">
          <div className="grid grid-cols-2 gap-3">
            <HeroFact label="截止" value={t.due ? <span className={late ? 'text-danger' : ''}>{dueText(t.due, t.due_time)}</span> : '没定日期'} sub={t.due ? `${fullDate(t.due)}${t.due_time ? ' · 到期前 1 小时提醒' : ''}` : '点“编辑”定个日子'} />
            <HeroFact label="状态" value={<span className="text-base">{t.status}</span>} sub={t.status === '完成' ? `完成于 ${shortDate(t.done_at)}` : `优先级：${t.priority}`} />
          </div>
          <dl>
            <ReadRow label="谁做">{t.owner ? (t.owner === '对方' ? '等对方' : t.owner) : <span className="text-muted-foreground">你自己</span>}</ReadRow>
            <ReadRow label="客户">{t.client_id ? <LinkChip label={t.client_name ?? '客户'} onClick={() => ov.openDetail('client', t.client_id!)} /> : <span className="text-muted-foreground">—</span>}</ReadRow>
            <ReadRow label="项目">{t.project_id ? <LinkChip icon={FolderKanban} label={t.project_name ?? '项目'} onClick={() => ov.openDetail('project', t.project_id!)} /> : <span className="text-muted-foreground">—</span>}</ReadRow>
            <ReadRow label="建立">{shortDate(t.created_at)}</ReadRow>
            {t.source && <ReadRow label="从哪来"><span className="break-all">{t.source}</span></ReadRow>}
          </dl>
          <SheetSection title="备注"><Prose text={t.note} /></SheetSection>
        </div>
      )}
      {t && editing && (
        <FieldGroup className="gap-4">
          <FormField label="要做什么"><InlineText value={t.title} onSave={(v) => patch.mutate({ title: v })} /></FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="状态"><Choice value={t.status} onChange={(v) => v && patch.mutate({ status: v })} options={TODO_STATUS} /></FormField>
            <FormField label="优先级"><Choice value={t.priority} onChange={(v) => v && patch.mutate({ priority: v })} options={TODO_PRIORITY} /></FormField>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <FormField label="截止日期"><DatePicker value={t.due} onChange={(v) => patch.mutate({ due: v })} /></FormField>
            <FormField label="到期时间" hint={t.due ? '到期前 1 小时提醒' : '先选日期'}><DueTimeEdit key={t.due_time ?? ''} value={t.due_time ?? null} disabled={!t.due} onSave={(v) => patch.mutate({ due_time: v })} /></FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="关联客户"><ClientChoice value={t.client_id} onChange={(v) => patch.mutate({ client_id: v })} /></FormField>
            <FormField label="关联项目"><ProjectChoice value={t.project_id} onChange={(v) => patch.mutate({ project_id: v })} /></FormField>
          </div>
          <FormField label="谁做" hint="空着 = 你自己；在等对方就写“对方”"><InlineText value={t.owner ?? ''} onSave={(v) => patch.mutate({ owner: v || null })} /></FormField>
          <FormField label="备注"><InlineText multiline value={t.note} onSave={(v) => patch.mutate({ note: v })} /></FormField>
          <div className="flex justify-end border-t pt-4"><DeleteButton what="待办" onConfirm={() => del.mutate(undefined, { onSuccess: () => ov.closeDetail('todo') })} /></div>
        </FieldGroup>
      )}
    </DetailSheet>
  )
}

export function ProjectSheet({ id }: { id: string }) {
  const ov = useOverlay()
  return <ObjectDetail reference={{ kind: 'project', id }} onClose={() => ov.closeDetail('project')} />
}
