import type { TokenUsage } from './token-usage.ts'
export type AutomationScope = { people: string[]; groups: string[]; folders: string[]; note: string }
export type AutomationRun = { key: string; status: string; started_at: string; finished_at: string | null; rows_count: number | null; note: string | null; session_ids: string[] }
export type Automation = {
  id: string; name: string; runner: string; schedule: string; source: string; source_id: string | null; scope: AutomationScope
  enabled: boolean; kind: 'external' | 'builtin' | 'source'; next_run_at: string | null; next_note: string; status: string; alert: boolean; failures: number
  edit_note: string; runs: AutomationRun[]; last: AutomationRun | null; token_usage: TokenUsage | null
}
