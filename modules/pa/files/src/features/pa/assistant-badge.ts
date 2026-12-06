// 助理卡片右上角的标记（P1-5，2026-12-06）：缺必需项标“待补齐”；必需的写法不对标“N 处要改”；
// 只是提醒的（标准里写了、但不必需的）单独算“N 条提醒”，不算进“要改”。纯函数，页面和测试共用。
export type BadgeInput = { legacy: boolean; file_problems: number; file_hints: number; hints: string[] }
export type Badge = { label: string; tone: 'warn' | 'neutral' }

export function assistantBadge(a: BadgeInput): Badge | null {
  if (a.legacy) return { label: '待补齐', tone: 'warn' }
  if (a.file_problems > 0) return { label: `${a.file_problems} 处要改`, tone: 'warn' }
  const hints = a.file_hints + a.hints.length
  return hints > 0 ? { label: `${hints} 条提醒`, tone: 'neutral' } : null
}
