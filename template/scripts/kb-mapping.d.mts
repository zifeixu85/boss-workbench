export type ObjectNames = { sections: Record<string, string>; fields: Record<string, string[]>; writable: boolean; listed: boolean; stripDate: boolean }
export type ObjectClass = { type: string; folder: string; patterns: string[]; statusField: string; custom: boolean; names: ObjectNames }
export type Mapping = { classes: ObjectClass[]; overlaps: string[]; problems: string[]; positions: Record<string, { path: string }>; extraPositions: Record<string, { path: string; from: string }>; profile: { path: string; kind: string } | null }
export const SECTION_KEYS: string[]
export const FIELD_KEYS: string[]
export const STRIP_DATE_KEY: string
export const WRITABLE_KEY: string
export const DATED_HEADINGS: string
export function readMapping(root: string, source?: ReturnType<typeof import("./registration.mjs").resolveRegistration>): Mapping
export function sections(text: string): { title: string; start: number; end: number; body: string }[]
export function writable(cls: ObjectClass): boolean
export function safeRel(name: string): boolean
export function isNewSkeleton(root: string): boolean
