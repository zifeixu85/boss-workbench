// 复制到公众号：把排好的 HTML 写进剪贴板（富文本 + 纯文字两份）。做法照 A梦 公众号写作 Skill 的编辑器：
// 图片先转成 data: 地址跟着剪贴板走（工作台的图是本机地址，公众号后台拿不到）；样式本来就全写在行内，不带 class / id。
// 浏览器不让写剪贴板时退回“选中一块再复制”的老办法；都不行就报错，不拿纯文字冒充富文本。归属：公众号写作模块。
import { withImages, assetUrl, type RenderResult } from '@shared/gzh/render.ts'

const MAX_IMAGE = 8 * 1024 * 1024

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: 'same-origin', referrerPolicy: 'no-referrer' })
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.type.startsWith('image/') || blob.size > MAX_IMAGE) return null
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export interface CopyOutcome { images: number; missing: number }

/** 正文 HTML：图片换成 data: 地址（换不了的用原地址，https 的公众号后台会自己转存） */
export async function htmlForClipboard(result: RenderResult): Promise<{ html: string; outcome: CopyOutcome }> {
  const urls = result.images.map((img) => assetUrl(img.src))
  const data = await Promise.all(urls.map((u) => (u ? toDataUrl(u) : Promise.resolve(null))))
  let missing = 0
  const html = withImages(result.html, result.images, (src) => {
    const i = result.images.findIndex((x) => x.src === src)
    const hit = i >= 0 ? data[i] : null
    if (hit) return hit
    const url = assetUrl(src)
    if (!url || url.startsWith('/')) { missing++; return null }
    return url
  })
  return { html, outcome: { images: result.images.length, missing } }
}

function legacyCopy(html: string): boolean {
  const box = document.createElement('div')
  box.contentEditable = 'true'
  box.style.position = 'fixed'
  box.style.left = '-9999px'
  box.innerHTML = html
  document.body.appendChild(box)
  const range = document.createRange()
  range.selectNodeContents(box)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
  let ok = false
  try { ok = document.execCommand('copy') } catch { ok = false }
  sel?.removeAllRanges()
  box.remove()
  return ok
}

/** 写进剪贴板；失败抛错（页面上提示换浏览器或再点一次） */
export async function copyToWechat(result: RenderResult): Promise<CopyOutcome> {
  const { html, outcome } = await htmlForClipboard(result)
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([result.plain], { type: 'text/plain' }),
      })])
      return outcome
    } catch { /* 退回老办法 */ }
  }
  if (legacyCopy(html)) return outcome
  throw new Error('浏览器没让写剪贴板：点一下页面再试，或换 Chrome / Edge')
}
