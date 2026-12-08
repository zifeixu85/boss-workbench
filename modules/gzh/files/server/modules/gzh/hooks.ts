// 这个模块往核心登记的接入点（module.json 的 server.hooks）：服务端和命令行启动时就加载，所以这里只放轻的。
// 只有今日概况里的一段：在写的几篇、定稿待发的几篇；都没有就不出现。不加重点卡、不加提醒。归属：公众号写作模块。
import type { ModuleHooks } from '../../module-types.ts'
import { all } from '../../db.ts'

export const gzhHooks: ModuleHooks = {
  today: () => {
    const rows = all<{ title: string; status: string }>(`SELECT title, status FROM gzh_articles WHERE status IN ('写稿中', '定稿') ORDER BY updated_at DESC LIMIT 20`)
    if (!rows.length) return null
    const writing = rows.filter((r) => r.status === '写稿中')
    const ready = rows.filter((r) => r.status === '定稿')
    return {
      title: '公众号',
      lines: [
        ...(ready.length ? [`定稿待发 ${ready.length} 篇：${ready.slice(0, 3).map((r) => `《${r.title}》`).join('、')}`] : []),
        ...(writing.length ? [`在写 ${writing.length} 篇：${writing.slice(0, 3).map((r) => `《${r.title}》`).join('、')}`] : []),
      ],
      brief: ready.length ? `公众号 ${ready.length} 篇定稿待发` : null,
    }
  },
}
