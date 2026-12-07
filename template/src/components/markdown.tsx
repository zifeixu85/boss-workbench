// Markdown 显示：知识库文档、周报正文、客户背景笔记都用它
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import { KbInline, KbLink } from './kb-inline'
import { kbMarkdown, kbSourceFile } from '@shared/kb-links'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { metaLabels, splitFrontmatter, type MetaLabel } from '@shared/frontmatter'

export function Markdown({ source, className, basePath }: { source: string; className?: string; basePath?: string }) {
  const { meta, body } = splitFrontmatter(source)
  const labels = metaLabels(meta)
  return (
    <div className={cn('text-[14.5px] leading-7', className)}>
      {labels.length > 0 && <MetaRow labels={labels} basePath={basePath} />}
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        urlTransform={(url, key) => key === 'href' ? url : defaultUrlTransform(url)}
        components={{
          h1: (p) => <h1 className="mt-2 mb-3 font-heading text-[22px] font-semibold" {...p} />,
          h2: (p) => <h2 className="mt-6 mb-2 text-[16px] font-semibold" {...p} />,
          h3: (p) => <h3 className="mt-4 mb-1.5 text-[15px] font-semibold" {...p} />,
          p: (p) => <p className="my-2" {...p} />,
          ul: (p) => <ul className="my-2 list-disc pl-5 marker:text-muted-foreground" {...p} />,
          ol: (p) => <ol className="my-2 list-decimal pl-5" {...p} />,
          li: (p) => <li className="my-0.5" {...p} />,
          blockquote: (p) => <blockquote className="my-3 border-l-2 border-primary/40 bg-accent/50 px-4 py-1.5 text-muted-foreground" {...p} />,
          a: ({ href, children }) => <KbLink href={href} basePath={basePath}>{children}</KbLink>,
          code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[12.5px]" {...p} />,
          // 表格：列按内容定宽，不挤成一个字一行。每列最窄 4.5rem，最宽 22rem（容器窄时是容器的 46%，两列长文字照样放得下），
          // 表头不换行；加起来比容器宽就在自己的框里横着滚，不裁内容
          table: (p) => <div className="my-3 overflow-x-auto overscroll-x-contain rounded-lg border [container-type:inline-size]" tabIndex={0} role="group" aria-label="表格，放不下时可以左右滚动"><table className="w-max min-w-full text-[13px]" {...p} /></div>,
          th: (p) => <th className="min-w-[4.5rem] border-b bg-muted px-3 py-2 text-left font-medium whitespace-nowrap text-muted-foreground" {...p} />,
          td: (p) => <td className="max-w-[min(22rem,46cqw)] min-w-[4.5rem] border-b px-3 py-2 align-top break-words" {...p} />,
          hr: () => <hr className="my-5" />,
        }}
      >
        {kbMarkdown(body)}
      </ReactMarkdown>
    </div>
  )
}

const TONE: Record<string, string> = {
  已确认: 'border-ok/30 bg-ok-soft text-ok',
  待确认: 'border-warn/30 bg-warn-soft text-warn',
  已过期: 'bg-muted text-muted-foreground',
  私密: 'border-danger/30 bg-danger-soft text-danger',
  可公开: 'border-info/30 bg-info-soft text-info',
}

/** 文件开头那几行换成一小排标签：已确认 / 待确认 / 已过期、私密 / 可公开、来源（能打开的来源点了就去那份）。其余的键不显示 */
function MetaRow({ labels, basePath = '' }: { labels: MetaLabel[]; basePath?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] leading-5">
      {labels.map((l) => l.kind === 'source' ? (
        <span key="source" className="min-w-0 text-muted-foreground">
          来源：{l.paths.map((p, i) => {
            const source = kbSourceFile(p, basePath)
            return (
              <span key={p}>
                {i > 0 && '、'}
                <KbInline text={source.to ? `[${source.name}](${/^(?:[a-z][\w+.-]*:|\.{1,2}\/)/i.test(p) ? p : `wbwiki:${encodeURIComponent(p)}`})` : source.name} basePath={basePath} />
              </span>
            )
          })}
        </span>
      ) : (
        <span key={l.kind} className={cn('inline-flex h-5 items-center rounded-md border border-transparent px-1.5 font-medium', TONE[l.text])}>{l.text}</span>
      ))}
    </div>
  )
}
