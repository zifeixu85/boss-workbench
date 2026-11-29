// 多份知识库文件一起写：先检查全部、备份全部，再写；失败把本批已写的退回。
// pa-update 挂到现有改动卡；CRM 仍用它自己的确认和撤销记录。
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { readKbTextFile, writeKb, backupKbFile } from './kb.ts'
import { plainKbFile } from './kb-objects.ts'
import { BadRequest } from './common.ts'
import { open, tx } from '../db.ts'

export type KbFileChange = { path: string; before: string; after: string }
export function checkKbFiles(files: KbFileChange[]) {
  for (const f of files) {
    if (readKbTextFile(plainKbFile(f.path, true)) !== f.before) throw new BadRequest(`文件后来又改过，请重新预演：${f.path}`)
  }
}
export function writeKbFiles<T>(files: KbFileChange[], stamp: string, record: () => T): { result: T; backups: { path: string; backup: string }[] } {
  checkKbFiles(files)
  const batch = `${stamp}-${randomUUID().slice(0, 8)}`
  const backups = files.map((f, i) => ({ path: f.path, backup: backupKbFile(f.path, `${batch}-${i}`)! }))
  const written: KbFileChange[] = []
  try {
    const result = tx(() => {
      for (const f of files) { checkKbFiles([f]); writeKb(f.path, f.after); written.push(f) }
      return record()
    })
    return { result, backups }
  } catch (e) {
    for (const f of written.reverse()) {
      // 失败期间又被人改过的不能盖掉；原文件仍在备份里。
      if (readKbTextFile(plainKbFile(f.path, true)) !== f.after) throw new BadRequest(`写入没完成，${f.path} 又被改过，请按备份核对：${backups.map((b) => b.backup).join('、')}`)
      writeKb(f.path, f.before)
    }
    throw e
  }
}
export function attachKbFiles(changeId: number, files: KbFileChange[]) {
  for (const f of files) open().prepare('INSERT INTO undo_files (change_id, path, before, after) VALUES (?, ?, ?, ?)').run(changeId, f.path, f.before, f.after)
}
export function changedKbFiles(d: DatabaseSync, changeId: number): KbFileChange[] {
  return d.prepare('SELECT path, before, after FROM undo_files WHERE change_id = ? ORDER BY path').all(changeId) as KbFileChange[]
}
