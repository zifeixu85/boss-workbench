// 所有对象共用核心详情；个人助理通过 objectKnowledge 接入点补充对话与文件。
import { ObjectDetail } from '@/features/objects/ObjectDetail'
export function ObjectSheet({ path, onClose }: { path: string | null; onClose: () => void }) {
  return path ? <ObjectDetail key={path} reference={{ path }} onClose={onClose} /> : null
}
