// 已发布 /gzh/published：老板手动标过“已发布”的文章，按发布日期倒序，带文章链接。不接公众号接口，没有阅读数据。归属：公众号写作模块。
import { useNavigate } from 'react-router'
import { ExternalLink } from 'lucide-react'
import { PageHeader, PageBody } from '@/components/page'
import { StickyTable } from '@/components/data-view'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useApi } from '@/lib/api'
import { BASE, type ArticleBrief } from './api'

export default function PublishedPage() {
  const navigate = useNavigate()
  const list = useApi<ArticleBrief[]>(`${BASE}/articles?status=${encodeURIComponent('已发布')}`)
  const rows = [...(list.data ?? [])].sort((a, b) => (b.published_on ?? '').localeCompare(a.published_on ?? ''))
  return (
    <>
      <PageHeader eyebrow="内容 · 公众号" title="已发布" desc="定稿后在写作页点“标记已发布”的文章。工作台不连公众号后台，阅读数据去后台看。" />
      <PageBody>
        {list.isLoading ? <Skeleton className="h-48 w-full rounded-xl" />
          : list.error ? <p className="text-sm text-danger">读不到文章：{list.error.message}</p>
          : rows.length === 0 ? (
            <Empty className="rounded-xl border bg-card">
              <EmptyHeader>
                <EmptyTitle>还没有标过已发布的</EmptyTitle>
                <EmptyDescription>在公众号后台发出去以后，回写作页点“标记已发布”，填日期和文章链接，就会出现在这里。</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <StickyTable>
              <TableHeader>
                <TableRow>
                  <TableHead>标题</TableHead>
                  <TableHead className="w-28">发布日期</TableHead>
                  <TableHead className="hidden md:table-cell">谁写的</TableHead>
                  <TableHead className="w-24">链接</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(a.path)}>
                    <TableCell className="max-w-0 whitespace-normal">
                      <a href={a.path} onClick={(e) => { e.preventDefault(); navigate(a.path) }} className="font-medium text-foreground hover:underline">{a.title}</a>
                      {a.account && <div className="mt-0.5 text-xs text-muted-foreground">{a.account}</div>}
                    </TableCell>
                    <TableCell className="num text-muted-foreground">{a.published_on ?? '—'}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{a.people.join('、')}</TableCell>
                    <TableCell>
                      {a.published_url
                        ? <a href={a.published_url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">打开<ExternalLink className="size-3.5" /></a>
                        : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </StickyTable>
          )}
      </PageBody>
    </>
  )
}
