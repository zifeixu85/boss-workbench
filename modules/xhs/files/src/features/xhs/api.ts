// 内容中心取数和写入。Codex 在后台跑的时候（写稿、出选题、复盘），对应的数据每 1.2 秒刷新一次，跑完就停。归属：小红书内容模块。
import { useQuery } from '@tanstack/react-query'
import { api, useApi, useWrite } from '@/lib/api'
import type { CenterToday, CoverStyleItem, Draft, Piece, PieceDetail, ReviewDetail, StudioData } from './types'

const POLL = 1200

export const usePieces = () => useApi<Piece[]>('/m/xhs/pieces')
export const usePiece = (id: string | null) => useApi<PieceDetail>(id ? `/m/xhs/pieces/${id}` : null)

export function useCenter() {
  return useQuery<CenterToday>({ queryKey: ['/m/xhs/center'], queryFn: () => api.get('/m/xhs/center'), refetchInterval: (q) => (q.state.data?.topics.running ? POLL : false) })
}
export function useStudio(id: string | undefined) {
  return useQuery<StudioData>({ queryKey: [`/m/xhs/pieces/${id}/studio`], queryFn: () => api.get(`/m/xhs/pieces/${id}/studio`), enabled: !!id, retry: (n, e) => !/找不到/.test((e as Error).message) && n < 2, refetchInterval: (q) => (q.state.data?.running ? POLL : false) })
}
export function useReviewDetail(week: string | null) {
  return useQuery<ReviewDetail>({ queryKey: [`/m/xhs/reviews/${week}`], queryFn: () => api.get(`/m/xhs/reviews/${week}`), enabled: !!week, refetchInterval: (q) => (q.state.data?.running ? POLL : false) })
}

export const usePatchPiece = (msg?: string) => useWrite(({ id, ...b }: { id: string } & Record<string, unknown>) => api.patch<Piece>(`/m/xhs/pieces/${id}`, b), msg ?? ((p) => `「${(p as Piece).title}」已更新`))
export const useCreatePiece = () => useWrite((b: Record<string, unknown>) => api.post<Piece>('/m/xhs/pieces', b))
export const usePublish = () => useWrite(({ id, ...b }: { id: string; published_at?: string; publish_url?: string | null }) => api.post<Piece>(`/m/xhs/pieces/${id}/publish`, b), '已标记为已发布，数据导进来后自动对上')
export const useSaveVersion = () => useWrite(({ id, data, note }: { id: string; data: Draft; note?: string }) => api.post<{ version: number }>(`/m/xhs/pieces/${id}/versions`, { data, note }), (r) => `已保存 · v${(r as { version: number }).version}`)
export const useRestore = () => useWrite(({ id, version }: { id: string; version: number }) => api.post<{ version: number }>(`/m/xhs/pieces/${id}/restore`, { version }), (r) => `已恢复，存为 v${(r as { version: number }).version}`)
/** 内置封面风格（方案 A）：风格清单；让本机 Codex 照着样张出封面（进度在对话里） */
export const useCoverStyles = () => useApi<CoverStyleItem[]>('/m/xhs/cover-styles')
export const useGenerateCover = () => useWrite(({ id, ...b }: { id: string; style: string; text: string; extra: string; photos: string[] }) => api.post<{ ai_id: string }>(`/m/xhs/pieces/${id}/cover`, b), '已经让本机 Codex 出封面了，进度在左边对话里')
/** 照片先在浏览器里缩到长边 1600 像素、转成 jpg（手机原图动辄几 MB；出封面用不着那么大） */
async function shrinkPhoto(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('这张照片打不开，换一张 jpg 或 png') })
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/jpeg', 0.88)
}
/** 上传一张出封面用的照片：工作台的写接口只收 JSON，照片缩小后用 base64 传 */
export async function uploadCoverPhoto(id: string, file: File): Promise<string> {
  const data = await shrinkPhoto(file)
  const name = `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`
  const r = await api.post<{ asset: string }>(`/m/xhs/pieces/${encodeURIComponent(id)}/cover-photos`, { name, data })
  return r.asset
}
/** 上传一张图片页（同样先缩小再传），回素材编号；放进第几页由创作页改稿件 */
export async function uploadPageImage(id: string, file: File): Promise<string> {
  const data = await shrinkPhoto(file)
  const name = `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`
  const r = await api.post<{ asset: string }>(`/m/xhs/pieces/${encodeURIComponent(id)}/page-images`, { name, data })
  return r.asset
}
export const useSend = () => useWrite(({ id, text, pin }: { id: string; text: string; pin?: string | null }) => api.post<{ ai_id: string }>(`/m/xhs/pieces/${id}/messages`, { text, pin }))
export const useGenerateTopics = () => useWrite((b: { direction?: string; count?: number }) => api.post<{ job_id: string }>('/m/xhs/topics/generate', b), '已经让本机 Codex 出选题了，写好会出现在灵感池')
