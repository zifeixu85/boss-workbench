// 知识库“待确认”文件在哪：新库统一在 全局/待确认.md；
// 旧的手册库写在 全局/报告/待确认的发现.md，旧编号库写在 90-持续生长/待确认的发现.md，作兼容回退。
// 哪个在就用哪个（按这个顺序）；都没有时，旧编号库（有 90-持续生长/）回退到它，其余用新位置。
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const FINDINGS_CANDIDATES = ['全局/待确认.md', '全局/报告/待确认的发现.md', '90-持续生长/待确认的发现.md'] as const

/** 知识库根目录下的相对路径 */
export function findingsFile(root: string): string {
  const hit = FINDINGS_CANDIDATES.find((rel) => existsSync(join(root, rel)))
  if (hit) return hit
  return existsSync(join(root, '90-持续生长')) && !existsSync(join(root, '全局')) ? FINDINGS_CANDIDATES[2] : FINDINGS_CANDIDATES[0]
}

/** 从待确认文件所在文件夹回到知识库根目录的相对前缀（写发现卡里的链接用） */
export function toRootFrom(rel: string): string {
  return '../'.repeat(rel.split('/').length - 1)
}
