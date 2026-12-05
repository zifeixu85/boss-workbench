// 外测 B8：驾驶舱的卡和今日摘要只算这个工作台的对话——文件夹在知识库根目录里（按真实路径比），或认得出工作台对象的。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { belongsHere, cwdInRoot } from '../files/server/modules/pa/scope.ts'

test('文件夹在知识库根目录里才算：按真实路径比，软链接进来的也算，同名前缀的兄弟文件夹不算', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'wb-pa-scope-'))
  const kb = join(tmp, '哆啦的知识库')
  mkdirSync(join(kb, '工作', '铜锣烧新品'), { recursive: true })
  mkdirSync(join(tmp, '哆啦的知识库-旧'), { recursive: true })
  mkdirSync(join(tmp, '别的项目'), { recursive: true })
  symlinkSync(kb, join(tmp, '口袋入口'))
  assert.equal(cwdInRoot(kb, kb), true)
  assert.equal(cwdInRoot(join(kb, '工作', '铜锣烧新品'), kb), true)
  assert.equal(cwdInRoot(join(tmp, '口袋入口', '工作'), kb), true, '软链接解析后在库里')
  assert.equal(cwdInRoot(join(kb, '工作'), join(tmp, '口袋入口')), true, '根目录是软链接也认')
  assert.equal(cwdInRoot(join(tmp, '哆啦的知识库-旧'), kb), false)
  assert.equal(cwdInRoot(join(tmp, '别的项目'), kb), false)
  assert.equal(cwdInRoot('', kb), false)
})

test('库外的对话：认到工作台对象的留下，认不到的不进今日摘要；演示夹具照旧算', () => {
  const kb = mkdtempSync(join(tmpdir(), 'wb-pa-scope-'))
  const s = (cwd: string, object: unknown = null, demo = false) => ({ cwd, object, demo })
  assert.equal(belongsHere(s('/Users/someone/别的项目'), kb), false)
  assert.equal(belongsHere(s('/Users/someone/别的项目', { path: '工作/铜锣烧新品/README.md' }), kb), true)
  assert.equal(belongsHere(s(join(kb, '工作')), kb), true)
  assert.equal(belongsHere(s('', null, true), kb), true)
  assert.ok(readFileSync(new URL('../files/server/modules/pa/home.ts', import.meta.url), 'utf8').includes('listSessions({ days: 14, scoped: true })'), '驾驶舱的卡和今日摘要用 scoped 的清单')
})
