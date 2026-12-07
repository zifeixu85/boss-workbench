// 数据页“账号整体”（2026-12-08）：创作服务平台“账号概览”导出的观看、互动、涨粉、发布四张表，整个账号每天的数。
// 上面一排合计（和前一段比），下面一张按天的柱图，能换看哪一项（一张图一个纵轴）。没导过就说清去哪导、导哪几份。归属：小红书内容模块。
import { useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { Panel } from '@/components/page'
import { Button } from '@/components/ui/button'
import { AXIS, GRID_STROKE, CURSOR, UnitTip, ChartNote } from '@/components/chart-kit'
import { Choice } from '@/components/form'
import { useApi } from '@/lib/api'
import { md, thousands } from '@/lib/format'
import { cn } from '@/lib/utils'

type Totals = Record<string, number | null> & { days: number }
type Daily = { days: number; from: string | null; to: string | null; total: Totals | null; prev: Totals | null; series: Record<string, number | string | null>[] }

const TILES: [string, string, string?][] = [
  ['impressions', '曝光'], ['views', '观看'], ['likes', '点赞'], ['saves', '收藏'], ['comments', '评论'], ['shares', '分享'],
  ['net_followers', '净涨粉', 'gained'], ['profile_visits', '主页访客'], ['posts', '发布'],
]
const CHART = [
  { value: 'impressions', label: '曝光' }, { value: 'views', label: '观看' }, { value: 'engaged', label: '互动（赞藏评享）' },
  { value: 'net_followers', label: '净涨粉' }, { value: 'profile_visits', label: '主页访客' },
]

function Delta({ now, prev }: { now: number | null; prev: number | null | undefined }) {
  if (now == null || !prev) return null
  const v = Math.round(((now - prev) / Math.abs(prev)) * 100)
  return <span className={cn('num text-[11px] font-medium', v > 0 && 'text-rise', v < 0 && 'text-fall')}>{v > 0 ? '▲' : v < 0 ? '▼' : ''}{Math.abs(v)}%</span>
}

export function AccountPanel({ days }: { days: string }) {
  const { data } = useApi<Daily>(`/m/xhs/account-daily?days=${days}`)
  const [metric, setMetric] = useState('impressions')
  if (!data) return null
  if (!data.total || !data.to) {
    return (
      <Panel title="账号整体">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p className="min-w-0 flex-1">还没导过账号每天的数。小红书创作服务平台“数据看板 › 账号概览”里，观看、互动、涨粉、发布四类各导出一份 Excel（近 7 日或近 30 日），拖进“导入数据”就有。</p>
          <Button size="sm" variant="outline" asChild><Link to="/content/import">去导入数据</Link></Button>
        </div>
      </Panel>
    )
  }
  const t = data.total, p = data.prev
  const rows: Record<string, number | string | null>[] = data.series.map((r) => {
    const parts = ['likes', 'comments', 'saves', 'shares'].map((k) => r[k] as number | null)
    return { ...r, label: md(String(r.date)), engaged: parts.every((x) => x == null) ? null : parts.reduce<number>((s, x) => s + (x ?? 0), 0) }
  })
  const label = CHART.find((c) => c.value === metric)?.label ?? ''
  const config = { [metric]: { label, color: 'var(--chart-1)' } } satisfies ChartConfig
  const missing = rows.filter((r) => r[metric] == null).length
  return (
    <Panel title="账号整体" desc={`整个账号每天的数（含之前发的笔记），${md(data.from)}—${md(data.to)}${p ? `，和再往前 ${data.days} 天比` : ''}`}
      action={<Button size="sm" variant="ghost" asChild><Link to="/content/import">导入新的</Link></Button>}>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-5 xl:grid-cols-9">
        {TILES.map(([k, name, sub]) => (
          <div key={k} className="min-w-0">
            <dt className="truncate text-[12px] text-muted-foreground">{name}</dt>
            <dd className="flex items-baseline gap-1.5"><span className="num text-[18px] font-semibold">{t[k] == null ? '—' : thousands(t[k])}</span><Delta now={t[k]} prev={p?.[k]} /></dd>
            {sub && t[sub] != null && <dd className="num text-[11px] text-muted-foreground">关注 {t.gained} · 取关 {t.lost}</dd>}
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">每天的{label}</span>
        <Choice className="w-40" value={metric} onChange={(v) => setMetric(v ?? 'impressions')} options={CHART} />
      </div>
      <ChartContainer config={config} className="mt-2 aspect-auto h-[200px] w-full">
        <BarChart accessibilityLayer data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" {...AXIS} minTickGap={18} />
          <YAxis {...AXIS} width={40} allowDecimals={false} />
          <ChartTooltip cursor={CURSOR} content={<UnitTip config={config} unit="" />} />
          <Bar dataKey={metric} fill={`var(--color-${metric})`} radius={[3, 3, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ChartContainer>
      <ChartNote>来源：小红书创作服务平台“账号概览”导出（观看、互动、涨粉、发布）。数据截至 {md(data.to)}{missing ? `，有 ${missing} 天没有这一项的数（空着，不当 0）` : ''}。这里是整个账号的数，下面的卡片和表是按每篇笔记算的，两边对不上是正常的。</ChartNote>
    </Panel>
  )
}
