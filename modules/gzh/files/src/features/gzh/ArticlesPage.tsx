// 公众号文章列表 /gzh：状态页签（全部 / 选题 / 写稿中 / 定稿；已发布的另有一页）+ 表格；点一行进写作页；“记一个选题”弹窗。
// 已放弃的不在页签里，单独一个“看已放弃的”开关，能恢复。归属：公众号写作模块。
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { PenLine, Plus } from 'lucide-react'
import { PageHeader, PageBody } from '@/components/page'
import { ViewTabs } from '@/components/view-tabs'
import { StickyTable } from '@/components/data-view'
import { StatusBadge } from '@/components/status'
import { FormField, TextInput, TextArea, Choice } from '@/components/form'
import { FormDialog } from '@/features/forms/FormDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, useApi, useWrite } from '@/lib/api'
import { ago } from '@/lib/format'
import { BASE, STATUS_TABS, STATUS_TONE, type Account, type ArticleBrief } from './api'

type Tab = typeof STATUS_TABS[number] | '已放弃'

export default function ArticlesPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tab = ((STATUS_TABS as readonly string[]).includes(params.get('status') ?? '') || params.get('status') === '已放弃' ? params.get('status') : '全部') as Tab
  const list = useApi<ArticleBrief[]>(`${BASE}/articles`)
  const [adding, setAdding] = useState(params.get('new') === 'topic')
  const all = list.data ?? []
  const count = (s: Tab) => (s === '全部' ? all.filter((a) => a.status !== '已放弃').length : all.filter((a) => a.status === s).length)
  const rows = tab === '全部' ? all.filter((a) => a.status !== '已放弃') : all.filter((a) => a.status === tab)
  const setTab = (v: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (v === '全部') n.delete('status'); else n.set('status', v); return n }, { replace: true })
  const abandoned = count('已放弃')

  return (
    <>
      <PageHeader eyebrow="内容 · 公众号" title="公众号" desc="一篇从选题到定稿是同一条，改稿存成新的一版；写好了复制到公众号后台，自己粘贴发布。"
        actions={<><Button variant="outline" onClick={() => setAdding(true)}><Plus />记一个选题</Button><Button onClick={() => navigate('/gzh/write')}><PenLine />开写</Button></>} />
      <PageBody className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ViewTabs label="按状态" value={tab} onChange={setTab} items={STATUS_TABS.map((s) => ({ value: s, label: s, count: list.data ? count(s) : undefined }))} />
          {abandoned > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setTab(tab === '已放弃' ? '全部' : '已放弃')}>
              {tab === '已放弃' ? '回到全部' : `看已放弃的（${abandoned}）`}
            </Button>
          )}
        </div>
        {list.isLoading ? <Skeleton className="h-48 w-full rounded-xl" />
          : list.error ? <p className="text-sm text-danger">读不到文章：{list.error.message}</p>
          : rows.length === 0 ? <EmptyState tab={tab} onAdd={() => setAdding(true)} />
          : (
            <StickyTable>
              <TableHeader>
                <TableRow>
                  <TableHead>标题</TableHead>
                  <TableHead className="w-24">状态</TableHead>
                  <TableHead className="hidden w-20 md:table-cell">版本</TableHead>
                  <TableHead className="hidden md:table-cell">谁写的</TableHead>
                  <TableHead className="hidden w-28 sm:table-cell">更新</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(a.path)}>
                    <TableCell className="max-w-0 whitespace-normal">
                      <a href={a.path} onClick={(e) => { e.preventDefault(); navigate(a.path) }} className="font-medium text-foreground hover:underline">{a.title}</a>
                      {a.account && <div className="mt-0.5 text-xs text-muted-foreground">{a.account}</div>}
                    </TableCell>
                    <TableCell><StatusBadge value={a.status} tone={STATUS_TONE[a.status]} /></TableCell>
                    <TableCell className="num hidden text-muted-foreground md:table-cell">{a.version ? `第 ${a.version} 版` : '—'}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{a.people.join('、')}</TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{ago(a.updated_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </StickyTable>
          )}
      </PageBody>
      <TopicDialog open={adding} onClose={() => setAdding(false)} onSaved={(id) => navigate(`/gzh/write/${id}`)} />
    </>
  )
}

function EmptyState({ tab, onAdd }: { tab: Tab; onAdd: () => void }) {
  return (
    <Empty className="rounded-xl border bg-card">
      <EmptyHeader>
        <EmptyTitle>{tab === '全部' ? '还没有公众号文章' : `没有“${tab}”的文章`}</EmptyTitle>
        <EmptyDescription>
          {tab === '全部' ? '先记一个选题；或者在 Codex 里说“写一篇公众号：……”，内容助理写完会存到这里。' : '换个页签看看。'}
        </EmptyDescription>
      </EmptyHeader>
      {tab === '全部' && <Button onClick={onAdd}><Plus />记一个选题</Button>}
    </Empty>
  )
}

function TopicDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const accounts = useApi<Account[]>(open ? `${BASE}/accounts` : null)
  const [title, setTitle] = useState('')
  const [angle, setAngle] = useState('')
  const [account, setAccount] = useState<string | null>(null)
  const [error, setError] = useState('')
  const save = useWrite((b: Record<string, unknown>) => api.post<{ id: string; existed: boolean }>(`${BASE}/articles`, b), (r) => (r.existed ? '这个选题已经有了' : '记好了'))
  const list = accounts.data ?? []
  const submit = () => {
    if (!title.trim()) { setError('写个标题，比如“小公司接 AI，先别急着买工具”'); return }
    if (list.length > 1 && !account) { setError('有几个公众号，选一下挂在哪个下面'); return }
    save.mutate({ title, angle, account }, { onSuccess: (r) => { setTitle(''); setAngle(''); setError(''); onClose(); onSaved(r.id) } })
  }
  return (
    <FormDialog open={open} onClose={onClose} title="记一个选题" desc="先记下标题和角度，以后接着写。" onSubmit={submit} submitting={save.isPending}>
      <FormField label="标题" error={error}>
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} maxLength={64} autoFocus placeholder="公众号标题，64 字以内" />
      </FormField>
      <FormField label="角度" hint="从哪个口子讲、讲给谁听（可以不写）">
        <TextArea value={angle} onChange={(e) => setAngle(e.target.value)} rows={3} maxLength={200} />
      </FormField>
      {list.length > 1 && (
        <FormField label="公众号">
          <Choice value={account} onChange={setAccount} options={list.map((a) => a.name)} placeholder="挂在哪个公众号下" />
        </FormField>
      )}
    </FormDialog>
  )
}
