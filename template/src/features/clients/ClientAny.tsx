// 一位客户点开用哪套详情（2026-12-09）：
//   标了大客户、工作台又装着大客户的页面 → 完整的客户档案：联系人与决策人、喜好与忌讳、生日和重要日子、订单与消费、关怀（ClientBody，4 个页签）；
//   别的联系人 → 和项目共用的对象详情（ObjectDetail）。
// 两种都走同一个入口：抽屉（?client=）、整页（/clients/:id）、嵌入页。核心只看“大客户那一页装没装”，不认模块的名字。
import { pageInstalled } from '@/app/has-page'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DetailSheet } from '@/components/sheet-shell'
import { ObjectDetail } from '@/features/objects/ObjectDetail'
import { ClientActions, ClientBody, ClientMeta, ClientTitle, useClientDetail } from './ClientDetail'

const FULL_PROFILE_PAGE = '/clients/key'

export function ClientAny({ id, onClose, fullPage = false }: { id: string; onClose: () => void; fullPage?: boolean }) {
  const hasFull = pageInstalled(FULL_PROFILE_PAGE)
  // 是不是大客户：读客户档案（和下面两套详情用的是同一个查询，不多取一次）。没装那一页就不取
  const q = useClientDetail(hasFull ? id : null)
  if (!hasFull || q.error || (q.data && q.data.client.key_account !== 1)) return <ObjectDetail reference={{ kind: 'client', id }} fullPage={fullPage} onClose={onClose} />
  if (!q.data) return fullPage ? <main className="mx-auto w-full max-w-5xl p-5"><Skeleton className="h-64" /></main> : <DetailSheet wide open onClose={onClose} eyebrow="客户"><Skeleton className="h-64" /></DetailSheet>
  return <FullProfile id={id} onClose={onClose} fullPage={fullPage} />
}

function FullProfile({ id, onClose, fullPage }: { id: string; onClose: () => void; fullPage: boolean }) {
  const { data } = useClientDetail(id)
  const title = <ClientTitle d={data} />
  const meta = <ClientMeta d={data} />
  const actions = <ClientActions id={id} withPageLink={!fullPage} />
  if (fullPage) return (
    <main className="@container mx-auto w-full max-w-5xl p-5">
      <div className="mb-5 flex flex-wrap gap-2"><Button variant="ghost" onClick={onClose}>回到列表</Button></div>
      <header className="mb-5">
        <div className="text-xs text-muted-foreground">大客户</div>
        <h1 className="font-heading text-xl font-semibold">{title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">{meta}</div>
        <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
      </header>
      <ClientBody d={data} />
    </main>
  )
  return <DetailSheet wide open onClose={onClose} eyebrow="大客户" title={title} meta={meta} actions={actions}><ClientBody d={data} /></DetailSheet>
}
