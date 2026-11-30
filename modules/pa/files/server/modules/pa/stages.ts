import type { FocusClass } from './types.ts'
// 状态的三个阶段（约定 v0.8 第 10.2 节，2026-11-26 A梦 定）：状态的叫法是用户自己的，想加就加，每个叫法归到一个阶段。
// 阶段名字由老板知识库 status-rules.mjs 真源同步，本模块只引用。
import { PHASES } from './status-rules.mjs'
export const STAGES = PHASES
export type Stage = (typeof STAGES)[number]
/** 有状态、但对不上任何阶段的 */
export const UNMATCHED = '未归类'
/** 没写状态的 */
export const UNSET = '没标'
export const isStage = (s: string): s is Stage => (STAGES as readonly string[]).includes(s)

/** 这个状态在哪个阶段（约定 10.2）：文件里写原名或新叫法都认；写的就是阶段名的直接归那个阶段（classStates 里加了）。
 *  对不上的是“未归类”，没写的是“没标”；不分阶段的类（案例）是 null */
export const stageOf = (cls: Pick<FocusClass, 'stageOf' | 'rename'>, status: string): string | null => {
  if (!Object.keys(cls.stageOf ?? {}).length) return null
  if (!status) return UNSET
  return cls.stageOf[cls.rename[status] ?? status] ?? cls.stageOf[status] ?? UNMATCHED
}
