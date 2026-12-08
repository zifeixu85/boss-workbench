// 预览浮层：照小红书模块的全屏预览做——深色遮罩上只放一台手机；顶上一条细栏（当前样式、复制到公众号、关掉），
// 底下固定一排样式样张，点一下手机里立刻换。Esc 或点空白处关掉。2026-12-08 A梦 要求。归属：公众号写作模块。
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Copy, X } from 'lucide-react'
import { describeStyle } from '@shared/gzh/theme-config.ts'
import type { StyleConfig } from '@shared/gzh/theme-types.ts'
import { StyleThumbs } from './StyleThumbs'

interface Props {
  style: StyleConfig
  onStyle: (s: StyleConfig) => void
  styleSaving?: boolean
  canCopy: boolean
  copying: boolean
  onCopy: () => void
  onClose: () => void
  children: ReactNode
}

export function PreviewOverlay({ style, onStyle, styleSaving, canCopy, copying, onCopy, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const back = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; back?.focus?.({ preventScroll: true }) }
  }, [onClose])
  // Tab 键只在浮层里转
  const trap = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !box.current) return
    const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled])')].filter((el) => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  const outside = (e: ReactMouseEvent) => { if (e.target === e.currentTarget) onClose() }
  return createPortal(
    <div ref={box} tabIndex={-1} onKeyDown={trap} className="gzh-po" role="dialog" aria-modal="true" aria-label="公众号预览" onClick={outside}>
      <div className="gzh-po__bar">
        <span className="gzh-po__label">{describeStyle(style)}</span>
        <button type="button" className="gzh-po__copy" disabled={!canCopy || copying} onClick={onCopy} title="复制带样式的正文，去公众号后台新建图文、粘贴">
          <Copy className="size-3.5" />{copying ? '复制中…' : '复制到公众号'}
        </button>
        <button type="button" className="gzh-po__close" aria-label="关掉预览（Esc）" title="关掉预览（Esc）" onClick={onClose}><X className="size-4" /></button>
      </div>
      <div className="gzh-po__body" onClick={outside}>{children}</div>
      <div className="gzh-po__foot"><StyleThumbs style={style} onChange={onStyle} disabled={styleSaving} dark /></div>
    </div>,
    document.body,
  )
}
