// 整页和嵌入页与列表抽屉共用同一份对象详情。
import { useNavigate, useParams } from 'react-router'
import { ObjectDetail } from '@/features/objects/ObjectDetail'
export default function ClientPage({ embed: _embed }: { embed?: boolean }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  return <ObjectDetail reference={{ kind: 'client', id }} fullPage onClose={() => nav('/clients')} />
}
