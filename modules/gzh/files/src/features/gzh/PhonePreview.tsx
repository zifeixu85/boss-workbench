// 手机预览：照公众号文章页画（标题、作者 · 公众号名 · 日期、正文），正文就是复制出去的那份 HTML。
// 正文 HTML 由 shared/gzh/render.ts 生成：文字全部转义、原始 HTML 丢掉、图片地址只认工作台的图和 https，所以能直接放进页面。归属：公众号写作模块。
import { useMemo } from 'react'
import { withImages, assetUrl, type RenderResult } from '@shared/gzh/render.ts'
import './phone-preview.css'

export function PhonePreview({ title, author, account, date, result }: { title: string; author: string; account: string; date: string; result: RenderResult | null }) {
  const html = useMemo(() => (result ? withImages(result.html, result.images, assetUrl) : ''), [result])
  return (
    <div className="gzh-phone" aria-label="公众号手机预览">
      <div className="gzh-phone__screen">
        <div className="gzh-phone__bar" aria-hidden><span>9:41</span><span>●●● ▮</span></div>
        <div className="gzh-phone__nav" aria-hidden><span>✕</span><span>···</span></div>
        <div className="gzh-phone__scroll">
          {result ? (
            <article className="gzh-phone__article">
              <h1 className="gzh-phone__title">{title || '（还没有标题）'}</h1>
              <p className="gzh-phone__meta">
                {author && <span>{author}</span>}
                <span className="gzh-phone__meta-account">{account || '公众号名称'}</span>
                <span>{date}</span>
              </p>
              <div className="gzh-phone__body" dangerouslySetInnerHTML={{ __html: html }} />
              <p className="gzh-phone__foot">阅读 · 在看（预览，不是真实数据）</p>
            </article>
          ) : (
            <p className="gzh-phone__empty">正文还是空的。左边写几句，这里就是发出去的样子。</p>
          )}
        </div>
      </div>
    </div>
  )
}
