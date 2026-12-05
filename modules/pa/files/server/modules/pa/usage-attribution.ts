// 用量归属只认登记和 cwd，不用正文、名字相似或首句推断。
import { resolve, sep } from 'node:path'
import { workdirPaths } from './match.ts'
export type UsageSession = { id: string; title: string; cwd: string }
export type UsageAssistant = { key: string; name: string; thread: string }
export type UsageDispatch = { to: string; thread?: string; assistant?: string; project?: string }
export type UsageProject = { path: string; name: string; workdirs: string[] }
const unique = (xs: string[]) => [...new Set(xs)]
export function threadMatches(ref: string, s: UsageSession) {
  const url = ref.match(/(?:codex:\/\/threads\/|claude:\/\/code\/continue\?session=)([^)\s]+)/)?.[1]
  return !!ref && (ref === s.id || ref === s.id.slice(s.id.indexOf(':') + 1) || (url ? s.id.endsWith(`:${url}`) : ref === s.title))
}
export function attributeUsage(s: UsageSession, assistants: UsageAssistant[], dispatch: UsageDispatch[], projects: UsageProject[], home: string, root?: string) {
  const matches = dispatch.filter((d) => threadMatches(d.thread || d.to, s))
  const owners = unique([
    ...assistants.filter((a) => threadMatches(a.thread, s)).map((a) => a.key),
    ...matches.flatMap((d) => assistants.filter((a) => d.assistant === a.key || d.assistant === a.name || (!d.assistant && (d.to === a.name || d.to === a.thread))).map((a) => a.key)),
  ])
  const registered = unique(matches.flatMap((d) => projects.filter((p) => d.project === p.path || d.project === p.path.replace(/\.md$/, '')).map((p) => p.path)))
  let candidates = registered
  if (!candidates.length && s.cwd) {
    const cwd = resolve(s.cwd)
    const dirs = projects.flatMap((p) => p.workdirs.flatMap((w) => workdirPaths(w, home, root).map((dir) => ({ path: p.path, dir }))))
      .filter((w) => cwd === w.dir || cwd.startsWith(w.dir.endsWith(sep) ? w.dir : w.dir + sep))
    const longest = Math.max(0, ...dirs.map((d) => d.dir.length))
    candidates = unique(dirs.filter((d) => d.dir.length === longest).map((d) => d.path))
  }
  return { assistant: owners.length === 1 ? owners[0] : null, project: candidates.length === 1 ? candidates[0] : null,
    assistant_reason: owners.length > 1 ? '登记冲突' : owners.length ? '花名册或派单记录' : '未登记归属',
    project_reason: candidates.length > 1 ? '项目匹配冲突' : candidates.length ? registered.length ? '派单记录' : '项目文件夹' : '无匹配项目' }
}
