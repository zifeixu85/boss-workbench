import { Link } from 'react-router'
import { useApi } from '@/lib/api'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { Failed, EmptyNote } from '@/components/chart-kit'
import { StatusBadge } from '@/components/status'
import { TokenUsageView } from '@/components/token-usage'
import type { Automation } from '@shared/automations'
const time = (v: string | null | undefined) => v ? new Date(v).toLocaleString() : '尚未提供'
export default function AutomationsPage() {
  const { data, error, refetch } = useApi<Automation[]>('/automations')
  return <><PageHeader eyebrow="我的助理" title="自动任务" desc="集中查看规则和运行回报。外部任务由 Codex、系统定时或助理执行，这里登记不等于已经启动。" /><PageBody className="grid min-w-0 gap-4">
    <div className="flex flex-wrap gap-4 text-sm text-primary"><Link to="/sources">数据源</Link><Link to="/imports/rules">导入规则</Link><Link to="/imports/history">导入历史</Link></div>
    {error && <Failed message={error.message} onRetry={() => refetch()} />}
    {!data ? <p>读取登记…</p> : !data.length ? <Panel><EmptyNote>还没有登记任务。让执行方用 automation-register 登记规则，每次执行后用 automation-record 回报。</EmptyNote></Panel> : <>
      {data.some((t) => t.alert) && <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">{data.filter((t) => t.alert).length} 项需要处理，已放在最前面。失败、很久没跑和已过登记时间都以回报记录判断。</p>}
      {data.map((t) => <Panel key={`${t.kind}:${t.id}`} title={t.name} action={<StatusBadge value={t.status} tone={t.alert ? 'warn' : 'neutral'} />}>
        <div className="grid min-w-0 gap-3 text-sm [overflow-wrap:anywhere]">
          <p><b>{t.runner}</b> · {t.schedule}</p><p className="text-muted-foreground">来源：{t.source}{t.source_id && <> · <Link className="text-primary underline" to={`/sources?source=${encodeURIComponent(t.source_id)}`}>查看数据源和导入记录</Link></>}</p>
          <dl className="grid gap-1"><div>联系人：{t.scope.people.join('、') || '未登记'}</div><div>群聊：{t.scope.groups.join('、') || '未登记'}</div><div>文件夹：{t.scope.folders.join('、') || '未登记'}</div>{t.scope.note && <div>{t.scope.note}</div>}</dl>
          <div className="grid gap-2 sm:grid-cols-2"><p>最近运行：{t.last ? time(t.last.finished_at || t.last.started_at) : '还没跑过'}<br />带回：{t.last?.rows_count === null || !t.last ? '条数未提供' : `${t.last.rows_count} 条`}</p><p>下次：{time(t.next_run_at)}<br /><span className="text-xs text-muted-foreground">{t.next_note}</span></p></div>
          {t.last?.note && <p className={t.alert ? 'text-warn' : ''}>{t.last.note}</p>}
          <p className="rounded-md bg-muted p-2 text-xs">{t.edit_note}</p>
          {t.token_usage ? <TokenUsageView usage={t.token_usage} /> : <p className="text-xs text-muted-foreground">Token：未关联可读取的对话计数。</p>}
          <details><summary className="cursor-pointer">最近运行记录（{t.runs.length}）</summary><ul className="mt-2 grid gap-2 text-xs">{t.runs.map((r) => <li key={r.key}>{time(r.started_at)} · {r.status} · {r.rows_count === null ? '条数未提供' : `${r.rows_count} 条`}{r.note && ` · ${r.note}`}{r.session_ids.map((s) => <Link key={s} className="ml-2 text-primary underline" to={`/progress?s=${encodeURIComponent(s)}`}>关联对话</Link>)}</li>)}</ul></details>
        </div>
      </Panel>)}
    </>}
    <p className="text-xs text-muted-foreground">微信只是一类登记项。本页不读取微信、不修改 Codex 自动化，也不替执行方跑任务。</p>
  </PageBody></>
}
