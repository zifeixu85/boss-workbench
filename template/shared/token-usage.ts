/** 总量包含缓存读取，输出包含推理；来源分开，不报金额。 */
export type TokenUsage = {
  sources: { tool: string; name: string; total: number; d7: number; fresh: number; cached: number; output: number; days: { date: string; value: number }[] }[]
  sessions: number; note: string
}

/** 排序时比较总计；展示时仍按来源分开。无记录排在末尾。 */
export const usageTotal = (usage?: TokenUsage) => usage?.sessions ? usage.sources.reduce((n, s) => n + s.total, 0) : -1

/** 汇总互不重叠的项目；同一个知识库路径只能传一次。 */
export function sumTokenUsage(usages: (TokenUsage | undefined)[]): TokenUsage {
  const sources = new Map<string, TokenUsage['sources'][number]>()
  for (const u of usages) for (const s of u?.sources ?? []) {
    const prev = sources.get(s.tool)
    if (!prev) sources.set(s.tool, { ...s, days: s.days.map((d) => ({ ...d })) })
    else {
      for (const key of ['total', 'd7', 'fresh', 'cached', 'output'] as const) prev[key] += s[key]
      for (const d of s.days) { const found = prev.days.find((p) => p.date === d.date); if (found) found.value += d.value; else prev.days.push({ ...d }) }
    }
  }
  return { sources: [...sources.values()], sessions: usages.reduce((n, u) => n + (u?.sessions ?? 0), 0), note: usages.find((u) => u?.note)?.note ?? '尚无可归属的用量记录' }
}
