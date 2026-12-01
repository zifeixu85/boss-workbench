import type { TokenUsage } from '@shared/token-usage'
const num = (n: number) => n >= 1e8 ? `${(n / 1e8).toFixed(1)}亿` : n >= 1e4 ? `${(n / 1e4).toFixed(1)}万` : n.toLocaleString()
export function TokenUsageView({ usage, compact = false }: { usage: TokenUsage; compact?: boolean }) {
  return <span className="grid min-w-0 gap-2 text-xs" aria-label="Token 消耗" title={usage.note}>
    {usage.sources.map((s) => {
      const max = Math.max(1, ...s.days.map((d) => d.value))
      const points = s.days.map((d, i) => `${i * 16 + 2},${22 - d.value / max * 20}`).join(' ')
      return <span key={s.tool} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{s.name}</span><span>累计 {num(s.total)}</span><span>最近 7 天 {num(s.d7)} Token</span>
        {s.days.some((d) => d.value > 0) && <svg role="img" aria-label={`${s.name} 最近 7 天用量趋势`} viewBox="0 0 100 24" className="h-6 w-24 shrink-0 text-primary"><title>{s.days.map((d) => `${d.date}: ${d.value}`).join('；')}</title><polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={points} /></svg>}
      </span>
    })}
    {!usage.sessions && <span className="text-muted-foreground">还没有可归属的用量记录</span>}
    {!compact && <span className="text-xs leading-relaxed text-muted-foreground">{usage.note}</span>}
  </span>
}
