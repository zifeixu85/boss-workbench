// 驾驶舱（原“今日”）：顶上一排数（今天的待办、日程、模块给的本周进展，见 HomeStats），再是老板“最想先看到”的重点卡（最多 3 张，按设置 home 排：经营、大客户、装进来的模块登记的、项目、收件箱，见 shared/home.ts），
// 然后是数据异常、日程、待办、该联系的人、钱、卡在哪。数据都从 /api/overview 一次取回。
import { CalendarPlus, MessageSquarePlus } from 'lucide-react'
import { api, useApi, useWrite } from '@/lib/api'
import type { Overview, Settings } from '@/lib/types'
import { dueText, fullDate, yuan } from '@/lib/format'
import { now } from '@/lib/clock'
import { useOverlay } from '@/app/overlay'
import { Link } from 'react-router'
import { PageHeader, PageBody, Panel, HomeCards, PanelMore } from '@/components/page'
import { Failed } from '@/components/chart-kit'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SalesBrief } from './SalesBrief'
import { KeyClients } from './KeyClients'
import { HomeStats } from './HomeStats'
import { MODULE_HOME_CARDS } from '@/app/modules.routes.gen'
import { AlertsPanel } from './AlertsPanel'
import { showAlertsPanel } from '@/lib/today-alerts'
import { ScheduleAndTodos, SideColumn } from './DayColumns'
import { NotifyBanner } from './NotifyBanner'
import { InboxBrief, ProjectsBrief } from './BaseBriefs'

/** 模块开没开：今日页只放打开着的模块（模块开关，见 shared/modules.ts；老服务没给 modules = 全部） */
const hasModule = (o: Overview, id: string) => !o.modules || o.modules.includes(id)

const greet = () => { const h = now().getHours(); return h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好' }

/** 页头的一句话：把三件事压成一行 */
function digest(o: Overview) {
  const parts: string[] = []
  if (o.sales) {
    const d = o.sales.total.vs_prev
    parts.push(o.sales.total.gmv === null ? `昨天有渠道没数，合计先不算` : `昨天 ${o.sales.channels.length} 个渠道卖了 ${yuan(o.sales.total.gmv)}${d === null ? '' : `，比前天${d >= 0 ? '多' : '少'} ${Math.abs(d)}%`}`)
  }
  const biz = o.alerts.filter((a) => a.module === 'biz').length
  const data = o.alerts.length - biz
  if (o.alerts.length) parts.push(`${biz ? `${biz} 处数据不对劲` : ''}${biz && data ? '，' : ''}${data ? `${data} 个数据源没跟上` : ''}`)
  if (o.key_clients.length) parts.push(`${o.key_clients.slice(0, 3).map((c) => c.name).join('、')}等着跟进`)
  // 装进来的模块在今日概况里的那一小段（模块的 server.hooks 给的）
  for (const m of o.module_today ?? []) if (m.brief) parts.push(m.brief)
  // 基础版（没开经营、客户、内容时）：说项目的下一个关键日子和收件箱
  if (!parts.length) {
    const next = (o.projects_brief ?? []).filter((p) => p.next_milestone).sort((a, b) => a.next_milestone!.date.localeCompare(b.next_milestone!.date))[0]
    if (o.projects_active) parts.push(`${o.projects_active} 个项目在推进${next ? `，最近的关键日子是${next.name}的“${next.next_milestone!.title}”（${next.next_milestone!.date.slice(5)}）` : ''}`)
    if (o.inbox_open) parts.push(`收件箱有 ${o.inbox_open} 份等你看`)
  }
  return parts.length ? parts.join('；') + '。' : '今天还没有要特别留意的事。'
}

export default function TodayPage() {
  const ov = useOverlay()
  const { data: o, error, refetch } = useApi<Overview>('/overview')
  const { data: s } = useApi<Settings>('/settings')
  const doneTop = useWrite((id: string) => api.patch(`/todos/${id}`, { status: '完成' }), '漂亮，最要紧的一件做完了')
  if (error && !o) return <PageBody className="pt-7"><Failed message={error.message} onRetry={() => refetch()} /></PageBody>
  const has = (id: string) => !!o && hasModule(o, id)
  if (!o) return <PageBody className="grid gap-4 pt-7"><Skeleton className="h-24" /><div className="grid gap-4 xl:grid-cols-3"><Skeleton className="h-80" /><Skeleton className="h-80" /><Skeleton className="h-80" /></div><Skeleton className="h-60" /></PageBody>
  // 顶上的重点卡：服务端按老板定的顺序给（shared/home.ts）；老服务没给就按以前的三件事
  const focus: string[] = o.home ?? (['sales', 'clients'] as const).filter((id) => has({ sales: 'biz', clients: 'clients' }[id]))
  const moduleCard = (id: string) => { const C = MODULE_HOME_CARDS[id]; return C ? <C key={id} data={o.cards?.[id] ?? null} /> : null }
  const card = (id: string) => ({
    sales: <div key="sales" className="flex min-h-0 min-w-0 lg:col-span-2 xl:col-span-1 [&>section]:flex-1"><SalesBrief sales={o.sales} alerts={o.alerts} /></div>,
    clients: has('accounts') ? <KeyClients key="clients" items={o.key_clients} total={o.key_clients_count} /> : null,
    projects: <ProjectsBrief key="projects" o={o} />,
    inbox: <InboxBrief key="inbox" o={o} />,
  } as Record<string, React.ReactNode>)[id] ?? moduleCard(id)
  return (
    <>
      <PageHeader eyebrow={o.today_note ? `${fullDate(o.date)} · ${o.today_note}` : fullDate(o.date)} title={`${greet()}，${s?.owner ?? '老板'}`} desc={digest(o)}
        actions={<>{has('tasks') && <Button variant="outline" onClick={() => ov.openNew('event')}><CalendarPlus />日程</Button>}{has('clients') && <Button onClick={() => ov.openNew('log')}><MessageSquarePlus />写一条跟进</Button>}</>} />
      <PageBody><HomeCards>
        {o.module_errors.length > 0 && (
          <Alert className="border-danger/30 bg-danger-soft/50">
            <AlertTitle>有模块出错了，其他部分照常显示</AlertTitle>
            <AlertDescription>{o.module_errors.map((m) => `${m.module}：${m.error}`).join('；')}</AlertDescription>
          </Alert>
        )}

        {/* 驾驶舱顶上那一排数：今天的待办、日程，模块给的本周进展（2026-11-24） */}
        <HomeStats stats={o.home_stats} />

        {/* 手动打开、没开提醒的（默认）不问浏览器通知权限 */}
        {s?.reminders?.on && <NotifyBanner />}

        {o.headline && (
          <Panel title="现在最该做的一件事" className="border-primary/20 bg-[linear-gradient(120deg,var(--accent),var(--card)_70%)]"
            footer={<><Button variant="outline" onClick={() => ov.openDetail('todo', o.headline!.id)}>打开</Button><Button onClick={() => doneTop.mutate(o.headline!.id)}>做完了</Button></>}>
            <div className="font-heading text-xl font-semibold">{o.headline.title}</div>
            <div className="mt-1 text-xs text-muted-foreground">截止 {dueText(o.headline.due, o.headline.due_time)}</div>
          </Panel>
        )}

        {/* 模块放在重点卡上面的一段话（server.hooks 的 note，比如总助昨晚写的日报摘要） */}
        {(o.module_notes ?? []).map((n) => (
          <Panel key={n.module} title={n.title} desc={n.by} footer={n.to ? <PanelMore to={n.to} total={n.lines.length} shown={4} label="看全文" /> : undefined} action={n.to ? <Button asChild variant="ghost" size="sm"><Link to={n.to}>看全文</Link></Button> : undefined}>
            <ul className="grid gap-1.5 text-sm">{(n.to ? n.lines.slice(0, 4) : n.lines).map((line) => <li key={line} className="flex gap-2"><span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-primary" /><span className={n.to ? "min-w-0 line-clamp-3" : "min-w-0"}>{line}</span></li>)}</ul>
            {n.foot && <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{n.foot}</p>}
          </Panel>
        ))}

        {/* 重点卡：老板“最想先看到”的，最多 3 张；三张且第一张是经营时经营那张更宽 */}
        {focus.length > 0 && (
          <div className={focus.length === 3 ? `grid gap-5 lg:grid-cols-2 ${focus[0] === 'sales' ? 'xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]' : 'xl:grid-cols-3'}` : focus.length === 2 ? 'grid gap-5 lg:grid-cols-2' : 'grid gap-5'}>
            {focus.map(card)}
          </div>
        )}

        {/* 只开着数据模块、又没有提醒时不占位（关了经营，空状态讲的退款、推广、库存用不上） */}
        {showAlertsPanel({ biz: has('biz'), data: has('data') }, o.alerts.length) && <AlertsPanel alerts={o.alerts} hasBiz={!!o.sales?.channels.some((c) => c.gmv !== null)} sources={o.source_count ?? 0} />}

        <div className={has('tasks') ? 'grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : 'grid gap-5'}>
          {has('tasks') && <ScheduleAndTodos o={o} />}
          <SideColumn o={o} />
        </div>
      </HomeCards></PageBody>
    </>
  )
}
