// 全屏预览：深色遮罩上只放一台手机，顶上一条细栏切发现页 / 笔记页、看发布前检查、关掉。
// 窄屏（Codex 右侧、手机）点“预览”或打开有稿子的一篇时默认就是它；宽屏在预览页签里点“全屏看”。2026-12-05 A梦要求。归属：小红书内容模块。
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ListChecks, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useChecks } from '../lib'
import { PhonePreview, type PhoneView } from '../phone/PhonePreview'
import { ChecksPanel, verdictOf } from '../ChecksPanel'
import { XhsPreviewName } from '../account-name'
import type { AiCheck, Draft, Piece } from '../types'

export function PreviewOverlay({ draft, piece, ai, dirty, onClose }: { draft: Draft; piece: Piece; ai?: AiCheck | null; dirty?: boolean; onClose: () => void }) {
  const [view, setView] = useState<PhoneView>('笔记页')
  const [checksOpen, setChecksOpen] = useState(false)
  const checks = useChecks(draft, piece.scheduled_date)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  const tone = checks ? (checks.blocks ? 'is-block' : checks.warns ? 'is-warn' : 'is-ok') : ''
  return createPortal(
    <div className="xhs-po" role="dialog" aria-modal="true" aria-label="手机预览" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="xhs-po-bar">
        <div className="xhs-po-seg" role="group" aria-label="手机画面">
          {(['笔记页', '发现页'] as PhoneView[]).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
        </div>
        {checks && (
          <button type="button" className={cn('xhs-po-check', tone)} aria-expanded={checksOpen} onClick={() => setChecksOpen(!checksOpen)}>
            <ListChecks className="size-3.5" />{verdictOf(checks)}
          </button>
        )}
        <button type="button" className="xhs-po-close" aria-label="关掉预览（Esc）" title="关掉预览（Esc）" onClick={onClose}><X className="size-4" /></button>
      </div>
      <div className="xhs-po-body" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
        <XhsPreviewName.Provider value={piece.account || ''}>
          <PhonePreview account={piece.account} draft={draft} view={view} selfNote={piece.note_id} className="xhs-po-phone" />
        </XhsPreviewName.Provider>
        {checksOpen && <div className="xhs-po-checks"><ChecksPanel checklist checks={checks} ai={ai} dirty={dirty} /></div>}
      </div>
    </div>,
    document.body,
  )
}
