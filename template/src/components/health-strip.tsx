// 项目态势四格：基础版项目页和个人助理“我关注的 › 项目”共用这一个，数字各自算好传进来（shared/project-health.ts）
import { HEALTH_KEYS, HEALTH_META, type HealthKey, type HealthSummary } from '@shared/project-health'
import { cn } from '@/lib/utils'

const HEALTH_TONE: Record<(typeof HEALTH_META)[HealthKey]['tone'], { dot: string; num: string }> = {
  danger: { dot: 'bg-danger', num: 'text-danger' }, warn: { dot: 'bg-warn', num: 'text-warn' },
  muted: { dot: 'bg-muted-foreground/45', num: 'text-foreground' }, ok: { dot: 'bg-ok', num: 'text-foreground' },
}

/** 态势：四格数字，点一格筛这一类；数字是 0 的照样摆着（一眼知道“没有”），只是不能点 */
export function HealthStrip({ summary, value, onChange }: { summary: HealthSummary; value: HealthKey | null; onChange: (v: HealthKey | null) => void }) {
  return (
    <section aria-label="项目态势" className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-paper">
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
        {HEALTH_KEYS.map((k) => {
          const meta = HEALTH_META[k]
          const n = summary.counts[k]
          const on = value === k
          return (
            <button key={k} type="button" disabled={n === 0} aria-pressed={on} title={meta.desc} onClick={() => onChange(on ? null : k)}
              className={cn('group flex min-w-0 flex-col gap-1 bg-card px-4 py-3 text-left transition-colors enabled:hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-default', on && 'bg-primary/[0.06] shadow-[inset_0_-2px_0_var(--color-primary)]')}>
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground"><span aria-hidden className={cn('size-2 shrink-0 rounded-full', HEALTH_TONE[meta.tone].dot)} /><span className="truncate">{meta.label}</span></span>
              <span className={cn('num font-heading text-[26px] leading-none font-semibold', n === 0 ? 'text-muted-foreground/50' : HEALTH_TONE[meta.tone].num)}>{n}</span>
              <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">{meta.desc}</span>
            </button>
          )
        })}
      </div>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">在办 <span className="num text-foreground">{summary.total}</span> 个，近 7 天有更新的 <span className="num text-foreground">{summary.active7d}</span> 个。{value ? <button type="button" className="text-primary hover:underline" onClick={() => onChange(null)}>看全部</button> : '点一格只看这一类。'}</p>
    </section>
  )
}
