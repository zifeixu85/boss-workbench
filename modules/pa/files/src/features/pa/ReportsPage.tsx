// 报告：总助、分身写在知识库报告文件夹里的日报、周报、月报，可以前后翻。
// 有哪几节、每节用哪种块按“报告模板.md”（2026-11-26 A梦 定：提纲可改、样式通用、要有图）：来源是工作台的节现算现画，
// 报告先显示原文件里的内容。老板点“查看本机统计”，才另看本机已收录的全部项目。这一页只读。
import { useEffect } from 'react'
import { Markdown } from '@/components/markdown'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApi } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { ViewTabs } from '@/components/view-tabs'
import { StatusBadge } from '@/components/status'
import { EmptyNote, Failed } from '@/components/chart-kit'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { kbLink, when } from './parts'
import { ReportSection } from './ReportBlocks'
import type { ReportView } from './types'

const KINDS = ['日报', '周报', '月报'] as const

function periodName(kind: string, period: string, range: { from: string; to: string }) {
  if (kind === '日报') return shortDate(period)
  if (kind === '月报') return `${period.slice(0, 4)} 年 ${Number(period.slice(5))} 月`
  return `${period.replace(/^(\d{4})-W0?(\d+)$/, '$1 年第 $2 周')}（${shortDate(range.from)}—${shortDate(range.to)}）`
}

export default function ReportsPage() {
  const [sp, setSp] = useSearchParams()
  const asked = sp.get('kind')
  const period = sp.get('period')
  const local = sp.get('stats') === 'local'
  const { data: d, error, refetch } = useApi<ReportView>(`/m/pa/reports?${new URLSearchParams({ ...(asked ? { kind: asked } : {}), ...(period ? { period } : {}), ...(local ? { stats: 'local' } : {}) })}`)
  const go = (next: Record<string, string | null>) => setSp((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(next)) { if (v === null) n.delete(k); else n.set(k, v) } return n }, { replace: true })

  const canonicalKind = d?.kind
  const canonicalPeriod = d?.kind ? d.period : null
  // 别名、未知类型及已关闭的类型统一到实际显示的地址，保留 embed 等参数。
  useEffect(() => {
    if (asked && canonicalKind && canonicalPeriod && asked !== canonicalKind) setSp(p => {
      const next = new URLSearchParams(p); next.set('kind',canonicalKind); next.set('period',canonicalPeriod); return next
    }, { replace:true })
  }, [asked,canonicalKind,canonicalPeriod,setSp])

  const head = <PageHeader eyebrow="我的助理" title="报告" desc="总助写在知识库里的日报和周报，一期一份，从上到下看完。" />
  if (error && !d) return <>{head}<PageBody><Failed message={error.message} onRetry={() => refetch()} /></PageBody></>
  if (!d) return <>{head}<PageBody className="grid gap-3"><Skeleton className="h-9 w-72" /><Skeleton className="h-24" /><Skeleton className="h-72" /></PageBody></>
  if (!d.kind) return <>{head}<PageBody><Panel><EmptyNote>日报、周报、月报都关着。要看哪种，在 AGENTS.md 里的登记 的“报告”表里把它改成“开”（比如“| 周报 | 开 | 每周五 18:00 |”），刷新这一页就有。</EmptyNote></Panel></PageBody></>
  const localData = d.data
  const localSections = d.template.sections.filter((t) => t.source !== 'AI' && t.data.length)
  return (
    <>
      {head}
      <PageBody className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <ViewTabs label="哪一种报告" value={d.kind} onChange={(v) => go({ kind: v, period: null })} items={KINDS.filter((k) => d.on.includes(k)).map((k) => ({ value: k, label: k, count: d.counts[k] ?? 0 }))} />
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="上一期" onClick={() => go({ period: d.prev })}><ChevronLeft /></Button>
            <span className="min-w-0 px-2 text-center text-sm font-medium">{periodName(d.kind, d.period, d.range)}</span>
            <Button variant="outline" size="icon" aria-label="下一期" disabled={!d.next} onClick={() => d.next && go({ period: d.next })}><ChevronRight /></Button>
          </div>
          {(d.periods.length > 1 || (!d.report && d.periods.length > 0)) && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              已存报告
              <select className="rounded-md border bg-background px-2 py-1 text-foreground" value={d.report ? d.period : ''} onChange={(e) => go({ period: e.target.value })}>
                {!d.report && <option value="" disabled>选一期</option>}
                {d.periods.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          )}
        </div>
        {d.template.problems.length > 0 && <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">报告模板有几处没认出来（那几项先不用）：{d.template.problems.join('；')}</p>}

        {!d.report && (
          <Panel><EmptyNote>这一期还没有{d.kind}。总助按报告模板写进知识库 {d.template.path.replace(/\/[^/]+$/, '')}/{d.kind}/ 下、用 pa-report-add 登记以后，读对话写的那几节就会出现在这里。</EmptyNote></Panel>
        )}
        {d.report && (
          <article aria-label="报告正文" className="min-w-0 overflow-hidden rounded-xl border bg-card">
          <header className="grid gap-2 border-b px-4 py-4 sm:px-6">
          <h2 className="font-semibold">{d.kind} · {d.period}</h2>
          <p className="text-sm text-muted-foreground">{d.range.from} — {d.range.to}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {d.report.by && <span>写的人：{d.report.by}</span>}
            {d.report.updated && <span>更新 {shortDate(d.report.updated)}</span>}
            {d.report.confirm && d.report.confirm !== '已确认' && <StatusBadge value={d.report.confirm} tone="warn" />}
            <StatusBadge value={d.report.registered_at ? `已登记 ${when(d.report.registered_at)}` : '文件在知识库里，还没登记'} tone="neutral" />
            <Link className="text-primary hover:underline" to={kbLink(d.report.path)}>看知识库原文</Link>
          </div>
          </header>
          <div className="mx-auto max-w-3xl px-4 py-5 sm:px-8 sm:py-7 [overflow-wrap:anywhere] [&_pre]:overflow-x-auto">
            <Markdown source={d.report.body} basePath={d.report.path} className="text-base leading-8" />
          </div>
          </article>
        )}
        {d.report && d.report.problems.length > 0 && <p className="rounded-lg bg-warn-soft px-3 py-2 text-xs text-warn">这份报告的格式有几处不对：{d.report.problems.join('；')}</p>}
        <div>
          <Button variant="outline" aria-expanded={local} onClick={() => go({ stats: local ? null : 'local' })}>{local ? '收起本机统计' : '查看本机统计'}</Button>
        </div>
        {local && <section aria-label="本机统计" className="grid gap-3">
          <h2 className="text-lg font-semibold">本机统计</h2>
          <p className="text-sm text-muted-foreground">统计本机已收录的所有项目。完成情况按对话活动推算。</p>
          {localData
            ? <div className="grid gap-4 lg:grid-cols-2">{localSections.map((t) => <ReportSection key={t.title} title={t.title} sec={t} text={null} data={localData} prev={d.prev_data ?? undefined} />)}</div>
            : <Panel><EmptyNote>这一期的本机数据未核，暂时没有可展示的统计。</EmptyNote></Panel>}
        </section>}
        <p className="text-xs text-muted-foreground">
          新报告的提纲按{d.template.exists ? <Link className="mx-1 text-primary hover:underline" to={kbLink(d.template.path)}>报告模板</Link> : '默认的报告模板'}来；旧报告保留原文与顺序{d.template.exists ? '' : '（想改就跟总助说“周报里加一节……”，它会先把模板写进知识库）'}。

        </p>
      </PageBody>
    </>
  )
}
