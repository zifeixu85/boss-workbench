import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// 知识库页的目录要和访达里看到的对得上（2026-12-08）：没有 .md 的文件夹也列，别的文件也列；只有文本能点开看
const area = mkdtempSync(join(tmpdir(), 'kb-tree-'))
const root = join(area, '虚构库')
for (const dir of ['12-Products/远帆工作台/src', '12-Products/空文件夹', '12-Products/只有表格', '90-还没放东西', '工作台/数据', '工作台/导出/空']) mkdirSync(join(root, dir), { recursive: true })
process.env.WORKBENCH_ROOT = root
process.env.WORKBENCH_DB = join(area, 'workbench.db')
const write = (rel: string, body = rel) => writeFileSync(join(root, rel), body)
write('12-Products/_INDEX.md'); write('12-Products/远帆工作台/_INDEX.md'); write('12-Products/远帆工作台/ref-项目入口.md')
write('12-Products/远帆工作台/备忘.txt', '第一行\n第二行'); write('12-Products/远帆工作台/大写.MD', '# 大写后缀')
write('12-Products/远帆工作台/config.json', '{"a":1}'); write('12-Products/远帆工作台/src/a.ts', 'export {}')
write('12-Products/只有表格/报价.xlsx', 'x')
symlinkSync(join(root, '12-Products/远帆工作台/_INDEX.md'), join(root, '12-Products/远帆工作台/原方案'))
for (let i = 0; i < 70; i += 1) write(`12-Products/只有表格/图${String(i).padStart(2, '0')}.png`, 'x')
const { kbTree, readKb, searchKb, writeKb } = await import('./kb.ts')
after(() => { try { rmSync(area, { recursive: true, force: true }) } catch { /* Windows 上删不掉不算失败 */ } })

type N = { name: string; path: string; type: string; text?: boolean; children?: N[] }
const find = (path: string, nodes = kbTree() as N[]): N | undefined => { for (const n of nodes) { if (n.path === path) return n; const hit = find(path, n.children ?? []); if (hit) return hit } return undefined }

test('没有 .md 的文件夹、空文件夹照样列出来；工作台自己的文件夹不列', () => {
  assert.equal(find('12-Products/空文件夹')?.type, 'dir')
  assert.equal(find('12-Products/只有表格')?.type, 'dir')
  assert.equal(find('12-Products/远帆工作台/src')?.type, 'dir')
  assert.equal(find('90-还没放东西')?.type, 'dir')
  assert.equal(find('工作台'), undefined)
})

test('子文件夹里的 .md 不管叫什么都是正文；别的文件列出来，文本的标 text，链接不列', () => {
  assert.equal(find('12-Products/远帆工作台/_INDEX.md')?.type, 'file')
  assert.equal(find('12-Products/远帆工作台/ref-项目入口.md')?.type, 'file')
  assert.deepEqual([find('12-Products/远帆工作台/备忘.txt')?.type, find('12-Products/远帆工作台/备忘.txt')?.text], ['other', true])
  assert.equal(find('12-Products/远帆工作台/大写.MD')?.text, true)
  assert.deepEqual([find('12-Products/远帆工作台/config.json')?.type, find('12-Products/远帆工作台/config.json')?.text], ['other', undefined])
  assert.equal(find('12-Products/远帆工作台/src/a.ts')?.type, 'other')
  assert.equal(find('12-Products/远帆工作台/原方案'), undefined)
})

test('一个文件夹里别的文件太多只列前 60 个，剩下的合成一行', () => {
  const kids = find('12-Products/只有表格')?.children ?? []
  assert.equal(kids.length, 61)
  assert.match(kids[60].name, /还有 11 个/)
})

test('文本文件能点开看，别的文件读不了也写不了；搜索只认正文', () => {
  assert.equal(readKb('12-Products/远帆工作台/备忘.txt').body, '第一行\n第二行')
  assert.equal(readKb('12-Products/远帆工作台/大写.MD').body, '# 大写后缀')
  assert.throws(() => readKb('12-Products/远帆工作台/config.json'))
  assert.throws(() => readKb('12-Products/远帆工作台/src/a.ts'))
  assert.throws(() => readKb('12-Products/远帆工作台/没有.txt'), /没有这个文件/)
  assert.throws(() => readKb('../外面.txt'))
  assert.throws(() => writeKb('12-Products/远帆工作台/备忘.txt', '改'))
  assert.ok(!JSON.stringify(searchKb('第一行')).includes('备忘.txt'))
})
