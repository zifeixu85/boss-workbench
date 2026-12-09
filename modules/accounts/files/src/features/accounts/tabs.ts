// 大客户管理几页共用的页签：就是菜单里这个模块的子页面（module.json 的 nav）
import { NAV } from '@/app/nav'

export const ACCOUNT_TABS = NAV.find((n) => n.key === 'accounts')?.children ?? []
