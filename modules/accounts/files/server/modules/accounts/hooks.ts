// 往核心登记的接入点（module.json 的 server.hooks）：菜单角标、今日概况里“大客户该谁动”那一段。启动时就加载，所以只放这两样。
import type { ModuleHooks } from '../../module-types.ts'
import { stuck, stuckLines } from './service.ts'

export const accountsHooks: ModuleHooks = {
  // 角标：该我们动、约的日子已经到了的大客户有几家
  badges: () => {
    const n = stuck().groups.filter((g) => g.kind !== '对方').flatMap((g) => g.clients).filter((c) => (c.overdue ?? -1) >= 0).length
    const out: Record<string, number> = {}
    if (n) out.accounts = n
    return out
  },
  today: () => {
    const s = stuck()
    if (!s.total) return { title: '大客户：该谁动', lines: ['还没有标成大客户的联系人'], brief: null }
    const mine = s.groups.find((g) => g.kind === '我')?.clients.length ?? 0
    return { title: '大客户：该谁动', lines: stuckLines(s), brief: mine ? `${mine} 家大客户该你动` : null }
  },
}
