import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { readWorkbuddy, workbuddyHome, workbuddyStatus } from '../files/server/modules/pa/workbuddy.ts'

const at = Date.parse('2026-12-01T03:00:00Z')
function fixture(t: { after: (fn: () => void) => void }, legacy = false) {
  const dir = mkdtempSync(join(tmpdir(), 'wb-metadata-test-')), file = join(dir, 'workbuddy.db')
  const db = new DatabaseSync(file)
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  db.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, cwd TEXT, title TEXT, status TEXT,
    created_at INTEGER, updated_at INTEGER, deleted_at INTEGER, body TEXT${legacy ? '' : ', custom_title TEXT, last_activity_at INTEGER, unread INTEGER, is_background_automation INTEGER, transport TEXT'});
    CREATE TABLE session_usage (session_id TEXT, used INTEGER, size INTEGER, credit_json TEXT);`)
  const insert = (id: string, patch: Record<string, unknown> = {}) => {
    const row = { id, cwd: '/virtual/海风礼盒', title: '虚构标题', status: 'completed', created_at: at - 60000, updated_at: at,
      deleted_at: null, body: '正文禁止读取-哨兵', ...(!legacy ? { custom_title: '', last_activity_at: at - 1000, unread: 1, is_background_automation: 0, transport: 'local' } : {}), ...patch }
    db.prepare(`INSERT INTO sessions (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map(() => '?').join(',')})`).run(...Object.values(row) as (string | number | null)[])
  }
  return { dir, file, db, insert }
}

test('WorkBuddy 只取白名单元信息，标题优先自定义，无标题用编号；未知轮数/用量不造 0', (t) => {
  const f = fixture(t); f.insert('custom', { custom_title: '虚构礼盒清单' }); f.insert('abcdefgh-other', { title: null })
  const rows = readWorkbuddy(f.file)
  assert.equal(rows[0].title, '虚构礼盒清单'); assert.equal(rows[0].lastAt, new Date(at - 1000).toISOString())
  assert.equal(rows[1].title, 'WorkBuddy · abcdefgh')
  assert.doesNotMatch(JSON.stringify(rows), /正文禁止读取|body|credit|usage|turns/)
  assert.equal(rows[0].seen, false)
})
test('WorkBuddy 排除软删和云端，-1 仍在；自动化分脚本；坏时间跳过', (t) => {
  const f = fixture(t)
  f.insert('active', { deleted_at: -1 }); f.insert('deleted', { deleted_at: at }); f.insert('cloud', { transport: 'cloud' })
  f.insert('automation', { is_background_automation: 1 }); f.insert('invalid', { created_at: 'bad' })
  const rows = readWorkbuddy(f.file)
  assert.deepEqual(rows.map((r) => r.sid), ['active', 'automation']); assert.equal(rows[1].kind, '脚本')
})
test('WorkBuddy 兼容缺可选列的旧表，缺必需列报格式错误', (t) => {
  const f = fixture(t, true); f.insert('legacy')
  assert.equal(readWorkbuddy(f.file)[0].seen, null)
  f.db.exec('ALTER TABLE sessions RENAME COLUMN title TO removed_title')
  assert.throws(() => readWorkbuddy(f.file), /格式不受支持/)
})
test('WorkBuddy 读到已提交 WAL，原库事务不被阻塞；原 db/WAL/shm 字节不变', (t) => {
  const f = fixture(t); f.db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;'); f.insert('wal')
  f.db.exec('BEGIN IMMEDIATE; UPDATE sessions SET title=\'未提交内容\'')
  const files = ['', '-wal', '-shm'].map((s) => f.file + s), before = files.map((p) => readFileSync(p))
  try {
    assert.equal(readWorkbuddy(f.file)[0].title, '虚构标题')
    files.forEach((p, i) => assert.deepEqual(readFileSync(p), before[i]))
  } finally { f.db.exec('ROLLBACK') }
})
test('WorkBuddy 未知状态、过期 running 和老 error 不会被判成已完成；手动标记仍有效', () => {
  const base = { status: 'new-version-state', lastAt: new Date(at - 20 * 864e5).toISOString(), seen: true }
  for (const status of ['pending', '', 'running', 'new-version-state']) assert.equal(workbuddyStatus({ ...base, status }, at).status, '未知')
  for (const status of ['error', 'terminated']) assert.equal(workbuddyStatus({ ...base, status }, at).status, '没做完')
  assert.equal(workbuddyStatus({ ...base, status: 'completed', seen: false }, at).status, '做完未读')
  assert.equal(workbuddyStatus({ ...base, status: 'completed' }, at).status, '做完了')
  assert.equal(workbuddyStatus({ ...base, status: 'running', lastAt: new Date(at).toISOString() }, at).status, '进行中')
  assert.equal(workbuddyStatus(base, at, { status: '在等我', statusAt: new Date(at).toISOString() }).status, '在等我')
})
test('WorkBuddy 测试默认不读真实主目录；显式夹具路径或空字符串禁用优先', () => {
  const old = process.env.PA_WORKBUDDY_HOME
  try {
    delete process.env.PA_WORKBUDDY_HOME; assert.equal(workbuddyHome(), null)
    process.env.PA_WORKBUDDY_HOME = '/virtual/夹具'; assert.equal(workbuddyHome(), '/virtual/夹具')
    process.env.PA_WORKBUDDY_HOME = ''; assert.equal(workbuddyHome(), null)
  } finally { if (old === undefined) delete process.env.PA_WORKBUDDY_HOME; else process.env.PA_WORKBUDDY_HOME = old }
})
test('WorkBuddy 无源文件或失败不会留下临时副本', (t) => {
  const f = fixture(t); f.db.exec('DROP TABLE sessions')
  const temps = () => readdirSync(tmpdir()).filter((n) => n.startsWith('pa-workbuddy-')).sort()
  const before = temps()
  assert.throws(() => readWorkbuddy(f.file), /格式不受支持/)
  assert.throws(() => readWorkbuddy(join(f.dir, 'missing.db')), /不存在/)
  assert.deepEqual(temps(), before)
})
