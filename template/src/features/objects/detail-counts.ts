import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import { kbMarkdown } from '@shared/kb-links'
import type { DetailTab } from '@shared/object-layout'
import type { UnifiedObject } from '@shared/object-detail'

const markdown = unified().use(remarkParse).use(remarkGfm)
/** 与正文相同的 GFM 语法；只数顶层列表项和表格数据行，子列表是父条目的说明。 */
export function sectionCount(text: string): number | undefined {
  const blocks = markdown.parse(kbMarkdown(text)).children
  const collections = blocks.filter((b) => b.type === 'list' || b.type === 'table')
  if (!collections.length) return undefined
  return collections.reduce((n, b) => n + (b.type === 'list' ? b.children.length : b.type === 'table' ? Math.max(0, b.children.length - 1) : 0), 0)
}

/** 返回的数组直接用于正文和数字；不为数字请求另一个接口。 */
export function agendaItems<T extends { status: string }, E extends { status: string; date: string; allDay?: boolean }, M extends { status: string }, P extends { status: string }>(
  rows: { todos: T[]; events: E[]; milestones: M[]; promises: P[] }, now: Date,
) {
  const split = <R,>(items: R[], active: (item: R) => boolean) => ({ active: items.filter(active), history: items.filter((x) => !active(x)) })
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return {
    todos: split(rows.todos, (t) => !['完成', '取消'].includes(t.status)),
    events: split(rows.events, (e) => !['完成', '取消'].includes(e.status) && Number.isFinite(new Date(e.date).getTime()) && (e.allDay || /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date.slice(0, 10) >= day : new Date(e.date).getTime() >= now.getTime())),
    milestones: split(rows.milestones, (m) => !['完成', '取消'].includes(m.status)),
    promises: split(rows.promises, (p) => p.status === '待兑现'),
  }
}

export function countedTabs(d: UnifiedObject, agenda: ReturnType<typeof agendaItems>): DetailTab[] {
  const counts: Record<string, number | undefined> = {
    往来记录: d.timeline.length, 来源: (d.knowledge?.files.length ?? 0) + (d.knowledge?.artifacts?.length ?? 0),
    待办: agenda.todos.active.length, 日程: agenda.events.active.length,
    里程碑: agenda.milestones.active.length, 答应的事: agenda.promises.active.length,
  }
  // 基础文本、回款、客户业务不混进待办数；字段本身也不算条目。
  const textOnly = new Set(['现在', '下一步', '在等谁', '目标', '回款', '客户业务'])
  return d.layout.tabs.map((tab) => {
    if (tab.id === 'overview') return { ...tab, count: undefined }
    if (Number.isInteger(tab.count) && tab.count! >= 0) return tab
    const values = [...new Set(tab.sections)].map((key) => key in counts ? counts[key]
      : textOnly.has(key) || /^字段[:：]/.test(key) ? undefined : sectionCount(d.sections[key] ?? ''))
    return { ...tab, count: values.some((n) => n !== undefined) ? values.reduce<number>((n, x) => n + (x ?? 0), 0) : undefined }
  })
}
