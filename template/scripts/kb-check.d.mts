export const NEXT_SAY: string
export { readMapping, sections as objectSections, SECTION_KEYS, DATED_HEADINGS, writable, safeRel, isNewSkeleton } from './kb-mapping.mjs'
export type { ObjectClass, ObjectNames } from './kb-mapping.mjs'
export { appendLogText, logOrder } from './object-log.mjs'
export const ASSISTANT_SAY: string
export const FOLDER_SAY: { reports: string; confirm: string }
export const DEFAULT_POSITIONS: Record<string, string>
export const DEFAULT_PATTERNS: string[]
export const SUMMARY_NAME: RegExp
export function isSummaryName(name: string): boolean
export type KbCheckClass = { custom?: boolean; name: string; folder: string; ok: boolean; why?: string; derived?: boolean; count?: number }
export type KbCheckStatus = '能用' | '要升级检查' | '还没建助理'
export type KbCheckPage = { id: 'progress' | 'outputs' | 'focus' | 'roles' | 'reports' | 'confirm'; label: string; status: KbCheckStatus; does: string; where?: string; need?: string; classes?: KbCheckClass[]; note?: string; kb?: boolean; fix?: string }
export type KbCheckSay = { say: string; for: '知识库' | '助理'; page?: 'reports' | 'confirm' }
export type KbCheck = { warnings?: string[]; root: string; kb: boolean; exists: boolean; profile: { path: string | null; kind: string | null }; positions: Record<string, string>; pages: KbCheckPage[]; unclaimed?: { folder: string; notes: number; why: string }[]; building?: string | null; ready: boolean; kbReady: boolean; says: KbCheckSay[]; next: string }
export const BUILDING: RegExp
export const CONTINUE_SAY: string
export function checkKb(root: string): KbCheck
export function checkText(r: KbCheck): string
export function folderLine(says: KbCheckSay[]): string
export function registeredPositions(text: string, root?: string): Set<string>
export type DerivedClass = { name: string; layer: string; folder: string; patterns: string[]; state: 'ok' | 'empty' | 'missing' }
export function deriveClasses(text: string, probe: (folder: string, patterns: string[], type: string) => boolean | 'ok' | 'empty' | 'missing'): DerivedClass[]
export function objectFiles(root: string, folder: string, patterns: string[] | undefined, type?: string, options?: { skip?: (path: string) => boolean }): string[]
export function splitPatterns(cell: string): string[]
export function readPositions(text: string, root?: string): Record<string, string>
export function readProfile(root: string): { path: string; kind: string; text: string } | null
export function knowledgeBaseIdentity(root: string): { kb: boolean; registered: boolean; profile: ReturnType<typeof readProfile> }
