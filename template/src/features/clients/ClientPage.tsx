// 整页和嵌入页与列表抽屉共用同一个入口（ClientAny：大客户出完整档案，别的联系人出对象详情）。
import { Navigate, useNavigate, useParams } from 'react-router'
import { ClientAny } from './ClientAny'
const MOVED = new Set(['follow', 'pipeline', 'key', 'care', 'extract', 'receivables'])
export default function ClientPage({ embed: _embed }: { embed?: boolean }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  // 跟进清单、看板这些页在模块包里：没装时旧链接（提醒、书签）会落到这儿，退回联系人列表
  if (MOVED.has(id)) return <Navigate to="/clients" replace />
  return <ClientAny id={id} fullPage onClose={() => nav('/clients')} />
}
