import type { TokenUsage } from './token-usage.ts'
import type { ObjectLayout } from './object-layout.ts'
/** 对象详情的跨模块只读协议。模块补充知识库、对话与文件；核心补业务数据。 */
export type ObjectRef = { kind?: 'project' | 'client'; id?: string; path?: string }
export type ObjectTimeline = { id: string; at: string; text: string; source: string; basePath?: string; to?: string; pending?: boolean }
export type ObjectFile = { name: string; path?: string; to?: string; note?: string }
export type ArtifactLink = { name:string; href:string; folderHref:string; draft:boolean; related:number }
export type KnowledgeObject = {
  artifacts?: ArtifactLink[]
  token_usage?: TokenUsage
  path: string; name: string; type: string; status: string; updated: string; fields: Record<string, string>
  sectionNames?: Record<string, string>
  now: string; next: { text: string; done: boolean; checkbox?: boolean }[]; timeline: ObjectTimeline[]; files: ObjectFile[]; warnings: string[]
}
export type DetailCore = {
  kind: 'project' | 'client'; id: string; name: string; status: string; updated: string; next: string
  owner: string; due: string; goal: string; waiting: string; risk: string; lastContact: string; nextFollow: string
  budget: number | null; contract: number | null; clientId: string | null
}
export type DetailItem = { id: string; title: string; status: string; date: string; note?: string; allDay?: boolean }
export type UnifiedObject = {
  name: string; type: string; core: DetailCore | null; knowledge: KnowledgeObject | null; warnings: string[]
  todos: DetailItem[]; events: DetailItem[]; milestones: DetailItem[]; promises: DetailItem[]
  receivables: { id: string; milestone: string; amount: number; received: number; due: string | null }[]
  timeline: ObjectTimeline[]
  layout: ObjectLayout; sections: Record<string, string>; risks: string[]
}

// 只消除空白和等价标点，不抹掉小数点、负号等有含义的标点。
export const comparableStep = (text: string) => text.normalize('NFKC').replace(/\s/g, '')
  .replace(/。/g, '.').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
