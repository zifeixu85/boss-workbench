// 数据异常提醒：经营规则每天早上算一遍（退款率、推广 ROI、库存），再加上没跟上的数据源
import { Link } from 'react-router'
import { ListPlus, Search } from 'lucide-react'
import type { Alert } from '@/lib/types'
import { useOverlay } from '@/app/overlay'
import { Panel, PanelMore } from '@/components/page'
import { StatusBadge } from '@/components/status'
import { EmptyNote } from '@/components/chart-kit'
import { Button } from '@/components/ui/button'
import { GoLink } from './parts'

const KIND: Record<string, string> = { 退款: '经营 · 退款', 推广: '经营 · 推广', 库存: '经营 · 库存', 导入失败: '数据源', 更新超时: '数据源' }

/** 没触发规则不等于数据完整，也不能据此断言经营正常。 */
function emptyText(hasBiz: boolean, sources: number) {
  if (!hasBiz && !sources) return { desc: '还没有经营数据', note: '还没有经营数据，也还没接数据源。接上以后，退款、推广、库存不对劲，或者数据没按时到，会在这里提醒。' }
  if (!hasBiz) return { desc: '还没有经营数据', note: '数据源接好了，但还没有各渠道的经营数据。导入以后，这里会按规则检查退款、推广和库存。' }
  if (!sources) return { desc: '没有待处理的数据提醒', note: '已有的数里没发现退款、推广、库存的异常；有渠道没数的，那部分看不出来。还没接数据源，数据是手动导入的。' }
  return { desc: '没有待处理的数据提醒', note: '已有的数里没发现退款、推广、库存的异常，数据源也都按时更新了；有渠道没数的，那部分看不出来。' }
}

export function AlertsPanel({ alerts, hasBiz = true, sources = 1 }: { alerts: Alert[]; hasBiz?: boolean; sources?: number }) {
  const ov = useOverlay()
  const biz = alerts.filter((a) => a.module === 'biz').length
  const empty = emptyText(hasBiz, sources)
  return (
    <Panel footer={<>{biz > 0 && <PanelMore to="/biz" total={biz} shown={alerts.slice(0, 4).filter(a => a.module === 'biz').length} unit="处经营提醒" label="看经营异常" />}{(alerts.length > biz || !alerts.length) && <PanelMore to={hasBiz || sources ? '/sources' : '/imports'} total={alerts.length - biz} shown={alerts.slice(0, 4).filter(a => a.module !== 'biz').length} unit="处数据提醒" label={hasBiz || sources ? '查看数据源' : '导入数据'} />}</>} title="数据异常提醒" desc={alerts.length ? `${biz} 处经营数据不对劲，${alerts.length - biz} 个数据源没跟上；每条都附了从数据里找到的线索` : empty.desc}
      action={<GoLink to={hasBiz || sources ? '/sources' : '/imports'}>{hasBiz || sources ? '数据源' : '导入数据'}</GoLink>} bodyClass="p-0">
      {alerts.length ? (
        <ul className="divide-y">
          {alerts.slice(0, 4).map((a) => (
            <li key={a.id} className="grid gap-x-6 gap-y-2 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StatusBadge value={a.level} />
                  <span className="font-medium">{a.title}</span>
                  <span className="text-xs text-muted-foreground">{KIND[a.kind] ?? a.kind}</span>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">{a.detail}</p>
                {a.cause && <p className="mt-1 flex gap-1.5 text-[13px] leading-relaxed"><Search className="mt-[3px] size-3.5 shrink-0 text-primary" aria-hidden /><span><span className="text-muted-foreground">线索：</span>{a.cause}</span></p>}
              </div>
              <div className="flex gap-2 md:justify-end">
                <Button size="sm" variant="outline" asChild><Link to={a.link}>去看</Link></Button>
                <Button size="sm" variant="ghost" onClick={() => ov.openNew('todo', { text: `查一下：${a.title}` })}><ListPlus />转成待办</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="p-5"><EmptyNote>{empty.note}</EmptyNote></div>}
    </Panel>
  )
}
