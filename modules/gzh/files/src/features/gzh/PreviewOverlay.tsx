// 单篇预览浮层：照小红书模块的全屏预览——深色遮罩，中间一台手机。顶上一条：白天 / 黑夜、“样式”（点开从右侧展开样式编辑，默认收着）、
// 复制到公众号、关掉。Esc 先收起样式编辑，再按一次关掉；点空白处关掉。2026-12-08 A梦 定。归属：公众号写作模块。
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { Copy, Moon, Palette, Sun, X } from 'lucide-react'
import { describeStyle } from '@shared/gzh/theme-config.ts'
import type { StyleConfig } from '@shared/gzh/theme-types.ts'
import { PhonePreview, type ArticleProps } from './PhonePreview'
import { StyleEditor } from './StyleEditor'

interface Props {
  article: ArticleProps
  style: StyleConfig
  onStyle: (s: StyleConfig) => void
  styleSaving?: boolean
  /** 打开时就展开样式编辑（从写作页的“改样式”进来） */
  editOpen?: boolean
  copying: boolean
  onCopy: () => void
  onClose: () => void
}

// 下拉（Radix Select）开着时 Esc 只关下拉：它先收起再冒泡到这里，所以看按键是不是从下拉里来的
const fromPopup = (e: KeyboardEvent) => e.target instanceof Element && !!e.target.closest('[role="listbox"], [data-radix-popper-content-wrapper]')

export function PreviewOverlay({ article, style, onStyle, styleSaving, editOpen = false, copying, onCopy, onClose }: Props) {
  const [dark, setDark] = useState(false)
  const [editing, setEditing] = useState(editOpen)
  const box = useRef<HTMLDivElement>(null)
  const editingRef = useRef(editing)
  editingRef.current = editing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || fromPopup(e)) return
      e.preventDefault()
      if (editingRef.current) setEditing(false); else onClose()
    }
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
    const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }
  const outside = (e: ReactMouseEvent) => { if (e.target === e.currentTarget) onClose() }
  return createPortal(
    <div ref={box} tabIndex={-1} onKeyDown={trap} className="gzh-po" role="dialog" aria-modal="true" aria-label="单篇预览" onClick={outside}>
      <div className="gzh-po__bar">
        <div className="gzh-po__seg" role="group" aria-label="白天或黑夜">
          <button type="button" aria-pressed={!dark} onClick={() => setDark(false)}><Sun className="size-3.5" />白天</button>
          <button type="button" aria-pressed={dark} onClick={() => setDark(true)} title="照微信深色模式的近似效果"><Moon className="size-3.5" />黑夜</button>
        </div>
        <button type="button" className="gzh-po__pill" aria-expanded={editing} onClick={() => setEditing(!editing)} title={editing ? '收起样式编辑（Esc）' : '改样式、主题色、顶部卡片、封面'}>
          <Palette className="size-3.5 shrink-0" /><span>{describeStyle(style)}</span>
        </button>
        <button type="button" className="gzh-po__copy" disabled={!article.result || copying} onClick={onCopy} title="复制带样式的正文，去公众号后台新建图文、粘贴">
          <Copy className="size-3.5" />{copying ? '复制中…' : '复制到公众号'}
        </button>
        <button type="button" className="gzh-po__close" aria-label="关掉预览（Esc）" title="关掉预览（Esc）" onClick={onClose}><X className="size-4" /></button>
      </div>
      <div className="gzh-po__body" onClick={outside}>
        <PhonePreview {...article} dark={dark} />
        {editing && <div className="gzh-po__edit"><StyleEditor style={style} onChange={onStyle} disabled={styleSaving} /></div>}
      </div>
    </div>,
    document.body,
  )
}
