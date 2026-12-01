// WorkBuddy 5.11.3 的本机 SQLite 索引，不是公开 API。只 SELECT 白名单元信息。
// 不打开原库的 SQLite 连接：复制稳定的 db/WAL 到私有临时目录，读完立即清除。
import { copyFileSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Inferred, Mark } from './status.ts'

export function workbuddyHome(): string | null {
  if (process.env.PA_WORKBUDDY_HOME !== undefined) return process.env.PA_WORKBUDDY_HOME || null
  // node --test 的子进程也继承这个标记；测试只有显式指定夹具才读取。
  if (process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === 'test') return null
  return process.env.WORKBUDDY_CONFIG_DIR || join(homedir(), '.workbuddy')
}
export const workbuddyFile = () => { const home = workbuddyHome(); return home ? join(home, 'workbuddy.db') : null }

export type WorkbuddySession = {
  sid: string; cwd: string; title: string; titleFrom: string; startedAt: string; lastAt: string
  status: string; seen: boolean | null; kind: '对话' | '脚本'
}
const stamp = (file: string) => {
  try { const s = statSync(file); return `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}` } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw e
  }
}
const iso = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return ''
  const d = new Date(value)
  return Number.isFinite(d.getTime()) ? d.toISOString() : ''
}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export function readWorkbuddy(file: string): WorkbuddySession[] {
  const files = [file, file + '-wal', file + '-journal']
  const before = files.map(stamp)
  if (!before[0]) throw new Error('WorkBuddy 索引不存在')
  if (before[2] && statSync(files[2]).size) throw new Error('WorkBuddy 正在写入索引，稍后重试')
  const temp = mkdtempSync(join(tmpdir(), 'pa-workbuddy-'))
  let db: DatabaseSync | undefined
  try {
    const snapshot = join(temp, 'workbuddy.db')
    copyFileSync(file, snapshot)
    if (before[1]) copyFileSync(files[1], snapshot + '-wal')
    if (files.some((f, i) => stamp(f) !== before[i])) throw new Error('WorkBuddy 索引在读取时变化，稍后重试')
    // 只在临时副本恢复 WAL / 创建 shm；原库、原 WAL、原 shm 不写、不加数据库锁。
    db = new DatabaseSync(snapshot)
    db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 0;')
    const columns = new Set((db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).map((r) => r.name))
    for (const c of ['id', 'cwd', 'title', 'status', 'created_at', 'updated_at', 'deleted_at']) {
      if (!columns.has(c)) throw new Error('WorkBuddy 会话索引格式不受支持（缺少 ' + c + '）')
    }
    const optional = (name: string) => columns.has(name) ? name : `NULL AS ${name}`
    const rows = db.prepare(`SELECT id, cwd, title, status, created_at, updated_at,
      ${['custom_title', 'last_activity_at', 'unread', 'is_background_automation', 'transport'].map(optional).join(', ')}
      FROM sessions WHERE deleted_at IS NULL OR deleted_at = -1`).all()
    return rows.flatMap((r) => {
      const sid = text(r.id), startedAt = iso(r.created_at)
      // updated_at 也会因改名 / 已读更新；有活动时间时优先它，不把改名算成刚聊过。
      const lastAt = iso(r.last_activity_at) || iso(r.updated_at) || startedAt
      if (!sid || !startedAt || !lastAt || (r.transport && r.transport !== 'local')) return []
      const custom = text(r.custom_title), title = custom || text(r.title)
      return [{ sid, cwd: text(r.cwd), title: (title || `WorkBuddy · ${sid.slice(0, 8)}`).slice(0, 120),
        titleFrom: title ? 'WorkBuddy 索引' : '对话编号', startedAt, lastAt,
        status: text(r.status).toLowerCase(), seen: r.unread === 0 ? true : r.unread === 1 ? false : null,
        kind: r.is_background_automation === 1 ? '脚本' as const : '对话' as const }]
    })
  } finally { try { db?.close() } finally { rmSync(temp, { recursive: true, force: true }) } }
}

/** 不用“很久没动”推成完成；WorkBuddy 的完成只指应用这一轮结束，不代表业务验收。 */
export function workbuddyStatus(s: { status: string; lastAt: string; seen: boolean | null }, now: number, mark: Mark = {}): Inferred {
  if (mark.status && mark.statusAt && mark.statusAt >= s.lastAt) return { status: mark.status as Inferred['status'], why: '你手动改的', inferred: false }
  if (s.status === 'completed') {
    const read = s.seen === true || !!(mark.readAt && mark.readAt >= s.lastAt)
    return { status: read ? '做完了' : '做完未读', why: `WorkBuddy 标记本轮已结束；${read ? '已看过' : s.seen === false ? '应用标记未读' : '是否已读未知'}，不代表项目已验收`, inferred: s.seen === null && !read }
  }
  if (s.status === 'error' || s.status === 'terminated') return { status: '没做完', why: `WorkBuddy 标记本轮${s.status === 'error' ? '出错' : '已中止'}`, inferred: false }
  if (s.status === 'running' && now - Date.parse(s.lastAt) <= 15 * 60000) return { status: '进行中', why: 'WorkBuddy 标记运行中，近 15 分钟有活动', inferred: true }
  return { status: '未知', why: `WorkBuddy 状态${s.status ? `为 ${s.status}` : '缺失'}，不足以确认这一轮是否结束`, inferred: true }
}
