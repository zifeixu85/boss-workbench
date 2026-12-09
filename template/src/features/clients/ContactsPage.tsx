// 联系人（2026-12-09）：核心自带的基础一页，只放每个人都用得上的：是谁、对接人、怎么联系、上次联系、下次跟进。
// 数据还是 clients 这张表，接口不变。阶段看板、商机、应收款、关怀、新材料提取这些在“大客户管理”模块包里（装上才有）；
// 标了大客户的联系人名字前有星标，装了那个模块的在它的页面里管。
import { useMemo, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { useApi } from '@/lib/api'
import { dateWithRel, NBSP, shortDate } from '@/lib/format'
import { useOverlay } from '@/app/overlay'
import { PageHeader, PageBody } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ViewTabs } from '@/components/view-tabs'
import { Failed } from '@/components/chart-kit'
import { Skeleton } from '@/components/ui/skeleton'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { StickyTable } from '@/components/data-view'
import { KeyMark } from '@/features/crm/parts'
import { silentLine } from '@/features/crm/rules'
import type { ClientRow } from '@/features/crm/types'
import { cn } from '@/lib/utils'

const KINDS = [{ value: 'all', label: '全部' }, { value: '客户', label: '客户' }, { value: '伙伴', label: '合作伙伴' }] as const
type Kind = (typeof KINDS)[number]['value']
const byFollow = (a: ClientRow, b: ClientRow) => (a.next_follow ?? '9999').localeCompare(b.next_follow ?? '9999') || a.name.localeCompare(b.name, 'zh')
const reach = (c: ClientRow) => [c.phone, c.wechat && `微信 ${c.wechat}`].filter(Boolean).join(' · ')

export default function ContactsPage() {
  const ov = useOverlay()
  const { data = [], isLoading, error, refetch } = useApi<ClientRow[]>('/crm/clients')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const rows = useMemo(() => {
    const needle = q.trim()
    return data.filter((c) => (kind === 'all' || c.kind === kind) && (!needle || `${c.name}${c.label ?? ''}${c.contact_name ?? ''}${c.source ?? ''}${c.note ?? ''}${c.tags.join('')}`.includes(needle))).sort(byFollow)
  }, [data, q, kind])
  const tabs = KINDS.map((k) => ({ value: k.value, label: k.label, count: error || isLoading ? undefined : data.filter((c) => k.value === 'all' || c.kind === k.value).length }))
  const keys = data.filter((c) => c.key_account === 1).length
  const desc = error ? '没取到联系人。确认本地服务开着，再点下面的“重试”。'
    : isLoading ? '读取中…'
      : <>一共 {data.length} 位{keys > 0 && <>，其中 {keys} 位标了大客户</>}。这里只放基础信息：是谁、对接人、上次联系、下次跟进；点开看往来记录。</>

  return (
    <>
      <PageHeader eyebrow="客户" title="联系人" desc={desc} actions={<Button onClick={() => ov.openNew('client')}><UserPlus />新建联系人</Button>} />
      <PageBody className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ViewTabs label="看哪些" value={kind} onChange={(v) => setKind(v as Kind)} items={tabs} />
          <div className="relative ml-auto w-full sm:w-64"><Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜名字、对接人、来源、标签" className="pl-8" /></div>
          <span className="text-xs text-muted-foreground">{error ? '' : `${rows.length}${NBSP}位`}</span>
        </div>
        {error ? <Failed message={error.message} onRetry={() => refetch()} />
          : isLoading ? <Skeleton className="h-96" />
            : (
              <StickyTable>
                <TableHeader><TableRow className="bg-surface-2/60 hover:bg-surface-2/60">
                  <TableHead className="pl-4">联系人</TableHead><TableHead>对接人</TableHead><TableHead>怎么联系</TableHead><TableHead>上次联系</TableHead><TableHead className="pr-4">下次跟进</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => ov.openDetail('client', c.id)}>
                      <TableCell className="max-w-[280px] pl-4">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {c.key_account === 1 && <KeyMark />}
                          <button className="truncate text-left font-medium hover:text-primary" onClick={(e) => { e.stopPropagation(); ov.openDetail('client', c.id) }}>{c.name}</button>
                          {c.kind === '伙伴' && <span className="shrink-0 text-xs text-muted-foreground">伙伴</span>}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{c.label}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap"><div>{c.contact_name ?? '—'}</div><div className="text-xs text-muted-foreground">{c.contact_title}</div></TableCell>
                      <TableCell className="max-w-[220px] truncate text-muted-foreground">{reach(c) || '—'}</TableCell>
                      <TableCell className="num whitespace-nowrap"><div>{c.last_contact ? shortDate(c.last_contact) : '—'}</div><div className="text-xs text-muted-foreground">{silentLine(c.days_silent)}</div></TableCell>
                      <TableCell className="max-w-[300px] pr-4">
                        <div className={cn('num whitespace-nowrap', (c.follow_overdue ?? -1) > 0 && 'font-medium text-danger')}>{c.next_follow ? dateWithRel(c.next_follow) : <span className="text-muted-foreground">未定</span>}</div>
                        {c.next_step && <div className="truncate text-xs text-muted-foreground">{c.next_step}</div>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!rows.length && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">{data.length ? '没有符合的联系人，换个页签或清掉搜索看看' : '还没有联系人。点右上角“新建联系人”，或在 Codex 里说“记一个联系人：……”'}</TableCell></TableRow>}
                </TableBody>
              </StickyTable>
            )}
      </PageBody>
    </>
  )
}
