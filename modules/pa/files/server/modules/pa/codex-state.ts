// Codex 桌面版自己记的看没看、归档没有：在 ~/.codex/state_5.sqlite 的 threads、thread_read_receipts 两张表里。
// 只读打开，只取这两个标记。不是公开接口，各版本的表不一样（Codex 26.928 就没有 thread_read_receipts）：
// 先查库里有哪些表、哪些列，没有的那部分当不知道（seen 留空，状态退回推断；archived 当没归档），不报错。
// 纯函数：只碰传进来的这个库文件，不碰工作台数据库，方便单独测。
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export type CodexState = { seen: boolean | null; archived: boolean }

/** 这张表有哪些列；表不在就是空的 */
function columnsOf(db: DatabaseSync, table: string): Set<string> {
  const found = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
  if (!found) return new Set()
  return new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name))
}

export function readCodexState(file: string, ids: string[]): Map<string, CodexState> {
  const out = new Map<string, CodexState>()
  if (!ids.length || !existsSync(file)) return out
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const threads = columnsOf(db, 'threads')
    if (!threads.has('id')) return out
    const receipts = columnsOf(db, 'thread_read_receipts')
    const hasReceipts = receipts.has('thread_id') && receipts.has('first_unread_turn')
    const archived = threads.has('archived') ? 't.archived' : '0'
    const q = db.prepare(hasReceipts
      ? `SELECT ${archived} AS archived, r.thread_id AS rid, r.first_unread_turn AS unread FROM threads t LEFT JOIN thread_read_receipts r ON r.thread_id = t.id WHERE t.id = ?`
      : `SELECT ${archived} AS archived, NULL AS rid, NULL AS unread FROM threads t WHERE t.id = ?`)
    for (const id of ids) {
      const r = q.get(id) as { archived: number | null; rid: string | null; unread: string | null } | undefined
      if (r) out.set(id, { seen: r.rid ? r.unread === null : null, archived: !!r.archived })
    }
  } finally { db.close() }
  return out
}
