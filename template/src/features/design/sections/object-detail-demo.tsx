import { useState } from 'react'
import { ObjectDetailTabs } from '@/components/object-detail-tabs'
import { DetailSheet, SheetSection } from '@/components/sheet-shell'
import { StatusBadge } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Markdown } from '@/components/markdown'
import { sectionCount } from '@/features/objects/detail-counts'
import { DEFAULT_TABS } from '@shared/object-layout'

const cards = [{ label: '截止', value: '12 月 9 日', hint: '还有 3 天' }, { label: '没做完的待办', value: '2 件' }, { label: '最近更新', value: '今天' }, { label: '下个节点', value: '演示体验', hint: '12 月 5 日' }]
const tabs = [...DEFAULT_TABS, { id: 'section-课程安排', label: '课程安排', sections: ['课程安排'] }]
const samples: Record<string, string> = { 现在: '春芽体验课的练习材料已准备好。', 下一步: '知识库：试做练习。工作台：确认演示顺序。两边分别保留。', 在等谁: '等体验者反馈。', 目标: '让第一次用的人也能完成练习。', 往来记录: '- 12 月 1 日 · 体验反馈\n- 12 月 2 日 · AI 整理材料。', 待办: '- 检查练习材料\n- 确认演示顺序。', 来源: '- 知识库原文\n- 练习材料', 课程安排: '| 课程 | 时间 |\n|---|---|\n| 体验练习 | 周三晚上 |\n| 交流反馈 | 周五晚上 |' }
const content = <ObjectDetailTabs cards={cards} tabs={tabs.map((t) => ({ ...t, count: t.id === 'overview' ? undefined : t.sections.reduce((n, key) => n + (sectionCount(samples[key] ?? '') ?? 0), 0) }))} renderSection={(key) => <SheetSection title={key}><Markdown source={samples[key] ?? '还没有这方面的记录。'} /></SheetSection>} />
export function ObjectDetailDemo() {
  const [open, setOpen] = useState(false)
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}>打开分页签抽屉</Button>
    <div className="@container mt-4 min-w-0 max-w-[560px] rounded-xl border bg-card p-4">
      <h3 className="text-lg font-semibold">春芽体验课（虚构）</h3>
      <div className="my-3 flex items-center gap-2 text-xs text-muted-foreground"><StatusBadge value="进行中" />负责人 小岚</div>
      {content}
    </div>
    <DetailSheet open={open} onClose={() => setOpen(false)} title="春芽体验课（虚构）" eyebrow="项目" meta={<><StatusBadge value="进行中" />负责人 小岚</>}>
      {content}
    </DetailSheet>
  </>
}
