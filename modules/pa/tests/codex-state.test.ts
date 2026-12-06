// Codex 桌面版自己记的看没看、归档没有（~/.codex/state_5.sqlite）。P1-9（2026-12-06）：
// Codex 26.928 的库里没有 thread_read_receipts 这张表，扫描报“有文件没读成：Codex 已读记录：no such table”。
// 改成先查库里有哪些表、哪些列：没有已读记录就只取归档，看没看留空（状态退回推断），不报错。
// 运行：node --test modules/pa/tests/*.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { readCodexState } from '../files/server/modules/pa/codex-state.ts'

function stateDb(t: { after: (f: () => void) => void }, sql: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'pa-codex-state-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'state_5.sqlite')
  const db = new DatabaseSync(file)
  db.exec(sql)
  db.close()
  return file
}

test('Codex 26.928 没有 thread_read_receipts：不报错，只取归档，看没看留空', (t) => {
  const file = stateDb(t, "CREATE TABLE threads (id TEXT PRIMARY KEY, archived INTEGER); INSERT INTO threads VALUES ('t1', 0), ('t2', 1);")
  const st = readCodexState(file, ['t1', 't2', 't3'])
  assert.deepEqual([...st.entries()], [['t1', { seen: null, archived: false }], ['t2', { seen: null, archived: true }]])
})

test('两张表都在：照旧读看没看（没有未读的一轮 = 看过）', (t) => {
  const file = stateDb(t, `CREATE TABLE threads (id TEXT PRIMARY KEY, archived INTEGER);
    CREATE TABLE thread_read_receipts (thread_id TEXT, first_unread_turn TEXT);
    INSERT INTO threads VALUES ('t1', 0), ('t2', 0), ('t3', 1);
    INSERT INTO thread_read_receipts VALUES ('t1', NULL), ('t2', 'turn-3');`)
  assert.deepEqual([...readCodexState(file, ['t1', 't2', 't3']).entries()], [
    ['t1', { seen: true, archived: false }], ['t2', { seen: false, archived: false }], ['t3', { seen: null, archived: true }],
  ])
})

test('别的可选表、列也容错：没有 threads 表、threads 没有 archived 列、已读表少了列，都不报错', (t) => {
  assert.equal(readCodexState(stateDb(t, 'CREATE TABLE other (x TEXT);'), ['t1']).size, 0)
  const noArchived = stateDb(t, "CREATE TABLE threads (id TEXT PRIMARY KEY); INSERT INTO threads VALUES ('t1');")
  assert.deepEqual(readCodexState(noArchived, ['t1']).get('t1'), { seen: null, archived: false })
  const oddReceipts = stateDb(t, "CREATE TABLE threads (id TEXT PRIMARY KEY, archived INTEGER); CREATE TABLE thread_read_receipts (thread_id TEXT); INSERT INTO threads VALUES ('t1', 0); INSERT INTO thread_read_receipts VALUES ('t1');")
  assert.deepEqual(readCodexState(oddReceipts, ['t1']).get('t1'), { seen: null, archived: false })
  assert.equal(readCodexState(join(tmpdir(), 'pa-no-such-dir', 'state_5.sqlite'), ['t1']).size, 0, '没有这个库就是空的')
})
