import { existsSync } from 'node:fs'
import { all, run, tx } from '../../db.ts'
import { readWorkbuddy, workbuddyFile } from './workbuddy.ts'

/** 完整索引很小，每次取一次；不以 db mtime 缓存，避免漏掉 WAL 的变化。 */
export function syncWorkbuddy(): number {
  const file = workbuddyFile()
  if (!file || !existsSync(file)) return 0
  const rows = readWorkbuddy(file) // 失败时保留上一份索引，不把暂时读不了当成被删。
  tx(() => {
    const ids = new Set(rows.map((s) => `workbuddy:${s.sid}`))
    for (const s of rows) run(`INSERT INTO pa_sessions
      (id, tool, sid, file, cwd, title, title_from, origin, kind, started_at, last_at, seen, source_status)
      VALUES (:id, 'workbuddy', :sid, :file, :cwd, :title, :titleFrom, 'WorkBuddy', :kind, :startedAt, :lastAt, :seen, :status)
      ON CONFLICT(id) DO UPDATE SET file=:file, cwd=:cwd, title=:title, title_from=:titleFrom,
      kind=:kind, started_at=:startedAt, last_at=:lastAt, seen=:seen, source_status=:status`,
    { ...s, id: `workbuddy:${s.sid}`, file, seen: s.seen === null ? null : s.seen ? 1 : 0 })
    // 已删除 / 转云端的对话不再展示；只动工作台缓存，手动标记保留。
    for (const s of all<{ id: string }>("SELECT id FROM pa_sessions WHERE tool='workbuddy' AND origin='WorkBuddy'")) {
      if (!ids.has(s.id)) run('DELETE FROM pa_sessions WHERE id=:id', { id: s.id })
    }
  })
  return 1
}
