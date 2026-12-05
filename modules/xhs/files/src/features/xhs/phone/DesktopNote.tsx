// 电脑上看一篇笔记：左边图片轮播，右边标题、正文、话题和评论，只有右边滚动。不套手机外壳。
// 全屏预览在宽屏（≥900px）默认用它；窄屏仍用手机笔记页。2026-12-05 A梦要求。归属：小红书内容模块。
import { useContext, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { slidesOf } from './Cover'
import { Bubble, Comments, Heart, Star, xhsNum, type PhoneDraft, type PhoneStats } from './PhonePreview'
import { useXhsName, XhsPreviewName as Profile } from '../account-name'
import type { Comment } from '../types'
import './phone.css'

function Gallery({ d }: { d: PhoneDraft }) {
  const xhs = useContext(Profile)
  const slides = slidesOf({ ...d, title: d.title }, xhs)
  const [at, setAt] = useState(0)
  const n = slides.length
  const cur = Math.min(at, n - 1)
  const go = (step: number) => setAt((cur + step + n) % n)
  useEffect(() => {
    if (n < 2) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((i) => (Math.min(i, n - 1) - 1 + n) % n) }
      if (e.key === 'ArrowRight') { e.preventDefault(); setAt((i) => (Math.min(i, n - 1) + 1) % n) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [n])
  return (
    <div className="xp-desk-media">
      <div className="xp-desk-gallery">
        <div className="xp-gallery-track" style={{ transform: `translateX(-${cur * 100}%)` }}>{slides}</div>
        {/* 点图片左半边上一张、右半边下一张 */}
        {n > 1 && <><span className="xp-desk-zone is-prev" aria-hidden onClick={() => go(-1)} /><span className="xp-desk-zone is-next" aria-hidden onClick={() => go(1)} /></>}
        {n > 1 && <>
          <span className="xp-count">{cur + 1}/{n}</span>
          <button type="button" className="xp-desk-arrow is-prev" aria-label="上一张（←）" title="上一张（←）" onClick={() => go(-1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M15 5l-7 7 7 7" /></svg></button>
          <button type="button" className="xp-desk-arrow is-next" aria-label="下一张（→）" title="下一张（→）" onClick={() => go(1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M9 5l7 7-7 7" /></svg></button>
          <div className="xp-desk-dots">{slides.map((_, i) => <button key={i} type="button" className={i === cur ? 'on' : ''} aria-label={`第 ${i + 1} 张`} aria-current={i === cur} onClick={() => setAt(i)} />)}</div>
        </>}
      </div>
    </div>
  )
}

export function DesktopNote({ draft: d, stats = null, comments = [], account, className }: {
  draft: PhoneDraft; stats?: PhoneStats; comments?: Comment[]; account?: string | null; className?: string
}) {
  const fallback = useXhsName()
  const name = account || fallback
  return (
    <Profile.Provider value={name}>
      <div className={cn('xp xp-desk', className)}>
        <Gallery key={d.cover_text + d.pages.length} d={d} />
        <div className="xp-desk-side">
          <div className="xp-desk-head">
            <span className="xp-avatar abc">{name.slice(0, 1)}</span>
            <span className="xp-nav-name">{name}</span>
            <span className="xp-follow">关注</span>
          </div>
          <div className="xp-desk-scroll">
            <div className="xp-note">
              <h3>{d.title || '（还没有标题）'}</h3>
              <p>{d.body || '正文还空着。'}</p>
              {d.tags.length > 0 && <div className="xp-tags">{d.tags.map((t) => <span key={t}>#{t}</span>)}</div>}
              <div className="xp-meta">{stats ? stats.date.slice(5) : '编辑于 刚刚'}</div>
            </div>
            <Comments total={stats?.comments ?? 0} items={comments} />
          </div>
          <div className="xp-bottom">
            <span className="xp-say">说点什么…</span>
            <span className="xp-act"><Heart />{stats ? xhsNum(stats.likes) : '赞'}</span>
            <span className="xp-act"><Star />{stats ? xhsNum(stats.saves) : '收藏'}</span>
            <span className="xp-act"><Bubble />{stats ? xhsNum(stats.comments) : '评论'}</span>
          </div>
        </div>
      </div>
    </Profile.Provider>
  )
}
