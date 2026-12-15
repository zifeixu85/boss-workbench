// “我关注的 › 项目”每个项目的态势（有风险 / 在等人 / 久未更新 / 推进正常）：只从知识库文件里写着的算，不猜、不改文件。
// 归类的顺序、天数和基础版 shared/project-health.ts 一致（tests/project-state.test.ts 里对着测）；纯函数，模块自己带着，能独立测试。
import type { KbObject } from './types.ts'

export type ProjectHealth = 'risk' | 'waiting' | 'stale' | 'healthy'
export type ProjectRisk = { text: string; kind?: 'idle' }
export type ProjectState = { health: ProjectHealth | null; risks: ProjectRisk[]; waiting_on: string | null; idle_days: number | null }
/** 读哪些：状态（老板自己的叫法）、它归的阶段、更新日期、开头其余字段、下一步 */
export type StateInput = Pick<KbObject, 'status' | 'updated' | 'fields' | 'next'> & { stage: string | null }

export const STALE_DAYS = 7
const SOON_DAYS = 3

/** 2026-12-07、2026/12/7、2026.12.7 都认；别的写法（月底、待定）当没写 */
function dateOf(v: string | undefined): string | null {
  const m = v?.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null
}
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5)
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 在等谁：写了“在等”“等谁”就用它；没写、状态的叫法里带“等”（等待、等客户回复）的，用状态本身 */
function waitingOn(o: StateInput): string | null {
  const said = (o.fields['在等'] ?? o.fields['等谁'] ?? '').trim()
  return said || (o.status.includes('等') ? o.status : null)
}

/** 下一步写成“事项 · 截止 · 谁做”、带勾选框、没勾、过了日子的；正文里随口提到的日期不算 */
function overdueSteps(o: StateInput, today: string): ProjectRisk[] {
  return o.next.filter((n) => n.checkbox && !n.done).flatMap((n) => {
    const [what, ...rest] = n.text.split(/\s*[·｜|]\s*/)
    const due = rest.map(dateOf).find((d) => d !== null)
    const late = due ? days(due, today) : 0
    return due && late > 0 ? [{ text: `下一步“${what}”（${md(due)}）已过 ${late} 天还没完成` }] : []
  })
}

export function projectState(o: StateInput, today: string): ProjectState {
  const updated = dateOf(o.updated)
  const idle_days = updated ? days(updated, today) : null
  const waiting_on = waitingOn(o)
  if (o.stage === '已结束') return { health: null, risks: [], waiting_on, idle_days }

  const due = dateOf(o.fields['截止'])
  const left = due ? days(today, due) : null
  const said = o.fields['风险']?.trim()
  const hard: ProjectRisk[] = [
    ...(left !== null && left < 0 ? [{ text: `截止已过 ${-left} 天` }] : []),
    ...(left !== null && left >= 0 && left <= SOON_DAYS && waiting_on ? [{ text: `${left === 0 ? '今天' : `${left} 天后`}截止，${waiting_on === o.status ? `状态还是“${o.status}”` : `还在等${waiting_on.replace(/^在?等/, '')}`}` }] : []),
    ...overdueSteps(o, today),
    ...(said ? [{ text: said }] : []),
  ]
  // 还没开始的，放着不动是正常的，不算久未更新
  const stale = o.stage !== '未开始' && idle_days !== null && idle_days > STALE_DAYS
  const health: ProjectHealth = hard.length ? 'risk' : waiting_on ? 'waiting' : stale ? 'stale' : 'healthy'
  return { health, risks: [...hard, ...(stale ? [{ text: `${idle_days} 天没有更新`, kind: 'idle' as const }] : [])], waiting_on, idle_days }
}
