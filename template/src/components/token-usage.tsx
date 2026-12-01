import type { TokenUsage } from '@shared/token-usage'
const num = (n: number) => n >= 1e8 ? `${(n / 1e8).toFixed(1)}亿` : n >= 1e4 ? `${(n / 1e4).toFixed(1)}万` : n.toLocaleString()
export function TokenUsageView({ usage, compact = false }: { usage: TokenUsage; compact?: boolean }) {
  return <span className="grid min-w-0 gap-2 text-xs" aria-label="Token 消耗" title={usage.note}>
    {usage.sources.filter((s) => s.total > 0).map((s) => {
      const max = Math.max(1, ...s.days.map((d) => d.value))
      const points = s.days.map((d, i) => `${i * 16 + 2},${22 - d.value / max * 20}`).join(' ')
      return <span key={s.tool} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{s.name}</span><span>累计 {num(s.total)}</span><span>最近 7 天 {num(s.d7)} Token</span>
        {s.days.some((d) => d.value > 0) && <svg role="img" aria-label={`${s.name} 最近 7 天用量趋势`} viewBox="0 0 100 24" className="h-6 w-24 shrink-0 text-primary"><title>{s.days.map((d) => `${d.date}: ${d.value}`).join('；')}</title><polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={points} /></svg>}
      </span>
    })}
    {!usage.sources.some((s) => s.total > 0) && <span className="text-muted-foreground">还没有可归属的用量记录</span>}
    {!compact && <span className="text-xs leading-relaxed text-muted-foreground">{usage.note}</span>}
  </span>
}

/** 列表 / 项目卡片只显示累计和最近 7 天，趋势留在详情。 */
export function TokenUsageSummary({ usage, inline = false }: { usage?: TokenUsage; inline?: boolean }) {
  if (!usage?.sessions || !usage.sources.some((s) => s.total > 0)) return <span className="text-muted-foreground" aria-label="尚无可归属的用量记录">—</span>
  return <span className={inline ? 'flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs' : 'grid gap-1 text-right'} aria-label="Token 消耗" title={usage.note}>
    {usage.sources.filter((s) => s.total > 0).map((s) => <span key={s.tool} className={inline ? 'flex flex-wrap items-baseline gap-x-2 gap-y-1' : 'grid gap-0.5'}>
      <span className="num whitespace-nowrap"><span className="text-xs text-muted-foreground">{s.name} </span>累计 {num(s.total)} Token</span>
      <span className="num whitespace-nowrap text-xs text-muted-foreground">最近 7 天 {num(s.d7)}</span>
    </span>)}
  </span>
}
