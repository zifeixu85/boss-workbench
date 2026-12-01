// 模块开关：哪些模块在导航、今日页、提醒和全局搜索里出现。服务端和网页共用这一份。
// id 和搭建确认页的模块 id 一致（Skill 的 references/模块目录.md）；导航里每一项用 module 字段指向这里的 id。
// 关掉只是“收起来”：代码和数据都留着，随时能打开。
// 设置里存成一个 settings 键 modules（逗号隔开的 id）；没存过 = 全部打开（老数据库、演示模式照旧）。
// 加一个新模块：有现成模块包的用 scripts/module.mjs add 装（2026-10-18，装进来的登记在 modules.gen.ts，排在知识库前面）；
// 自己在程序里写的，在 CORE_MODULES 里加一项，再在 src/app/nav.ts 的菜单项上写 module。
// 基础版（2026-10-15 A梦 定）：今日、项目、收件箱、知识库、设置每个工作台都有，有没有数据都在（没数据显示空状态和“新建”），
// 所以都是 required，关不掉。待办与日程 2026-12-01 起改成可选（A梦 定）：知识库里有待办或日程才默认打开，没有就先不放，以后想记再打开；
// 今日页没有它时照样显示（项目、收件箱、关注的那几块），见 src/features/today/TodayPage.tsx 的 has('tasks')。客户与跟进是业务模块：老板确实在维护客户，才按他的做法加进来；
// 经营搭建时不放（2026-10-13、10-18 A梦 定），以后要用再作为模块加。
// 基础版只带每个人都用得上的（2026-11-12 A梦 定）：小红书内容中心这类进阶模块不在模板里，做成模块包另外装（Skill 的 modules/README.md）。

import { INSTALLED_MODULES, INSTALLED_SETTINGS } from './modules.gen.ts'

export type ModuleDef = {
  id: string
  name: string
  /** 基础版：一定打开，不能关 */
  required?: boolean
  /** 打开它时自动带上的模块 */
  needs?: string[]
}

const CORE_MODULES: ModuleDef[] = [
  { id: 'today', name: '驾驶舱', required: true },
  { id: 'tasks', name: '待办与日程' },
  { id: 'projects', name: '项目', required: true },
  { id: 'inbox', name: '收件箱', required: true },
  { id: 'reminders', name: '提醒' },
  { id: 'clients', name: '客户与跟进' },
  { id: 'biz', name: '经营', needs: ['data'] },
  { id: 'data', name: '数据源与导入' },
  { id: 'kb', name: '知识库', required: true },
  { id: 'settings', name: '设置', required: true },
  { id: 'design', name: '组件规范' },
]

/** 核心模块 + 装进来的模块（装进来的排在知识库前面；和核心重名的不算） */
function withInstalled(installed: ModuleDef[]): ModuleDef[] {
  const extra = installed.filter((m) => !CORE_MODULES.some((c) => c.id === m.id))
  const at = CORE_MODULES.findIndex((m) => m.id === 'kb')
  return [...CORE_MODULES.slice(0, at), ...extra, ...CORE_MODULES.slice(at)]
}

export let MODULES: ModuleDef[] = withInstalled(INSTALLED_MODULES)
export let MODULE_IDS = MODULES.map((m) => m.id)

/** 服务端开着时又装了模块（server/modules-live.ts 发现清单变了）：换成新的一份。网页这边按构建时的清单 */
export function setInstalledModules(installed: ModuleDef[]) {
  MODULES = withInstalled(installed)
  MODULE_IDS = MODULES.map((m) => m.id)
}
/** 装进来的模块登记的设置项（module.json 的 settings）：设置页“基本信息”里多出来的输入框，命令行 settings-set --set 也认 */
export type ModuleSettingDef = { module: string; key: string; label: string; hint?: string; placeholder?: string; max: number }
export let MODULE_SETTINGS: ModuleSettingDef[] = INSTALLED_SETTINGS
export function setInstalledSettings(defs: ModuleSettingDef[]) { MODULE_SETTINGS = defs }
export const moduleName = (id: string) => MODULES.find((m) => m.id === id)?.name ?? id

/** 把“today, tasks、kb”这类写法拆成 id 列表（逗号、顿号、空格都行） */
export function splitIds(input: string | string[]): string[] {
  const parts = Array.isArray(input) ? input : input.split(/[\s,，、]+/)
  return [...new Set(parts.map((s) => s.trim()).filter(Boolean))]
}

/**
 * 整理一组要打开的模块：去重，补上必选的和依赖的，按 MODULES 的顺序排。
 * unknown 是模板里没有的 id（比如确认页里“搭好后加”的 money、team），由调用方决定怎么提示。
 */
export function normalizeModules(input: string | string[]) {
  const asked = splitIds(input)
  const unknown = asked.filter((id) => !MODULE_IDS.includes(id))
  const on = new Set(asked.filter((id) => MODULE_IDS.includes(id)))
  const added: string[] = []
  for (const m of MODULES) if (m.required && !on.has(m.id)) { on.add(m.id); added.push(m.id) }
  for (const m of MODULES) for (const dep of (on.has(m.id) ? m.needs ?? [] : [])) if (!on.has(dep)) { on.add(dep); added.push(dep) }
  return { ids: MODULE_IDS.filter((id) => on.has(id)), unknown, added }
}

/** 设置里存的值 → 打开着的模块。没存过（null、空）= 全部打开 */
export function enabledModules(stored: string | null | undefined): string[] {
  if (!stored || !stored.trim()) return [...MODULE_IDS]
  return normalizeModules(stored).ids
}

/** 关掉一个模块时，哪些打开着的模块还需要它（比如经营要“数据源与导入”） */
export function neededBy(id: string, on: string[]): string[] {
  return MODULES.filter((m) => on.includes(m.id) && m.needs?.includes(id)).map((m) => m.id)
}
