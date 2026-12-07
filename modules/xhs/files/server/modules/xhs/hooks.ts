// 这个模块往核心登记的接入点（module.json 的 server.hooks）：服务端和命令行启动时就加载，所以这里只放轻的。
// 今日页重点卡“小红书今天发什么”的数、今日概况里的一段、往“数据源与导入”登记的笔记数据导入目标、示例数据。归属：小红书内容模块。
import type { ModuleHooks } from '../../module-types.ts'
import { todayPlan } from './service.ts'
import { notesTarget } from './notes-import.ts'
import { xhsSeed } from './seed/content.ts'
import { isOn } from '../../services/modules.ts'

/** 没开经营时“数据”不占一级菜单（2026-12-08）：笔记数据从小红书底下进，指到数据源里那一条和它的导入；开着经营就在“经营 › 数据”里，不重复列 */
const IMPORT_NAV = { key: 'xhs-import', to: '/sources?source=src_xhs_notes', label: '笔记数据导入', icon: 'FileUp', section: '内容' }

export const xhsHooks: ModuleHooks = {
  home: { xhs: (day) => todayPlan(day) },
  today: (day) => {
    const plan = todayPlan(day)
    const post = plan.posts[0]
    return {
      title: '小红书今天发什么',
      lines: [
        ...plan.posts.map((p) => `${p.time ?? ''} ${p.title}（${p.status}${p.draft_status ? `，草稿${p.draft_status}` : ''}）`),
        ...(plan.topics_total ? [`今天的选题 ${plan.topics_total} 个，前三：${plan.topics.map((x) => x.title).join('；')}`] : []),
      ],
      brief: post ? `小红书 ${post.time ?? '今天'} 发《${post.title}》` : null,
    }
  },
  nav: () => (isOn('biz') ? [] : [IMPORT_NAV]),
  importTargets: [notesTarget],
  seed: xhsSeed,
}
