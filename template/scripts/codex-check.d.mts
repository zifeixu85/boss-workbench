// codex-check.mjs 的类型（服务端 TypeScript 用）
export type MsixCodex = { dir: string; exe: string }
export type CodexInfo = { ready: boolean; bin: string | null; version: string | null; loggedIn: boolean; detail: string; fix: string | null; msix?: MsixCodex }
export type FindOpts = { remember?: string | null; spotlight?: boolean; system?: boolean; platform?: NodeJS.Platform; msix?: MsixCodex | null; canRun?: (p: string) => boolean }
export const NOT_FOUND: string
export const REMEMBER_FILE: string
export function codexCandidates(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform): string[]
export function msixCodex(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, deps?: { readdir?: (dir: string) => string[]; powershell?: () => string }): MsixCodex | null
export function notFoundText(env?: NodeJS.ProcessEnv, opts?: { platform?: NodeJS.Platform; msix?: MsixCodex | null }): string
export function winQuote(arg: string): string
export function codexSpawnPlan(bin: string, args: string[], platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv): { command: string; args: string[]; options: { shell: false; windowsVerbatimArguments?: boolean } }
export function spawnCodex(bin: string, args: string[], options?: import('node:child_process').SpawnOptions): import('node:child_process').ChildProcessWithoutNullStreams
export function spawnCodexSync(bin: string, args: string[], options?: import('node:child_process').SpawnSyncOptions): import('node:child_process').SpawnSyncReturns<string | Buffer>
export function findCodexBin(env?: NodeJS.ProcessEnv, opts?: FindOpts): string | null
export function rememberCodex(bin: string, file?: string | null): void
export function small(bin: string, args: string[], ms?: number): Promise<{ ok: boolean; text: string }>
export function findCodex(env?: NodeJS.ProcessEnv, opts?: FindOpts): Promise<CodexInfo>
