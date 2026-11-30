import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { archiveFiles } from '../files/server/modules/pa/archive-files.ts'
import { skillNames } from '../files/server/modules/pa/assistant-parse.ts'
import { archiveGroups } from '../files/src/features/pa/archive-groups.ts'

test('助理页识别新旧结构，按权限读两层，保留真实路径而不跟随链接', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'wb-assistant-layout-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const files = ['助理/橙子/IDENTITY.md', '助理/橙子/SOUL.md', '助理/橙子/参考/办事手册.md', '助理/橙子/参考/起名规则.md', '助理/橙子/招募记录/画像.md', '助理/橙子/招募记录/岗位调研.md', '助理/橙子/参考/不读.md', '助理/橙子/别处/秘密.md', '助理/旧/看家本领.md']
  for (const f of files) { mkdirSync(join(root, f, '..'), { recursive: true }); writeFileSync(join(root, f), '# 测试') }
  symlinkSync(join(root, '助理/橙子/IDENTITY.md'), join(root, '助理/橙子/参考/链接.md'))
  const found = archiveFiles(root, '助理/橙子', (p) => !p.endsWith('不读.md'))
  assert.deepEqual(found.map((f) => f.path).sort(), files.slice(0, 6).sort())
  const groups = archiveGroups(found)
  assert.equal(groups.find((g) => g.key === '能力')!.items[0].file.path, '助理/橙子/参考/办事手册.md')
  assert.equal(groups.find((g) => g.key === '资料')!.items[0].file.path, '助理/橙子/招募记录/画像.md')
  assert.equal(archiveFiles(root, '助理/旧', () => true)[0].name, '看家本领')
})

test('合并手册只从看家本领章提取本领，旧文件仍可读', () => {
  const book = '# 办事手册\n\n## 看家本领\n\n### 八条本领\n1. **事实核对**。什么时候用：写稿。\n2. **金字塔原理**。什么时候用：汇报。\n\n## 行业门道\n- **库存**：先查。\n\n## 示范\n**老板**：这篇如何？\n'
  assert.deepEqual(skillNames(book), ['事实核对', '金字塔原理'])
  assert.deepEqual(skillNames('1. **事实核对**。什么时候用：写稿。'), ['事实核对'])
})
