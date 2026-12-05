import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { findingsFile, toRootFrom } from './findings-file.ts'

const kb = (files: string[], dirs: string[] = []) => {
  const root = mkdtempSync(join(tmpdir(), 'wb-findings-'))
  for (const d of dirs) mkdirSync(join(root, d), { recursive: true })
  for (const f of files) { mkdirSync(join(root, f, '..'), { recursive: true }); writeFileSync(join(root, f), '# 待确认\n') }
  return root
}

test('待确认文件：优先 全局/待确认.md，旧手册库和旧编号库路径兼容回退', () => {
  assert.equal(findingsFile(kb(['全局/待确认.md', '全局/报告/待确认的发现.md', '90-持续生长/待确认的发现.md'])), '全局/待确认.md')
  assert.equal(findingsFile(kb(['全局/报告/待确认的发现.md', '90-持续生长/待确认的发现.md'])), '全局/报告/待确认的发现.md')
  assert.equal(findingsFile(kb(['90-持续生长/待确认的发现.md'])), '90-持续生长/待确认的发现.md')
})

test('都没有时：旧编号库用 90-持续生长，其余用 全局/待确认.md', () => {
  assert.equal(findingsFile(kb([], ['90-持续生长'])), '90-持续生长/待确认的发现.md')
  assert.equal(findingsFile(kb([], ['全局'])), '全局/待确认.md')
  assert.equal(findingsFile(kb([])), '全局/待确认.md')
})

test('发现卡链接按文件深度回到根目录', () => {
  assert.equal(toRootFrom('全局/待确认.md'), '../')
  assert.equal(toRootFrom('全局/报告/待确认的发现.md'), '../../')
  assert.equal(toRootFrom('90-持续生长/待确认的发现.md'), '../')
})
