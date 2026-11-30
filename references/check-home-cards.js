/* 在驾驶舱首页控制台粘贴本文件。缩放/换宽度/滚到列表底部后可再次调用 checkHomeCards()。
 * 只读 DOM；不改数据或页面。滚动容器里被裁掉的条目不是破页，计算时扣掉中间祖先的裁切。
 * 不扣卡片自身的裁切：标题/底部被挤到卡片外（即使 overflow-hidden 隐藏了）仍报错。
 */
window.checkHomeCards = function checkHomeCards() {
  const root = document.querySelector('[data-slot="home-cards"]')
  if (!root) { console.warn('没有找到驾驶舱首页；请先确认已升级并打开 /。'); return null }
  const cards = [...root.querySelectorAll('[data-home-card]')]
  const results = cards.map((card, index) => {
    const bounds = card.getBoundingClientRect()
    const title = card.querySelector('h2')?.textContent?.trim() || card.getAttribute('aria-label') || `卡片 ${index + 1}`
    let bottom = 0, right = 0, left = 0
    const offenders = []
    for (const child of card.querySelectorAll('*')) {
      if (child.closest('[data-home-card]') !== card || child.closest('[hidden], [aria-hidden="true"], .sr-only')) continue
      const style = getComputedStyle(child)
      if (style.display === 'none' || style.visibility === 'hidden') continue
      const box = child.getBoundingClientRect()
      if (!box.width || !box.height) continue
      let visible = { top: box.top, bottom: box.bottom, left: box.left, right: box.right }
      for (let ancestor = child.parentElement; ancestor && ancestor !== card; ancestor = ancestor.parentElement) {
        const css = getComputedStyle(ancestor), clip = ancestor.getBoundingClientRect()
        if (/auto|scroll|hidden|clip/.test(css.overflowY)) {
          visible.top = Math.max(visible.top, clip.top); visible.bottom = Math.min(visible.bottom, clip.bottom)
        }
        if (/auto|scroll|hidden|clip/.test(css.overflowX)) {
          visible.left = Math.max(visible.left, clip.left); visible.right = Math.min(visible.right, clip.right)
        }
      }
      if (visible.bottom <= visible.top || visible.right <= visible.left) continue
      const b = Math.max(0, visible.bottom - bounds.bottom)
      const r = Math.max(0, visible.right - bounds.right), l = Math.max(0, bounds.left - visible.left)
      bottom = Math.max(bottom, b); right = Math.max(right, r); left = Math.max(left, l)
      if (Math.max(b, r, l) > 1) offenders.push({ element: child, bottom: b, right: r, left: l })
    }
    return { title, height: Math.round(bounds.height), bottom: Math.ceil(bottom), right: Math.ceil(right), left: Math.ceil(left), offenders }
  })
  const overflow = results.filter(r => r.offenders.length)
  console.table(results.map(({ offenders, ...r }) => ({ ...r, result: offenders.length ? '超出' : '未超出' })))
  if (overflow.length) console.warn('卡片布局超出（像素，容差 1px）：', overflow)
  else console.info(`检查 ${cards.length} 张卡片，宽 ${window.innerWidth}px：未发现布局超出。`)
  return { width: window.innerWidth, checked: cards.length, overflow, results }
}
window.checkHomeCards()
