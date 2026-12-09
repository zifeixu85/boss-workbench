import { TokenUsageSummary } from '@/components/token-usage'
import { sumTokenUsage, usageTotal } from '@shared/token-usage'
import { KbInline } from '@/components/kb-inline'
// “我关注的”里的一页：知识库登记里有几类就出几页，都用这一个页面（/focus/<类名>）。
// 列表：状态标签 + 知识库登记里“列表上显示”点到的两个字段；点一行在右侧抽屉看详情（地址栏 ?o=<路径>）。只读，不改知识库。
// /focus/-?o=<路径>：只知道对象、不知道它是哪一类（对话里 workbench_open 打开对象用的），先查出类名再换成 /focus/<类名>?o=<路径>，别的参数（embed=1）照带。
// 对象文件一改（对话里 pa-update、或在 Obsidian 里改），工作台盯着知识库文件，打开着的列表和详情自己刷新。
import { useEffect } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useApi } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { ViewTabs } from '@/components/view-tabs'
import { StickyTable } from '@/components/data-view'
import { StatusBadge } from '@/components/status'
import { EmptyNote, Failed } from '@/components/chart-kit'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ObjectSheet } from './ObjectSheet'
import { ObjectStatus, when } from './parts'
import type { FocusList, ObjectDetail } from './types'

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

export default function FocusPage() {
  const { name = '' } = useParams()
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? 'all'
  const open = sp.get('o')
  const group = sp.get('g')
  const pending = name === '-'
  const nav = useNavigate()
  const loc = useLocation()
  const { data: hit, error: hitError } = useApi<ObjectDetail>(pending && open ? `/m/pa/object?path=${encodeURIComponent(open)}` : null)
  useEffect(() => { if (pending && hit) nav(`/focus/${encodeURIComponent(hit.class.name)}${loc.search}`, { replace: true }) }, [pending, hit, nav, loc.search])
  const { data, error, refetch } = useApi<FocusList>(pending ? null : `/m/pa/focus/${encodeURIComponent(name)}`)
  const set = (k: string, v: string | null) => setSp((p) => { const n = new URLSearchParams(p); if (v === null) n.delete(k); else n.set(k, v); return n }, { replace: k === 'status' || k === 'g' })

  if (pending) return <><PageHeader eyebrow="我关注的" title="正在找这个对象" /><PageBody>{hitError || !open ? <Failed message={hitError?.message ?? '没写要打开哪个对象'} onRetry={() => nav('/', { replace: true })} /> : <Skeleton className="h-72" />}</PageBody></>
  if (error && !data) return <><PageHeader eyebrow="我关注的" title={name} /><PageBody><Failed message={error.message} onRetry={() => refetch()} /></PageBody></>
  if (!data) return <><PageHeader eyebrow="我关注的" title={name} /><PageBody className="grid gap-3"><Skeleton className="h-9 w-72" /><Skeleton className="h-72" /></PageBody></>

  const cls = data.class
  // 页面上怎么叫（2026-12-09 A梦 定）：知识库的“客户”这一类在界面上叫“联系人”，类名、文件夹、地址不变；和 server/modules/pa/home.ts 的 SHOWN 一致
  const shown = cls.name === '客户' ? '联系人' : cls.name
  // 分阶段的类（约定 10.2）：页签按阶段（未开始、进行中、已结束，再加未归类、没标），格子里显示自己的叫法
  const stages = data.stages
  // 不分阶段的类（案例）：页签按知识库登记里写的可选值排；对象上写了别的状态也列出来，最多 6 个
  const order = stages ? Object.keys(stages).filter((k) => stages[k]) : [...cls.statuses, ...Object.keys(data.counts).filter((s) => !cls.statuses.includes(s))].filter((s) => data.counts[s]).slice(0, 5)
  // 按子文件夹分了类型的（项目/课程项目、项目/黑客松项目）：再加一排按类型筛；地址里的 g 是子文件夹，空串是直接放在类文件夹里的
  const groups = data.groups ?? null
  const inGroup = groups && group !== null ? data.items.filter((i) => (i.group ?? '') === group) : data.items
  const noStatus = !!data.status_free
  // 整类没写状态时不出状态页签，旧链接里带的 status 也不筛（不然列表空了又点不回来）
  const items = status === 'all' || noStatus ? [...inGroup] : inGroup.filter((i) => (stages ? i.stage : i.status || '没写状态') === status)
  const usageSort = sp.get('sort')
  if (usageSort === 'usage-desc' || usageSort === 'usage-asc') items.sort((a, b) => {
    const av = usageTotal(a.token_usage), bv = usageTotal(b.token_usage)
    return av < 0 ? (bv < 0 ? 0 : 1) : bv < 0 ? -1 : usageSort === 'usage-asc' ? av - bv : bv - av
  })
  const byStage = stages ? Object.entries(cls.stageOf ?? {}).reduce<Record<string, string[]>>((m, [label, st]) => ({ ...m, [st]: [...(m[st] ?? []), label] }), {}) : null
  return (
    <>
      <PageHeader eyebrow="我关注的" title={shown} desc={noStatus ? `知识库 ${cls.folder}/ 里的每一份文件是一个${shown}。这一页只读；要改，在对话里让助理改知识库。` : `知识库 ${cls.folder}/ 里的每一份文件是一个${shown}（${byStage ? `状态分三个阶段：${Object.entries(byStage).map(([st, ls]) => `${st}${ls.some((l) => l !== st) ? `（${ls.filter((l) => l !== st).join('、')}）` : ''}`).join('，')}` : `状态有${cls.statuses.join('、')}`}）。这一页只读；要改，在对话里让助理改知识库。`} />
      <PageBody className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {cls.name === '项目' && <Panel title="全部项目 AI 消耗"><TokenUsageSummary usage={sumTokenUsage(data.items.map((o) => o.token_usage))} inline /></Panel>}
        {!cls.confirmed && (
          <Alert><AlertTitle>这一类还没确认</AlertTitle><AlertDescription>“{cls.name}”是 AI 按你的资料提的分类，知识库登记里还标着待确认。看着对就在对话里说一声“{cls.name}这一类确认”。</AlertDescription></Alert>
        )}
        {data.problems.length > 0 && (
          <Alert className="border-warn/30 bg-warn-soft/50">
            <AlertDescription>
              <details>
                <summary className="cursor-pointer font-medium text-foreground">知识库这边有 {data.problems.length} 处可以看一下（点开看）</summary>
                <ul className="mt-2 grid list-disc gap-1 pl-5">{data.problems.map((p) => <li key={p}>{p}</li>)}</ul>
              </details>
            </AlertDescription>
          </Alert>
        )}
        {groups && <ViewTabs label="按类型看" value={group ?? '*'} onChange={(v) => set('g', v === '*' ? null : v)}
          items={[{ value: '*', label: '全部', count: data.items.length }, ...Object.keys(groups).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b, 'zh')).map((g) => ({ value: g, label: g || '没分组', count: groups[g] }))]} />}
        {!noStatus && <ViewTabs label={stages ? '按阶段看' : '按状态看'} value={status} onChange={(v) => set('status', v === 'all' ? null : v)}
          items={[{ value: 'all', label: '全部', count: data.items.length }, ...order.map((s) => ({ value: s, label: s, count: stages ? stages[s] : data.counts[s] }))]} />}
        {items.length ? (
            <StickyTable>
                <TableHeader><TableRow>
                  <TableHead>{shown}</TableHead>{!noStatus && <TableHead>状态</TableHead>}
                  {cls.name === '项目' && <TableHead className="text-right" aria-sort={usageSort === 'usage-asc' ? 'ascending' : usageSort === 'usage-desc' ? 'descending' : 'none'}><button className="whitespace-nowrap font-medium" onClick={() => set('sort', usageSort === 'usage-desc' ? 'usage-asc' : 'usage-desc')}>AI 消耗{usageSort === 'usage-desc' ? ' ↓' : usageSort === 'usage-asc' ? ' ↑' : ' ↕'}</button></TableHead>}
                  {cls.fields.map((f) => <TableHead key={f} className="hidden sm:table-cell">{f}</TableHead>)}
                  <TableHead className="hidden lg:table-cell">现在</TableHead><TableHead className="hidden md:table-cell">AI 对话</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {items.map((o) => (
                    <TableRow key={o.path} className="cursor-pointer" onClick={() => set('o', o.path)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') set('o', o.path) }}>
                      <TableCell className="font-medium">
                        <span className="flex flex-wrap items-center gap-1.5">{o.name}
                          {o.confirm === '待确认' && <StatusBadge value="待确认" tone="warn" />}
                          {o.confirm === '已过期' && <StatusBadge value="已过期" tone="danger" />}
                          {o.privacy === '私密' && <StatusBadge value="私密" tone="neutral" />}
                          {(o.missing.length > 0 || o.warnings.length > 0) && <span title={[...o.missing.map((m) => `缺 ${m}`), ...o.warnings].join('；')}><StatusBadge value="写法要改" tone="warn" /></span>}
                        </span>
                      </TableCell>
                      {!noStatus && <TableCell><ObjectStatus value={o.status} known={o.status_known} />{o.stage && o.stage !== o.status && <span className="ml-1.5 text-xs text-muted-foreground">{o.stage}</span>}</TableCell>}
                      {cls.name === '项目' && <TableCell className="num text-right"><TokenUsageSummary usage={o.token_usage} /></TableCell>}
                      {o.fields.map((f) => <TableCell key={f.key} className="hidden text-sm sm:table-cell">{f.value ? (isDate(f.value) ? shortDate(f.value) : f.value) : <span className="text-muted-foreground">—</span>}</TableCell>)}
                      <TableCell className="hidden max-w-[360px] truncate text-sm text-muted-foreground lg:table-cell"><KbInline text={o.now || '—'} basePath={o.path} /></TableCell>
                      <TableCell className="hidden text-sm md:table-cell">
                        {o.sessions ? <span className="flex items-center gap-1.5">{o.sessions} 个{o.unread > 0 && <StatusBadge value={`${o.unread} 个等你`} tone="warn" />}<span className="text-xs text-muted-foreground">{when(o.last_at)}</span></span> : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
            </StickyTable>
          ) : (
            <Panel><EmptyNote>{data.items.length ? `没有“${status}”的${cls.name}。` : `知识库 ${cls.folder}/ 里还没有${cls.name}。在对话里让助理按“对象文件”的格式建一份，这里就会出现。`}</EmptyNote></Panel>
          )}
      </PageBody>
      <ObjectSheet path={open} onClose={() => set('o', null)} />
    </>
  )
}
