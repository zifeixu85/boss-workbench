// 公众号写作页面用的数据形状和接口地址（服务端在 server/modules/gzh/routes.ts）。归属：公众号写作模块。
import type { Draft } from '@shared/gzh/draft.ts'
import type { StyleConfig, ThemeInfo, PaletteInfo } from '@shared/gzh/theme-types.ts'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const BASE = '/m/gzh'
export type Status = '选题' | '写稿中' | '定稿' | '已发布' | '已放弃'
export const STATUS_TABS = ['全部', '选题', '写稿中', '定稿'] as const
/** 状态的颜色：写稿中 = 进行，定稿 = 待发 */
export const STATUS_TONE: Record<Status, 'neutral' | 'info' | 'warn' | 'ok'> = { 选题: 'neutral', 写稿中: 'info', 定稿: 'warn', 已发布: 'ok', 已放弃: 'neutral' }

export interface ArticleBrief {
  id: string; title: string; status: Status; account: string | null; version: number | null; people: string[]; created_by: string; updated_at: string; path: string
  published_on: string | null; published_url: string | null
}
export interface Article {
  id: string; title: string; angle: string | null; reason: string | null; status: Status; account: string | null
  created_by: string; published_on: string | null; published_url: string | null; kb_path: string | null; updated_at: string
}
export interface Version { version: number; draft: Draft; by: string; origin: string; note: string | null; at: string }
export interface Account {
  name: string; author: string; theme: string; positioning: string; audience: string; persona: string; style: string; avoid: string[]; status: string; updated: string; path: string
}
export type Field = 'title' | 'digest' | 'opening' | 'angle'
export interface Message {
  id: string; role: 'user' | 'ai'; author: string; text: string; status: 'running' | 'done' | 'failed' | 'stopped'; kind: string
  options: { field: Field; items: { text: string; note: string }[]; chosen: number | null } | null
  refs: string[]; files_read: string[]; version: number | null; progress: string | null; error: string | null; duration_ms: number | null; created_at: string
}
export interface CodexStatus { available: boolean; detail: string; version: string | null; timeout_s: number; slow_s: number }
export interface ArticleDetail {
  article: Article; latest: Version | null; style: StyleConfig; styleName: string; account: Account | null; path: string; generated: string[]
  messages: Message[]; running: boolean
}

/** 一篇的全部（稿件、排版、对话）。Codex 在写的时候每 1.2 秒刷新一次，写完就停 */
export function useArticle(id: string) {
  return useQuery<ArticleDetail>({
    queryKey: [`${BASE}/articles/${id}`], queryFn: () => api.get<ArticleDetail>(`${BASE}/articles/${id}`), enabled: !!id,
    retry: (n, e) => !/没有这篇/.test((e as Error).message) && n < 2, refetchInterval: (q) => (q.state.data?.running ? 1200 : false),
  })
}
export interface ThemesData { themes: ThemeInfo[]; palettes: PaletteInfo[] }
