import { ArtifactLinks } from '@/components/artifact-links'
import { TokenUsageView } from '@/components/token-usage'
import { ObjectDetailTabs } from '@/components/object-detail-tabs'
import { healthCards } from './health-cards'
import { agendaItems, countedTabs } from './detail-counts'
import { now } from '@/lib/clock'
import { Markdown } from '@/components/markdown'
import { KnowledgeSummary } from './knowledge-summary'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { ObjectRef, UnifiedObject, DetailItem } from '@shared/object-detail'
import { api, useApi, useWrite } from '@/lib/api'
import { useOverlay } from '@/app/overlay'
import { DetailSheet, SheetSection } from '@/components/sheet-shell'
import { KbInline } from '@/components/kb-inline'
import { StatusBadge } from '@/components/status'
import { HeroFact, InlineText, EditToggle } from '@/components/detail-parts'
import { Button } from '@/components/ui/button'
import { Choice, DatePicker, FormField } from '@/components/form'
import { PROJECT_STAGES, MILESTONE_STATUS } from '@shared/schema'
import { shortDate, wan } from '@/lib/format'
import { Failed } from '@/components/chart-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { ClientActions, useClientDetail } from '@/features/clients/ClientDetail'
import { ClientOverview } from '@/features/clients/ClientOverview'
import { ClientOrders } from '@/features/clients/ClientOrders'
import { ClientCareTab } from '@/features/clients/ClientCareTab'
import { ClientContext } from './client-context'
import { OpenPromises, PromiseHistory } from '@/features/clients/ClientPromises'

function useObjectDetail(ref: ObjectRef) {
  const query = new URLSearchParams(Object.entries(ref).filter(([, v]) => !!v) as [string, string][])
  return useApi<UnifiedObject>(`/objects/detail?${query}`)
}
const Empty = ({ children = '还没有这方面的记录。' }: { children?: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>

export function ObjectDetail({ reference, onClose, fullPage = false }: { reference: ObjectRef; onClose: () => void; fullPage?: boolean }) {
  const q = useObjectDetail(reference)
  const d = q.data
  const [editing, setEditing] = useState(false)
  const ov = useOverlay()
  const meta = d && <><StatusBadge value={d.knowledge?.status || d.core?.status || '未记录状态'} />{(d.core?.owner || d.knowledge?.fields.负责人 || d.knowledge?.fields.联系人) && <span>{d.layout.base === 'project' ? '负责人' : '联系人'} {d.core?.owner || d.knowledge?.fields.负责人 || d.knowledge?.fields.联系人}</span>}{d.knowledge?.status && d.core?.status && d.knowledge.status !== d.core.status && <span>工作台阶段：{d.core.status}</span>}</>
  const actions = d?.core?.kind === 'client' ? <ClientActions id={d.core.id} withPageLink={!fullPage} /> : d?.core ? <><EditToggle editing={editing} onChange={setEditing} /><Button size="sm" variant="outline" onClick={() => ov.openNew('todo')}>加待办</Button></> : null
  const body = q.error && !d ? <Failed message={q.error.message} onRetry={() => q.refetch()} /> : d ? <>{editing && d.core?.kind === 'project' && <ProjectEdit d={d} />}<ObjectBody d={d} /></> : <Skeleton className="h-64" />
  if (fullPage) return <main className="@container mx-auto w-full max-w-5xl p-5"><div className="mb-5 flex flex-wrap gap-2"><Button variant="ghost" onClick={onClose}>回到列表</Button></div><header className="mb-5"><h1 className="font-heading text-xl font-semibold">{d?.name ?? '读取中…'}</h1><div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">{meta}</div><div className="mt-3 flex flex-wrap gap-2">{actions}</div></header>{body}</main>
  return <DetailSheet wide open onClose={onClose} eyebrow={d?.type} title={d?.name} meta={meta} actions={actions}>{body}</DetailSheet>
}

function ProjectEdit({ d }: { d: UnifiedObject }) {
  const p = d.core!
  const patch = useWrite((b: Record<string, unknown>) => api.patch(`/projects/${p.id}`, b), '项目已更新')
  return <div className="mb-6 grid gap-3 rounded-xl border p-4">
    <FormField label="阶段"><Choice value={p.status} options={PROJECT_STAGES} onChange={(v) => v && patch.mutate({ stage: v })} /></FormField>
    <FormField label="截止"><DatePicker value={p.due || null} onChange={(v) => patch.mutate({ due: v })} /></FormField>
    {([['负责人', 'owner', p.owner], ['想达到', 'goal', p.goal], ['工作台下一步', 'next_step', p.next], ['在等谁', 'waiting_on', p.waiting], ['要留意', 'risk', p.risk]] as const).map(([label, key, value]) => <FormField key={key} label={label}><InlineText value={value} onSave={(v) => patch.mutate({ [key]: v })} /></FormField>)}
  </div>
}

/** 所有入口共用；页签、小卡和扩展小节按服务端登记显示。 */
export function ObjectBody({ d }: { d: UnifiedObject }) {
  const k = d.knowledge, c = d.core
  const ov = useOverlay()
  const [sp] = useSearchParams()
  const embed = (to: string) => `${to}${sp.get('embed') === '1' ? `${to.includes('?') ? '&' : '?'}embed=1` : ''}`
  const mile = useWrite(({ id, status }: { id: string; status: string }) => api.patch(`/milestones/${id}`, { status }), '里程碑已更新')
  const crmQuery = useClientDetail(c?.kind === 'client' ? c.id : null)
  const crm = crmQuery.data
  const agenda = agendaItems(d, now())
  // 客户承诺使用当前正文已加载的同一份数据；不为计数重复查询。
  const promises = crm ? agendaItems({ ...d, promises: crm.promises }, now()).promises : null
  const tabs = countedTabs(d, promises ? { ...agenda, promises } : agenda)
  const history = (title: string, items: DetailItem[], kind?: 'todo' | 'event') => items.length > 0 && <details className="mt-3 text-sm text-muted-foreground"><summary className="cursor-pointer">{title}（{items.length} 条，不计入页签）</summary><div className="mt-2">{list(items, kind)}</div></details>
  const renderText = (text: string) => <KbInline text={text} basePath={k?.path} />
  const list = (items: DetailItem[], kind?: 'todo' | 'event') => items.length ? <ul className="grid gap-2 text-sm">{items.map((t) => <li key={t.id} className="flex min-w-0 items-start gap-2"><StatusBadge value={t.status || (kind === 'event' ? '日程' : '未记录')} /><div className="min-w-0 flex-1">{kind ? <button className="text-left hover:underline" onClick={() => ov.openDetail(kind, t.id)}>{t.title}</button> : renderText(t.title)}{t.note && <div className="text-xs text-muted-foreground">{renderText(t.note)}</div>}</div><span className="shrink-0 text-xs text-muted-foreground">{shortDate(t.date)}</span></li>)}</ul> : <Empty />
  const milestones = (items: DetailItem[]) => items.length ? <ul className="grid gap-3 text-sm">{items.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1">{m.title}<span className="ml-2 text-xs text-muted-foreground">{shortDate(m.date)}</span>{m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}</span><div className="w-24"><Choice value={m.status} options={MILESTONE_STATUS} onChange={(v) => v && mile.mutate({ id: m.id, status: v })} /></div></li>)}</ul> : <Empty />
  const notices = <>{[...d.warnings, ...d.layout.warnings, ...(k?.warnings ?? [])].map((s, i) => <p key={i} className="mb-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">{s}</p>)}
    {!k && <p className="mb-4 text-sm text-muted-foreground">还没有关联知识库档案，先看工作台里的记录。</p>}
    {!c && <p className="mb-4 text-sm text-muted-foreground">工作台还没有对应记录，待办、日程和里程碑暂时为空。</p>}
  </>
  const sections: Record<string, React.ReactNode> = {
    '现在': <>{crm && <ClientContext d={crm} />}<KnowledgeSummary d={d} part="现在" /></>,
    '下一步': <KnowledgeSummary d={d} part="下一步" />,
    '在等谁': <><SheetSection title="在等谁 / 要留意">{c?.waiting || d.risks.length || d.sections.在等谁 ? <>{c?.waiting && renderText(c.waiting)}{d.sections.在等谁 && renderText(d.sections.在等谁)}{d.risks.map((risk) => <p key={risk} className="mt-2 text-warn">{renderText(risk)}</p>)}</> : <Empty>暂时没有记录。</Empty>}</SheetSection></>,
    '目标': <><SheetSection title="想达到">{c?.goal || d.sections.目标 ? renderText(c?.goal || d.sections.目标) : <Empty>还没写目标。</Empty>}</SheetSection>
    {c?.kind === 'project' && <div className="mb-5 grid grid-cols-2 gap-3"><HeroFact label="关联客户" value={c.clientId ? <button className="text-sm text-primary" onClick={() => ov.openDetail('client', c.clientId!)}>看客户详情</button> : '未关联'} /><HeroFact label={c.contract != null ? '合同' : '预算'} value={wan(c.contract ?? c.budget)} /></div>}</>,
    '往来记录': <><SheetSection title="时间线 · 往来和 AI 对话">
      {d.timeline.length ? <ol className="grid gap-4 border-l pl-4 text-sm">{d.timeline.map((t) => <li key={t.id}><div className="mb-1 text-xs text-muted-foreground">{shortDate(t.at) || '没写日期'} · {t.source}{t.pending ? ' · 待确认' : ''}</div><KbInline text={t.text} basePath={t.basePath ?? k?.path} />{t.to && <Link className="ml-2 text-primary underline" to={embed(t.to)}>看对话</Link>}</li>)}</ol> : <Empty>还没有往来记录或相关 AI 对话。</Empty>}
    </SheetSection></>,
    '待办': <><SheetSection title="待办">{list(agenda.todos.active, 'todo')}{history('已完成 / 已取消的待办', agenda.todos.history, 'todo')}</SheetSection></>,
    '日程': <><SheetSection title="未来日程（含今天全天）">{list(agenda.events.active, 'event')}{history('已开始 / 过去的日程', agenda.events.history, 'event')}</SheetSection></>,
    '里程碑': <><SheetSection title={c?.kind === 'client' ? '所属项目的里程碑' : '里程碑'}>{milestones(agenda.milestones.active)}{agenda.milestones.history.length > 0 && <details className="mt-3 text-sm text-muted-foreground"><summary className="cursor-pointer">已完成的里程碑（{agenda.milestones.history.length} 条，不计入页签）</summary><div className="mt-2">{milestones(agenda.milestones.history)}</div></details>}</SheetSection></>,
    '答应的事': <><SheetSection title={c?.kind === 'project' ? '关联客户答应的事（不限于此项目）' : '答应的事'}>{crm ? <><OpenPromises d={crm} items={promises!.active} /><PromiseHistory d={crm} items={promises!.history} /></> : <>{list(agenda.promises.active)}{history('已兑现 / 已取消的答应', agenda.promises.history)}</>}</SheetSection></>,
    '回款': <SheetSection title="回款节点">{d.receivables.length ? d.receivables.map((r) => <div key={r.id} className="mb-2 flex flex-wrap items-center gap-2 text-sm"><span>{r.milestone} · {shortDate(r.due)} · {wan(r.amount)} · 已收 {wan(r.received)}</span>{r.received < r.amount && <Button size="xs" variant="outline" onClick={() => ov.openNew('collect', { for: r.id })}>登记回款</Button>}</div>) : <Empty>还没有回款节点。</Empty>}</SheetSection>,
    '客户业务': <>{crm ? <details className="mb-6 rounded-xl border p-3"><summary className="cursor-pointer text-sm">客户业务资料、订单与关怀</summary><div className="mt-4 grid gap-5"><ClientOverview d={crm} /><ClientOrders d={crm} /><ClientCareTab d={crm} /></div></details> : crmQuery.error ? <Failed message={crmQuery.error.message} onRetry={() => crmQuery.refetch()} /> : c?.kind === 'client' ? <Skeleton className="h-20" /> : <Empty>没有客户业务资料。</Empty>}</>,
    '来源': <>{!!k?.artifacts?.length && <SheetSection title="成果文件"><ArtifactLinks files={k.artifacts} /></SheetSection>}<SheetSection title="文件">{k?.files.length ? <ul className="grid gap-2 text-sm">{k.files.map((f, i) => <li key={i}>{f.path ? <Link className="text-primary underline" to={embed(`/kb?path=${encodeURIComponent(f.path)}`)}>{f.name}</Link> : f.to ? <Link className="text-primary underline" to={embed(f.to)}>{f.name}</Link> : <KbInline text={f.name} basePath={k.path} />}{f.note && <span className="ml-2 text-xs text-muted-foreground">{f.note}</span>}</li>)}</ul> : <Empty>还没有关联文件。</Empty>}</SheetSection></>,
  }
  return <div className="@container min-w-0">{notices}{k?.token_usage && <div className="mb-4 rounded-xl border bg-card p-3"><TokenUsageView usage={k.token_usage} /></div>}<ObjectDetailTabs cards={healthCards(d)} tabs={tabs} renderSection={(key) => sections[key] ?? <SheetSection title={key.replace(/^字段[:：]/, '')}>{d.sections[key] ? <Markdown source={d.sections[key]} basePath={k?.path} /> : <Empty>这一节还没有记录。在知识库里补上后，这里会跟着更新。</Empty>}</SheetSection>} /></div>
}
