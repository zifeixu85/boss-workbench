/** 总量包含缓存读取，输出包含推理；来源分开，不报金额。 */
export type TokenUsage = {
  sources: { tool: string; name: string; total: number; d7: number; fresh: number; cached: number; output: number; days: { date: string; value: number }[] }[]
  sessions: number; note: string
}
