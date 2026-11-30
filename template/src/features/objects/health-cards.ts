import type { UnifiedObject } from '@shared/object-detail'
import type { ObjectHealthCard } from '@/components/object-detail-tabs'
import { relDay, shortDate } from '@/lib/format'

export function healthCards(d: UnifiedObject): ObjectHealthCard[] {
  const c = d.core, k = d.knowledge
  const dates = [c?.updated, k?.updated, ...d.timeline.map((t) => t.at)].filter((s): s is string => !!s && Number.isFinite(Date.parse(s))).sort()
  const last = dates.at(-1)
  const idle = last ? Math.max(0, Math.floor((Date.now() - new Date(last).getTime()) / 86400000)) : null
  const due = c?.due || k?.fields.截止
  const next = d.milestones.find((m) => m.status !== '完成')
  const values: Record<string, ObjectHealthCard> = {
    截止: { label: '', value: due ? shortDate(due) : '未定', hint: due ? relDay(due) : undefined },
    待办数: { label: '', value: c ? `${d.todos.filter((t) => !['完成', '取消'].includes(t.status)).length} 件` : '未关联', hint: c ? '工作台里还没做完的' : '还没有工作台记录' },
    最近更新: { label: '', value: idle === null || !Number.isFinite(idle) ? '未记录' : idle === 0 ? '今天' : `${idle} 天没动`, hint: last ? shortDate(last) : undefined, tone: idle !== null && idle > 7 ? 'warn' : undefined },
    下个节点: { label: '', value: next?.title ?? '未定', hint: next ? shortDate(next.date) : undefined },
    阶段: { label: '', value: k?.status || c?.status || '未记录' },
    上次联系: { label: '', value: c?.lastContact ? shortDate(c.lastContact) : k?.fields.上次联系 || '未记录' },
    下次跟进: { label: '', value: c?.nextFollow ? shortDate(c.nextFollow) : k?.fields.下次跟进 || '未定', hint: c?.nextFollow ? relDay(c.nextFollow) : undefined },
    未兑现数: { label: '', value: c ? `${d.promises.filter((p) => p.status === '待兑现').length} 件` : '未关联', hint: c ? '答应了还没做到的' : '还没有工作台记录' },
  }
  return d.layout.cards.map((card) => ({ ...(values[card.value] ?? { value: d.sections[card.value] || k?.fields[card.value.replace(/^字段[:：]/, '')] || '未记录' }), label: card.label }))
}
