// 哪些对话算这个工作台的（外测 B8，2026-12-06）：驾驶舱的卡和今日摘要只算这些，本机别的项目的 Codex / Claude 对话不混进来。
// 算：文件夹在知识库根目录里（两边都先解析真实路径再比），或能认到工作台里的对象（工作文件夹、名字、手动指的）；演示夹具照旧算。
import { realpathSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'

/** 真实路径；文件夹已经不在了，就解析还在的那层上级再接回去（对话记录里的文件夹可能删了） */
function realOr(p: string): string {
  const abs = resolve(p)
  try { return realpathSync(abs) } catch {
    const up = dirname(abs)
    return up === abs ? abs : join(realOr(up), basename(abs))
  }
}

/** 对话的文件夹在知识库根目录里（macOS 的 /var 与 /private/var、软链接都算同一处；“知识库-旧”这类同名前缀不算） */
export function cwdInRoot(cwd: string, root: string): boolean {
  if (!cwd || !root) return false
  const dir = realOr(cwd), base = realOr(root)
  return dir === base || dir.startsWith(base.endsWith(sep) ? base : base + sep)
}

export function belongsHere(s: { demo: boolean; object: unknown; cwd: string }, root: string): boolean {
  return s.demo || !!s.object || cwdInRoot(s.cwd, root)
}
