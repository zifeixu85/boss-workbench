// 公众号文章的样子，两种画法：
// - ArticleWeb：写作页默认用，像网页一样直接摊开（不套手机框），宽度照公众号正文；
// - PhonePreview：单篇预览浮层里用，套手机框，能切白天 / 黑夜（黑夜是照微信深色模式的近似：底色变深、文字和色块反转，图片不反转）。
// 正文 HTML 由 shared/gzh/render.ts 生成：文字全部转义、原始 HTML 丢掉、图片地址只认工作台的图和 https，所以能直接放进页面；
// 正文就是复制出去的那份。归属：公众号写作模块。
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { withImages, assetUrl, type RenderResult } from '@shared/gzh/render.ts'
import './phone-preview.css'

export interface ArticleProps { title: string; author: string; account: string; date: string; result: RenderResult | null }

function Article({ title, author, account, date, result }: ArticleProps) {
  const html = useMemo(() => (result ? withImages(result.html, result.images, assetUrl) : ''), [result])
  if (!result) return <p className="gzh-art__empty">正文还是空的。写几句，这里就是发出去的样子。</p>
  return (
    <article className="gzh-art">
      <h1 className="gzh-art__title">{title || '（还没有标题）'}</h1>
      <p className="gzh-art__meta">
        {author && <span>{author}</span>}
        <span className="gzh-art__account">{account || '公众号名称'}</span>
        <span>{date}</span>
      </p>
      <div className="gzh-art__body" dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  )
}

export function ArticleWeb(props: ArticleProps & { className?: string }) {
  return <div className={cn('gzh-web', props.className)} aria-label="公众号文章预览"><Article {...props} /></div>
}

export function PhonePreview({ dark, ...props }: ArticleProps & { dark?: boolean }) {
  return (
    <div className={cn('gzh-phone', dark && 'is-dark')} aria-label={`公众号手机预览（${dark ? '黑夜' : '白天'}）`}>
      <div className="gzh-phone__screen">
        <div className="gzh-phone__bar" aria-hidden><span>9:41</span><span>●●● ▮</span></div>
        <div className="gzh-phone__nav" aria-hidden><span>✕</span><span>···</span></div>
        <div className="gzh-phone__scroll">
          <Article {...props} />
          {props.result && <p className="gzh-phone__foot">阅读 · 在看（预览，不是真实数据）</p>}
        </div>
      </div>
    </div>
  )
}
