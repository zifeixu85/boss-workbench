// 公众号写作页面用的数据形状和接口地址（服务端在 server/modules/gzh/routes.ts）。归属：公众号写作模块。
import type { Draft } from '@shared/gzh/draft.ts'
import type { StyleConfig, ThemeInfo, PaletteInfo } from '@shared/gzh/theme-types.ts'

export const BASE = '/m/gzh'
export type Status = '选题' | '写稿中' | '定稿' | '已发布' | '已放弃'
export const STATUS_TABS = ['全部', '选题', '写稿中', '定稿', '已发布'] as const
/** 状态的颜色：写稿中 = 进行，定稿 = 待发 */
export const STATUS_TONE: Record<Status, 'neutral' | 'info' | 'warn' | 'ok'> = { 选题: 'neutral', 写稿中: 'info', 定稿: 'warn', 已发布: 'ok', 已放弃: 'neutral' }

export interface ArticleBrief { id: string; title: string; status: Status; account: string | null; version: number | null; people: string[]; created_by: string; updated_at: string; path: string }
export interface Article {
  id: string; title: string; angle: string | null; reason: string | null; status: Status; account: string | null
  created_by: string; published_on: string | null; published_url: string | null; kb_path: string | null; updated_at: string
}
export interface Version { version: number; draft: Draft; by: string; origin: string; note: string | null; at: string }
export interface Account { name: string; author: string; theme: string; positioning: string }
export interface ArticleDetail { article: Article; latest: Version | null; style: StyleConfig; styleName: string; account: Account | null; path: string; generated: string[] }
export interface ThemesData { themes: ThemeInfo[]; palettes: PaletteInfo[] }
