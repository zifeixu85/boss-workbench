import { comparableStep, type UnifiedObject } from '@shared/object-detail'
import { KbInline } from '@/components/kb-inline'
import { SheetSection } from '@/components/sheet-shell'

/** 同一实际小节在现在 / 下一步中只出现一次；两边下一步相同时保留双来源说明。 */
export function KnowledgeSummary({ d, part }: { d: UnifiedObject; part: '现在' | '下一步' }) {
  const k = d.knowledge, next = d.core?.next || ''
  const names = k?.sectionNames ?? {}
  const shared = !!names.现在 && names.现在 === names.下一步
  const first = d.layout.tabs.flatMap((t) => t.sections).find((s) => s === '现在' || s === '下一步')
  const showKnowledge = !shared || part === first
  const sameNext = !!next && !!k?.next.length && comparableStep(k.next.map((n) => n.text).join('\n')) === comparableStep(next)
  const showCore = !!next && (part === '下一步' ? !sameNext || showKnowledge : shared && showKnowledge && sameNext)
  const isNext = part === '下一步' || shared
  const hasKnowledge = !!k && (isNext ? !!k.next.length : !!k.now)
  if (!showKnowledge && !showCore) return null
  return <SheetSection title={showKnowledge ? names[part] || part : '下一步'}>
    {showKnowledge && hasKnowledge && <div className={showCore && !sameNext ? 'mb-3' : undefined}>
      <p className="mb-1 text-xs text-muted-foreground">{sameNext && isNext ? '知识库与工作台一致' : '知识库'}</p>
      {isNext ? <ul className="grid gap-1 text-sm">{k!.next.map((n, i) => <li key={i} className={n.checkbox && n.done ? 'text-muted-foreground line-through' : ''}>
        {n.checkbox ? n.done ? '☑ ' : '□ ' : ''}<KbInline text={n.text} basePath={k!.path} />
      </li>)}</ul> : <KbInline text={k!.now} basePath={k!.path} />}
    </div>}
    {showCore && !sameNext && <div><p className="mb-1 text-xs text-muted-foreground">工作台</p><KbInline text={next} basePath={k?.path} /></div>}
    {showKnowledge && !hasKnowledge && !showCore && <p className="text-sm text-muted-foreground">{isNext ? '还没写下一步。' : '知识库里还没写现在的情况。'}</p>}
  </SheetSection>
}
