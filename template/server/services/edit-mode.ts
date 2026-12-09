// 改动开关：默认放开（2026-12-09 A梦 定：工作台是用户自己的，本来就可以任意改，不用再护着这一层）。
// 放开时可以装、换、拿掉模块，开关模块，改页面、菜单和功能；怎么改才不改坏，写在程序文件夹的 AGENTS.md。
// 开关还留着，是老板自己想锁才锁的：说“工作台回到只改内容”（settings-set --edit content），
// 这时 Codex 只更新工作台里的内容，装模块、开关模块、重选模块会停下（命令行和 scripts/module.mjs）；说“工作台放开改页面”就放开。
// 2026-11-17 到 12-09 之间搭建时默认写的是 content：迁移 030_改动开关放开.sql 在升级时放开一次，升级脚本 upgrade.mjs 也会先放开。
// 网页“设置”里老板自己开关模块不受它管。删数据、盖文件这类动作各自的确认（--yes、--force、先预演）不归这个开关管，照旧。
import { get } from '../db.ts'
import { BadRequest } from './common.ts'

export type EditMode = 'content' | 'open'
export const EDIT_MODES: readonly EditMode[] = ['content', 'open']
/** 老板放开、收回时说的话（文档、提示、Codex 都用这两句） */
export const OPEN_SAY = '工作台放开改页面'
export const LOCK_SAY = '工作台回到只改内容'

export function editMode(): EditMode {
  return get<{ value: string }>("SELECT value FROM settings WHERE key = 'edit_mode'")?.value === 'content' ? 'content' : 'open'
}

export function lockedMessage(what: string): string {
  return `现在是“只改内容”：工作台里的事（进展、待办、日程、项目、资讯……）照常更新，${what}这类改工作台本身的事先不做。`
    + `老板要改，请他说一句“${OPEN_SAY}”（node server/cli.ts settings-set --edit open）；改完想收回，说“${LOCK_SAY}”（--edit content）`
}

/** 要改工作台本身前先调：只改内容时抛错，说清楚怎么放开 */
export function assertCanChangeWorkbench(what: string): void {
  if (editMode() === 'content') throw new BadRequest(lockedMessage(what))
}

/** 给 Codex 看的一句话（workbench_capabilities、命令行） */
export function editModeText(mode: EditMode = editMode()): string {
  return mode === 'content'
    ? `只改内容：只更新工作台里的内容；装模块、开关模块、改页面和功能先不做，老板说“${OPEN_SAY}”才放开`
    : `放开改（默认）：可以装模块、开关模块、改页面和功能（照样先跟老板说清楚改什么）；改程序前先读程序文件夹里的 AGENTS.md；老板说“${LOCK_SAY}”就只更新内容`
}
