// 全屏预览：深色遮罩上只放一台手机，顶上一条细栏切发现页 / 笔记页、看发布前检查、关掉。
// 窄屏（Codex 右侧、手机）点“预览”或打开有稿子的一篇时默认就是它；宽屏在预览页签里点“全屏看”。
// 宽屏（≥900px）笔记页按电脑上的样子排：左图右文、只滚右栏、不套手机壳；还能切回手机看。2026-12-05 A梦要求。归属：小红书内容模块。
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ListChecks, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useChecks } from '../lib'
import { PhonePreview } from '../phone/PhonePreview'
import { DesktopNote } from '../phone/DesktopNote'
import { ChecksPanel, verdictOf } from '../ChecksPanel'
import { XhsPreviewName } from '../account-name'
import type { AiCheck, Draft, Piece } from '../types'

const WIDE = '(min-width: 900px)'
const subscribeWide = (cb: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false)
type View = '笔记页' | '手机' | '发现页'
const TIPS: Record<View, string> = { 笔记页: '点开这篇时读者看到的样子', 手机: '在手机上点开这篇的样子', 发现页: '在发现页一堆笔记里的样子' }

export function PreviewOverlay({ draft, piece, ai, dirty, onClose }: { draft: Draft; piece: Piece; ai?: AiCheck | null; dirty?: boolean; onClose: () => void }) {
  const wide = useWide()
  const [picked, setView] = useState<View>('笔记页')
  const view: View = !wide && picked === '手机' ? '笔记页' : picked
  const desk = wide && view === '笔记页'
  const [checksOpen, setChecksOpen] = useState(false)
  const checks = useChecks(draft, piece.scheduled_date, piece.account)
  const box = useRef<HTMLDivElement>(null)
  // Esc 先收起检查面板，再按一次才关预览
  const checksRef = useRef(checksOpen)
  checksRef.current = checksOpen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (checksRef.current) setChecksOpen(false); else onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // 打开时把焦点移进预览，关掉后还给原来的按钮
    const back = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }) }
  }, [onClose])
  // Tab 键只在预览里转，不跑到底下的页面
  const trap = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !box.current) return
    const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  const tone = checks ? (checks.blocks ? 'is-block' : checks.warns ? 'is-warn' : 'is-ok') : ''
  return createPortal(
    <div ref={box} tabIndex={-1} onKeyDown={trap} className={cn('xhs-po', desk && 'is-desk')} role="dialog" aria-modal="true" aria-label="笔记预览" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="xhs-po-bar">
        <div className="xhs-po-seg" role="group" aria-label="手机画面">
          {(wide ? ['笔记页', '手机', '发现页'] as View[] : ['笔记页', '发现页'] as View[]).map((v) => <button key={v} type="button" aria-pressed={view === v} title={TIPS[v]} onClick={() => setView(v)}>{v}</button>)}
        </div>
        {checks && (
          <button type="button" className={cn('xhs-po-check', tone)} aria-expanded={checksOpen} title={checksOpen ? '收起发布前检查（Esc）' : '看发布前检查'} onClick={() => setChecksOpen(!checksOpen)}>
            <ListChecks className="size-3.5" />{verdictOf(checks)}
          </button>
        )}
        <button type="button" className="xhs-po-close" aria-label="关掉预览（Esc）" title="关掉预览（Esc）" onClick={onClose}><X className="size-4" /></button>
      </div>
      <div className="xhs-po-body" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
        <XhsPreviewName.Provider value={piece.account || ''}>
          {desk ? <DesktopNote account={piece.account} draft={draft} className="xhs-po-desk" />
            : <PhonePreview account={piece.account} draft={draft} view={view === '发现页' ? '发现页' : '笔记页'} selfNote={piece.note_id} className="xhs-po-phone" />}
        </XhsPreviewName.Provider>
        {checksOpen && <div className="xhs-po-checks"><ChecksPanel checklist checks={checks} ai={ai} dirty={dirty} /></div>}
      </div>
    </div>,
    document.body,
  )
}
