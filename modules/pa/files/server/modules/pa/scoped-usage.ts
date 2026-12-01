import { homedir } from 'node:os'
import { all } from '../../db.ts'
import { allObjects } from './kb.ts'
import { usageRegistry } from './assistants.ts'
import { now } from './store.ts'
import { localDay, type UsageRow } from './usage-calc.ts'
import { attributeUsage } from './usage-attribution.ts'
import type { TokenUsage } from '../../../shared/token-usage.ts'
export const USAGE_NOTE = '累计为本机已收录记录，含缓存读取；输出含推理，不重复加推理 Token。最近 7 天含今天，按本机日期；Codex、Claude Code 分开计，不折算金额。'
type Row = UsageRow & { session_id: string; title: string }
export function summarizeScoped(rows: Row[]): TokenUsage {
  const today = localDay(new Date(now()).toISOString())
  const day = (n: number) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + n); return localDay(d.toISOString()) }
  const from = day(-6)
  const list = rows.filter((r) => r.day <= today)
  return { sessions: new Set(list.map((r) => r.session_id)).size, note: USAGE_NOTE,
    sources: ['codex', 'claude'].map((tool) => {
      const mine = list.filter((r) => r.tool === tool)
      const sum = (key: 'fresh' | 'cached' | 'output') => mine.reduce((n, r) => n + r[key], 0)
      const n = (r: Row) => r.fresh + r.cached + r.output
      return { tool, name: tool === 'codex' ? 'Codex' : 'Claude Code', total: mine.reduce((a, r) => a + n(r), 0), d7: mine.filter((r) => r.day >= from).reduce((a, r) => a + n(r), 0), fresh: sum('fresh'), cached: sum('cached'), output: sum('output'),
        days: Array.from({ length: 7 }, (_, i) => { const date = day(i - 6); return { date, value: mine.filter((r) => r.day === date).reduce((a, r) => a + n(r), 0) } }) }
    }).filter((s) => s.tool === 'codex' || list.some((r) => r.tool === s.tool)) }
}
export function scopedUsage() {
  // 不使用 listSessions 的近 30 天/500 条上限；包含已归档的用量行。
  const rows = all<Row>(`SELECT u.session_id, u.tool, u.day, u.cwd, u.fresh, u.cached, u.output, COALESCE(s.title, '') AS title FROM pa_usage u LEFT JOIN pa_sessions s ON s.id = u.session_id`)
  const registry = usageRegistry()
  const projects = allObjects().filter((x) => x.cls.name === '项目' || x.object.type === '项目').map((x) => x.object)
  const sessions = [...new Map(rows.map((r) => [r.session_id, { id: r.session_id, title: r.title, cwd: r.cwd }])).values()]
  const links = sessions.map((s) => ({ ...s, ...attributeUsage(s, registry.assistants, registry.dispatch, projects, homedir()), usage: summarizeScoped(rows.filter((r) => r.session_id === s.id)) }))
  const group = (kind: 'assistant' | 'project', key: string | null) => {
    const ids = new Set(links.filter((s) => s[kind] === key).map((s) => s.id))
    return summarizeScoped(rows.filter((r) => ids.has(r.session_id)))
  }
  return { note: USAGE_NOTE, total: summarizeScoped(rows),
    assistants: registry.assistants.map((a) => ({ key: a.key, name: a.name, usage: group('assistant', a.key) })),
    projects: projects.map((p) => ({ key: p.path, name: p.name, usage: group('project', p.path) })),
    unclassified: { assistant: group('assistant', null), project: group('project', null) }, sessions: links }
}
export function sessionUsage(ids: string[]) {
  const wanted = new Set(ids)
  return summarizeScoped(all<Row>("SELECT session_id, tool, day, cwd, fresh, cached, output, '' AS title FROM pa_usage").filter((r) => wanted.has(r.session_id)))
}
