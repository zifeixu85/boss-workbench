// 小红书 › 导入数据（2026-12-08）：拖专业号后台导出的“笔记数据”表 → 对字段（认得出的直接对上）→ 导入 → 去“数据”看；导错了在右边撤销。
// 收文件、对字段的状态在 /api/m/xhs/notes-import；对字段、导入、撤销用数据源模块现成的接口。归属：小红书内容模块。
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ArrowRight, Check, CheckCircle2, Loader2, RotateCcw, Upload, UploadCloud, X } from 'lucide-react'
import { PageHeader, PageBody, SubTabs, Panel } from '@/components/page'
import { Choice } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loading, Failed } from '@/components/chart-kit'
import { api, useApi, useWrite } from '@/lib/api'
import { addDays, md, todayStr } from '@/lib/format'
import { cn } from '@/lib/utils'
import { readFile } from '@/features/data/use-draft'
import { CONTENT_TABS } from './tabs'

type Mapping = { id: string; source_field: string; target: string | null; target_label: string | null; sample: string | null; status: string; reason: string | null }
type RunRow = { id: string; started_at: string; status: string; file_name: string | null; data_date: string | null; rows_ok: number | null; rows_failed: number | null; message: string | null; batch_id: string | null; batch_status: string | null }
type View = {
  has_source: boolean; dir: string; through: string | null; notes: number
  fields: { value: string; label: string }[]
  mappings: Mapping[]
  state: { pending: number; file: { rel: string; name: string; data_date: string | null; imported_at: string | null } | null; can_import: boolean } | null
  runs: RunRow[]
  account: { kind: string; from: string | null; to: string | null }[]
}

const KEY = '/m/xhs/notes-import'
const SOURCE = 'src_xhs_notes'
const isPending = (m: Mapping) => m.status === 'AI 建议' || m.status === '未匹配'
/** 文件名里带日期就用它（笔记数据_20261208.csv、2026-12-08 导出.csv） */
const dateInName = (name: string) => {
  const m = name.match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

export default function ImportPage() {
  const { data: v, error, refetch } = useApi<View>(KEY)
  return (
    <>
      <PageHeader eyebrow="内容 · 小红书" title="导入数据" desc="把小红书后台导出的表拖进来：账号概览的观看、互动、涨粉、发布四张直接导；每篇笔记的数据表对好字段再导。写进去之前记下原来的数，导错了能撤销。">
        <SubTabs items={CONTENT_TABS} />
      </PageHeader>
      <PageBody>
        {error ? <Failed message={(error as Error).message} onRetry={() => refetch()} /> : !v ? <Loading /> : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
            <div className="grid content-start gap-5">
              <Steps v={v} />
              <DropZone />
            </div>
            <aside className="grid content-start gap-5"><HowToExport v={v} /><Status v={v} /><Runs runs={v.runs} /></aside>
          </div>
        )}
      </PageBody>
    </>
  )
}

/** 拖进来的那份走到哪一步了：对字段 → 导入 → 导好了 */
function Steps({ v }: { v: View }) {
  const file = v.state?.file
  if (!file) return null
  const pending = v.mappings.filter(isPending)
  if (pending.length) return <MapFields v={v} pending={pending} />
  if (file.imported_at) {
    return (
      <Panel title="导好了">
        <div className="flex flex-wrap items-center gap-3">
          <CheckCircle2 className="size-5 shrink-0 text-ok" />
          <p className="min-w-0 flex-1 text-sm">{md(file.data_date ?? '')} 的笔记数据已经导进来了。再导别的日期，在下面拖新的一份。</p>
          <Button size="sm" variant="outline" asChild><Link to="/content/data">去数据看<ArrowRight /></Link></Button>
        </div>
      </Panel>
    )
  }
  return <ReadyToImport v={v} />
}

function ReadyToImport({ v }: { v: View }) {
  const file = v.state!.file!
  const go = useWrite(() => api.post<{ message: string }>(`/data/sources/${SOURCE}/target/import`, {}), (r) => r.message)
  const used = v.mappings.filter((m) => m.target)
  return (
    <Panel title="字段对好了，可以导入">
      <p className="text-sm">数据截至 <b className="num font-semibold">{md(file.data_date ?? '')}</b>，按下面 {used.length} 列导进笔记数据；同一篇笔记以这份为准，表里找不到的笔记会列出来不导。</p>
      <MappedList items={v.mappings} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button disabled={go.isPending} onClick={() => go.mutate(undefined, { onSuccess: () => toast('数据页、今天页会跟着更新', { description: '导错了在右边“最近导入”里撤销' }) })}>
          {go.isPending ? <Loader2 className="animate-spin" /> : <Upload />}导入这份
        </Button>
        <span className="text-xs text-muted-foreground">文件放在 {file.rel}</span>
      </div>
    </Panel>
  )
}

function MapFields({ v, pending }: { v: View; pending: Mapping[] }) {
  const decide = useWrite((b: { id: string; action: string; target?: string }) => api.post(`/data/mappings/${b.id}`, b))
  const ignoreRest = useWrite(() => api.post(`${KEY}/ignore-unmatched`, {}), '认不出的列都不导了')
  const suggested = pending.filter((m) => m.target)
  const busy = decide.isPending || ignoreRest.isPending
  return (
    <Panel title={`有 ${pending.length} 列要你定一下`} desc="认得出的列已经对上了；下面这些列名拿不准，定好了就能导。">
      <ul className="grid gap-2.5">
        {pending.map((m) => (
          <li key={m.id} className={cn('rounded-xl border p-3.5', m.target ? 'border-warn/30 bg-warn-soft/40' : 'bg-surface-2/50')}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">「{m.source_field}」</span><span className="text-muted-foreground">→</span>
              <span className={cn('font-medium', !m.target && 'font-normal text-muted-foreground')}>{m.target_label ?? '工作台没有这一项'}</span>
              {m.sample && <span className="ml-auto max-w-[180px] truncate text-xs text-muted-foreground">这份里的值：<span className="num text-foreground">{m.sample}</span></span>}
            </div>
            {m.reason && <p className="mt-1 text-[13px] text-muted-foreground">{m.reason}</p>}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {m.target && <Button size="sm" variant="outline" className="bg-card" disabled={busy} onClick={() => decide.mutate({ id: m.id, action: 'accept' })}><Check />对</Button>}
              <div className="w-44"><Choice value={null} placeholder={m.target ? '改成…' : '导成…'} onChange={(t) => t && decide.mutate({ id: m.id, action: 'set', target: t })} options={v.fields} /></div>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => decide.mutate({ id: m.id, action: 'ignore' })}><X />不导这一列</Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {suggested.length > 0 && <Button size="sm" disabled={busy} onClick={() => suggested.forEach((m) => decide.mutate({ id: m.id, action: 'accept' }))}><Check />有建议的都对</Button>}
        {pending.some((m) => !m.target) && <Button size="sm" variant="outline" disabled={busy} onClick={() => ignoreRest.mutate(undefined)}>认不出的都不导</Button>}
      </div>
      <MappedList items={v.mappings.filter((m) => !isPending(m))} title="已经对上的" />
    </Panel>
  )
}

function MappedList({ items, title }: { items: Mapping[]; title?: string }) {
  if (!items.length) return null
  return (
    <details className="mt-4 rounded-lg border text-[13px]">
      <summary className="cursor-pointer px-3 py-2 text-muted-foreground">{title ?? '字段怎么对的'}（{items.length} 列）</summary>
      <ul className="divide-y border-t">
        {items.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 px-3 py-1.5">
            <span className="min-w-[88px] font-medium">{m.source_field}</span><span className="text-muted-foreground">→</span>
            <span className={cn(!m.target && 'text-muted-foreground')}>{m.target ? m.target_label : '不导'}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Excel 读成 base64 交给服务端（服务端只用 Node 自带的解压读） */
const base64Of = (f: File) => new Promise<string>((ok, bad) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''))
  r.onerror = () => bad(new Error(`读不了 ${f.name}`))
  r.readAsDataURL(f)
})
type UploadOut = { account: { message: string } | null; notes: { rows: number } | null; unknown: { file: string; reason: string }[] }

function DropZone() {
  const [date, setDate] = useState(() => addDays(todayStr(), -1))
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const upload = useWrite(async (list: File[]) => {
    const csvDate = list.map((f) => dateInName(f.name)).find(Boolean) ?? date
    const files = await Promise.all(list.map(async (f) => /\.xlsx?m?$/i.test(f.name) ? { file_name: f.name, base64: await base64Of(f) } : { file_name: f.name, content: (await readFile(f)).text }))
    return api.post<UploadOut>(`${KEY}/files`, { files, date: csvDate })
  }, (r) => [r.account?.message, r.notes && `收下笔记数据表 ${r.notes.rows} 行，对好字段就能导`].filter(Boolean).join('；'))
  const pick = (files: FileList | null) => {
    const list = files ? Array.from(files) : []
    if (list.length) upload.mutate(list, { onSuccess: (r) => r.unknown.forEach((u) => toast.error(`${u.file} 没导：${u.reason}`)) })
  }
  const busy = upload.isPending
  return (
    <Panel title="把后台导出的表拖进来" desc="可以一次拖好几份：账号概览的四张 Excel 认出来就直接导（能撤销）；每篇笔记的数据表要先对一下字段。">
      <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files) }}
        className={cn('group flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-6 py-6 text-center transition',
          over ? 'border-primary bg-accent/70' : 'border-border hover:border-primary/50 hover:bg-accent/30', busy && 'pointer-events-none opacity-70')}>
        <input ref={input} type="file" multiple accept=".xlsx,.csv,.txt,.tsv" className="sr-only" onChange={(e) => { pick(e.target.files); e.target.value = '' }} />
        <span className="grid size-12 place-items-center rounded-2xl bg-accent text-primary">{busy ? <Loader2 className="size-6 animate-spin" /> : <UploadCloud className="size-6" />}</span>
        <span className="font-heading text-lg font-semibold">{busy ? '正在读这几份表…' : over ? '松手就行' : '把导出的表拖到这里，或点这里选文件'}</span>
        <span className="text-xs text-muted-foreground">Excel（.xlsx）和 CSV 都行，不用另存</span>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="xhs-import-date" className="text-muted-foreground">笔记数据表截至</label>
        <Input id="xhs-import-date" type="date" className="h-8 w-40" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span className="text-xs text-muted-foreground">只有每篇笔记的数据表要选；文件名里带日期就按文件名的。账号概览的表自己带日期</span>
      </div>
    </Panel>
  )
}

const KINDS = [
  { kind: '观看', has: '曝光、观看、封面点击率、平均观看时长、完播率' },
  { kind: '互动', has: '点赞、评论、收藏、分享' },
  { kind: '涨粉', has: '新增关注、取消关注、净涨粉、主页访客、主页转粉率' },
  { kind: '发布', has: '发了几篇（图文、视频）' },
]

/** 怎么从小红书后台导出：账号概览四类（近 7 日 / 近 30 日），每篇笔记的数另说 */
function HowToExport({ v }: { v: View }) {
  return (
    <Panel title="从小红书后台导哪几份">
      <ol className="grid gap-2 text-[13px] leading-relaxed">
        <li><b className="font-medium">1.</b> 电脑上打开小红书创作服务平台，进“数据中心 › 账号概览”。</li>
        <li><b className="font-medium">2.</b> 时间选“近 30 日”（第一次）或“近 7 日”（以后每周补一次），观看、互动、涨粉、发布四类各点一次“导出数据”，得到四份 Excel。</li>
        <li><b className="font-medium">3.</b> 四份一起拖到左边。重叠的日子以后导的为准，不会重复累加。</li>
      </ol>
      <ul className="mt-3 grid gap-1.5 border-t pt-3 text-[12.5px]">
        {KINDS.map((k) => {
          const c = v.account.find((a) => a.kind === k.kind)
          return (
            <li key={k.kind} className="flex items-baseline gap-2">
              <span className="w-10 shrink-0 font-medium">{k.kind}</span>
              <span className="min-w-0 flex-1 text-muted-foreground">{k.has}</span>
              <span className={cn('num shrink-0 text-xs', c?.to ? 'text-ok' : 'text-muted-foreground')}>{c?.to ? `到 ${md(c.to)}` : '还没导'}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">这四份是整个账号每天的数，数据页“账号整体”用它。看每一篇笔记的曝光、收藏、涨粉（数据页下面的表）要另外导每篇笔记的数据表（有“笔记标题”那一列的）。</p>
    </Panel>
  )
}

function Status({ v }: { v: View }) {
  return (
    <Panel title="每篇笔记的数据">
      <dl className="grid gap-2 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">每篇笔记的数据截至</dt><dd className="num font-medium">{v.through ? md(v.through) : '还没有'}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">工作台里的笔记</dt><dd className="num font-medium">{v.notes} 篇</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">表放在</dt><dd className="truncate text-right text-xs" title={v.dir}>{v.dir}/</dd></div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">按“笔记标题”（对不上再按发布时间）找工作台里的笔记；还没在工作台里的笔记先不导，会在导入结果里列出来。</p>
    </Panel>
  )
}

function Runs({ runs }: { runs: RunRow[] }) {
  const undo = useWrite((id: string) => api.post(`/data/batches/${id}/undo`, {}), '撤销了，数回到导入之前')
  return (
    <Panel title="最近导入">
      {!runs.length ? <p className="text-sm text-muted-foreground">还没导过。</p> : (
        <ul className="grid gap-3">
          {runs.map((r) => {
            const undone = r.batch_status && r.batch_status !== '有效'
            return (
              <li key={r.id} className="text-[13px]">
                <div className="flex items-center gap-2">
                  <span className={cn('font-medium', r.status === '失败' && 'text-danger', undone && 'text-muted-foreground line-through')}>{r.data_date ? md(r.data_date) : '—'} · {undone ? '已撤销' : r.status}</span>
                  <span className="text-xs text-muted-foreground">{r.started_at.replace('T', ' ').slice(5, 16)}</span>
                  {r.batch_id && !undone && <Button size="xs" variant="ghost" className="ml-auto" disabled={undo.isPending} onClick={() => undo.mutate(r.batch_id!)}><RotateCcw />撤销</Button>}
                </div>
                {r.message && <p className="mt-0.5 text-muted-foreground">{r.message}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
