// 某个地址的页面在不在（装进来的模块登记的页面）。核心里有些“更多”链接指向模块包才有的页面
// （跟进清单、应收款在“大客户管理”里）：页面没装就退回核心自己的页面，或者这一块不显示。核心不认模块名字，只认地址。
import { MODULE_ROUTES } from './modules.routes.gen'

const PATHS = new Set(MODULE_ROUTES.map((r) => `/${r.path ?? ''}`))
export const pageInstalled = (to: string): boolean => PATHS.has(to.split('?')[0])
/** 页面在就去那儿，不在就去 fallback */
export const pageOr = (to: string, fallback: string): string => (pageInstalled(to) ? to : fallback)
