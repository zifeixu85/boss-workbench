/** 对象详情布局协议：四个基础页签一直保留，空内容显示说明；扩展页签遵守相同规则。 */
export type DetailTab = { id: string; label: string; sections: string[]; count?: number }
export type DetailCard = { label: string; value: string }
export type ObjectLayout = { type: string; base: 'project' | 'client' | 'object'; tabs: DetailTab[]; cards: DetailCard[]; warnings: string[] }
export type DetailExtension = { type: string; tabs?: DetailTab[]; cards?: DetailCard[] }
export const DEFAULT_TABS: DetailTab[] = [
  { id: 'overview', label: '概览', sections: ['现在', '下一步', '在等谁', '目标'] },
  { id: 'timeline', label: '时间线', sections: ['往来记录'] },
  { id: 'agenda', label: '待办与日程', sections: ['待办', '日程', '里程碑', '答应的事', '回款', '客户业务'] },
  { id: 'files', label: '文件', sections: ['来源'] },
]
export const PROJECT_CARDS: DetailCard[] = [{ label: '截止', value: '截止' }, { label: '没做完的待办', value: '待办数' }, { label: '最近更新', value: '最近更新' }, { label: '下个节点', value: '下个节点' }]
export const CLIENT_CARDS: DetailCard[] = [{ label: '阶段', value: '阶段' }, { label: '上次联系', value: '上次联系' }, { label: '下次跟进', value: '下次跟进' }, { label: '答应了还没做到', value: '未兑现数' }]
export const OBJECT_CARDS: DetailCard[] = [{ label: '状态', value: '阶段' }, { label: '最近更新', value: '最近更新' }, { label: '没做完的待办', value: '待办数' }]
/** 自动页签的 id 由标准小节名决定，改显示叫法不改变直达地址。 */
export const sectionTabId = (section: string) => `section-${section}`
export function selectedDetailTab(raw: string | null, tabs: readonly DetailTab[]): string {
  const legacy: Record<string, string> = { log: 'timeline', promises: 'agenda', orders: 'agenda', care: 'agenda' }
  const wanted = raw ? legacy[raw] ?? raw : 'overview'
  return tabs.some((t) => t.id === wanted) ? wanted : tabs[0]?.id ?? 'overview'
}
