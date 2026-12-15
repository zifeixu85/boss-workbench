// 项目态势（2026-12-14）：在办的项目一眼分四类——风险 / 等人 / 久未更新 / 正常，一个项目只进一类。
// 不另立规则：风险还是 server/services/projects.ts 那几条规则算出来的；这里只把它们归成一类，网页和 Codex 看到的一样。
// 顺序：规则命中的风险最前；没有风险、写了“在等谁”的是等人；只剩“好几天没更新”的是久未更新；其余正常。

export type HealthKey = 'risk' | 'waiting' | 'stale' | 'healthy'
export const HEALTH_KEYS = ['risk', 'waiting', 'stale', 'healthy'] as const
export const HEALTH_PARAM = 'health'
/** 多少天没更新算久未更新：和风险规则里“超过 7 天没更新”是同一个数 */
export const STALE_DAYS = 7

export const HEALTH_META: Record<HealthKey, { label: string; desc: string; tone: 'danger' | 'warn' | 'muted' | 'ok' }> = {
  risk: { label: '有风险', desc: '有事过了日子没完成、快到期，或标了风险', tone: 'danger' },
  waiting: { label: '在等人', desc: '卡在客户或别人那里，记得催', tone: 'warn' },
  stale: { label: '久未更新', desc: `超过 ${STALE_DAYS} 天没更新，看看是继续、暂停还是结项`, tone: 'muted' },
  healthy: { label: '推进正常', desc: '最近有更新，没有卡住的地方', tone: 'ok' },
}

type HealthInput = { stage: string; risks: { text?: string; kind?: 'idle' }[]; waiting_on: string | null; idle_days: number | null }

/** 这个项目算哪一类；已完成、暂停的不算，返回 null */
export function healthOf(p: HealthInput): HealthKey | null {
  if (p.stage === '已完成' || p.stage === '暂停') return null
  if (p.risks.some((r) => r.kind !== 'idle')) return 'risk'
  if (p.waiting_on?.trim()) return 'waiting'
  if (p.risks.length > 0) return 'stale'
  return 'healthy'
}

export type HealthSummary = { total: number; counts: Record<HealthKey, number>; active7d: number }

export function healthSummary(rows: HealthInput[]): HealthSummary {
  const live = rows.flatMap((p) => { const key = healthOf(p); return key ? [{ key, idle: p.idle_days }] : [] })
  const count = (k: HealthKey) => live.filter((x) => x.key === k).length
  return {
    total: live.length,
    counts: { risk: count('risk'), waiting: count('waiting'), stale: count('stale'), healthy: count('healthy') },
    active7d: live.filter((x) => x.idle !== null && x.idle <= STALE_DAYS).length,
  }
}

export function parseHealth(v: string | null): HealthKey | null {
  return (HEALTH_KEYS as readonly string[]).includes(v ?? '') ? (v as HealthKey) : null
}
