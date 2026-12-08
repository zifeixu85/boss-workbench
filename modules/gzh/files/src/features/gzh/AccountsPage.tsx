// 账号 /gzh/accounts：知识库里登记的公众号（定位、写给谁看、人设、风格、不碰的东西、作者署名、默认排版）。
// 工作台只读这些文件；登记或改让内容助理用 gzh-account-save（先跟老板说清），或者老板直接改知识库里的文件。归属：公众号写作模块。
import { PageHeader, PageBody, Panel } from '@/components/page'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { useApi } from '@/lib/api'
import { describeStyle } from '@shared/gzh/theme-config.ts'
import { BASE, type Account } from './api'

const ROWS: [keyof Account, string][] = [['positioning', '定位'], ['audience', '写给谁看'], ['persona', '人设'], ['style', '风格'], ['author', '作者署名']]

export default function AccountsPage() {
  const list = useApi<Account[]>(`${BASE}/accounts`)
  const rows = list.data ?? []
  return (
    <>
      <PageHeader eyebrow="内容 · 公众号" title="账号" desc="知识库里登记的公众号。Codex 写稿时按这里的定位和风格写；要登记或改，在 Codex 里说“登记一个公众号：……”，或直接改知识库里的文件。" />
      <PageBody>
        {list.isLoading ? <Skeleton className="h-48 w-full rounded-xl" />
          : list.error ? <p className="text-sm text-danger">读不到账号：{list.error.message}</p>
          : rows.length === 0 ? (
            <Empty className="rounded-xl border bg-card">
              <EmptyHeader>
                <EmptyTitle>还没登记公众号</EmptyTitle>
                <EmptyDescription>不登记也能写，Codex 会按“关于我”和生意资料判断口吻。想写得更像你，在 Codex 里说“登记一个公众号：名称、写给谁看、什么风格”。</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {rows.map((a) => (
                <Panel key={a.name} title={a.name} desc={a.path}>
                  <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                    {ROWS.map(([k, label]) => (
                      <div key={k} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap">{String(a[k] || '—')}</dd></div>
                    ))}
                    <dt className="text-muted-foreground">不碰</dt><dd>{a.avoid.length ? a.avoid.join('、') : '—'}</dd>
                    <dt className="text-muted-foreground">默认排版</dt><dd>{describeStyle({ theme: a.theme || 'moyu-green' })}</dd>
                  </dl>
                </Panel>
              ))}
            </div>
          )}
      </PageBody>
    </>
  )
}
