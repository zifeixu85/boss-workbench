// 合成知识库：不碰本机真的资料。覆盖登记、独立记录、拒写、备份和现有撤回入口。
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
const dir = mkdtempSync(join(tmpdir(), 'wb-object-rules-'))
const root = join(dir, '知识库')
mkdirSync(root)
process.env.WORKBENCH_ROOT = root
process.env.WORKBENCH_DB = join(dir, '数据/workbench.db')
process.env.DEMO_TODAY = 'off'
const { readObjectParts, writableLog } = await import('./kb-objects.ts')
const { appendLogText } = await import('../../scripts/kb-check.mjs')
const { writeKbFiles, attachKbFiles } = await import('./kb-file-changes.ts')
const db = await import('../db.ts')
const { revertChange, changeCards, lastChangeId } = await import('./revert.ts')
const { kbPreview, kbAppend, kbRevert } = await import('../modules/crm/materials.ts')
const { createClient } = await import('./clients.ts')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })
const put = (p: string, s: string) => { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), s) }
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const object = '02-项目/春茶/README.md'
const original = '---\n类型: 项目\n名称: 春茶\n更新: 2026-11-20\n---\n\n## 当前情况\n正在寄样。\n\n## 下一步\n- [ ] 回访\n\n## 依据\n- 原始材料/a.md\n'
function profile(log = '动态.md', extra = '', yes = '是') {
  put('知识库档案.md', `---\n格式: 老板知识库/3\n---\n\n## 我关注的\n\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 02-项目 | 已确认 |\n\n## 叫法：项目\n\n| 是什么 | 叫法 |\n|---|---|\n| 现在 | 当前情况 |\n| 下一步 | 下一步 |\n| 往来记录 | ${log} |\n| 来源 | 依据 |\n| 可写 | ${yes} |\n${extra}`)
  put(object, original)
}

test('四处叫法来自档案；单文件对象不借用同目录动态；没有登记仍用正文小节', () => {
  profile()
  put('02-项目/春茶/动态.md', '# 动态\n- 2026-11-21｜电话｜选样\n')
  const r = readObjectParts(object)
  assert.equal(r.parts.现在, '正在寄样。')
  assert.match(r.parts.下一步, /回访/)
  assert.match(r.parts.来源, /原始材料/)
  assert.match(r.parts.往来记录, /选样/)
  put('02-项目/小事.md', original + '\n## 往来记录\n- 自己的往来\n')
  assert.match(readObjectParts('02-项目/小事.md').parts.往来记录, /自己的往来/)
  assert.equal(writableLog('02-项目/小事.md'), null)
  put('知识库档案.md', '## 我关注的\n\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 02-项目 | 已确认 |\n')
  put(object, original + '\n## 往来记录\n- 正文往来\n')
  put('02-项目/春茶/往来记录.md', '- 没登记的文件\n')
  assert.equal(readObjectParts(object).parts.往来记录, '- 正文往来')
})

for (const [file, dates] of [['往来记录.md', ['2026-11-19', '2026-11-20']], ['动态.md', ['2026-11-20', '2026-11-19']]] as const) {
  test(`${file}：照日期排法追加，BOM、CRLF、旧文字和末尾空白逐字留下`, () => {
    profile(file)
    const old = `﻿# 往来\r\n说明照留。\r\n\r\n## ${dates[0]} 电话\r\n旧正文  \r\n\r\n## ${dates[1]} 微信\r\n另一段\r\n `
    put(`02-项目/春茶/${file}`, old)
    const log = writableLog(object)!
    const line = '- 2026-11-29｜微信｜新往来'
    const next = appendLogText(log.text, line)
    const first = next.indexOf(line)
    assert.ok(file === '动态.md' ? first < next.indexOf(dates[0]) : first > next.indexOf(dates[1]))
    const addition = `${file === '往来记录.md' ? '\r\n' : ''}${line}\r\n\r\n`
    assert.equal(next.replace(addition, ''), old)
  })
}

test('没有记录、只有一条、同日记录：和 boss-kb 一样后加；混乱日期拒写', () => {
  for (const old of ['', '# 往来记录\n', '- 2026-11-20｜旧\n', '- 2026-11-20｜甲\n- 2026-11-20｜乙\n']) assert.ok(appendLogText(old, '- 2026-11-29｜新').startsWith(old))
  profile()
  put('02-项目/春茶/动态.md', '- 2026-11-20｜甲\n- 2026-11-19｜乙\n- 2026-11-21｜丙\n')
  assert.throws(() => writableLog(object), /日期排法不一致/)
})

test('文件缺失、目录、链接（含悬空）、越出对象目录、指回 README 都拒写', () => {
  profile()
  const target = join(root, '02-项目/春茶/动态.md')
  rmSync(target, { force: true })
  assert.throws(() => writableLog(object), /文件现在没有/)
  mkdirSync(target)
  assert.throws(() => writableLog(object), /不是一份普通文件/)
  rmSync(target, { recursive: true })
  for (const dest of [join(root, object), join(root, '不存在.md'), join(dir, '外面.md')]) {
    symlinkSync(dest, target)
    assert.throws(() => writableLog(object), /链接|不允许读写/)
    assert.equal(readObjectParts(object).parts.往来记录, '')
    rmSync(target)
  }
  for (const log of ['../外面.md', '子目录/动态.md', '/外面.md', 'C:\\动态.md', 'README.md', '.隐藏.md']) {
    profile(log)
    assert.throws(() => writableLog(object), /同目录/)
  }
  assert.equal(read(object), original)
})

test('对象目录是链接也拒写；未登记可写、缺叫法、只读范围仍然拒写', () => {
  profile()
  put('02-项目/春茶/动态.md', '- 2026-11-20｜旧\n')
  symlinkSync(join(root, '02-项目/春茶'), join(root, '02-项目/链接'))
  assert.throws(() => writableLog('02-项目/链接/README.md'), /链接/)
  rmSync(join(root, '02-项目/链接'))
  profile('动态.md', '', '否')
  assert.throws(() => writableLog(object), /还没登记可写/)
  profile()
  put('知识库档案.md', read('知识库档案.md').replace('| 来源 | 依据 |\n', ''))
  assert.throws(() => writableLog(object), /还没登记可写/)
  profile()
  put('01-AI协作/建库档案.md', '## 目录对应\n\n| 层 | 实际位置 |\n|---|---|\n| 原有·只读 | 02-项目 |\n')
  assert.throws(() => writableLog(object), /只读/)
  rmSync(join(root, '01-AI协作/建库档案.md'))
})

test('两份文件一起备份、记改动、撤回；任一份后来改过整批不撤；撤回也能再撤', () => {
  profile()
  const log = '02-项目/春茶/动态.md'
  put(log, '- 2026-11-20｜旧\n')
  const files = [{ path: object, before: read(object), after: read(object).replace('正在寄样', '样品已寄') }, { path: log, before: read(log), after: appendLogText(read(log), '- 2026-11-29｜新') }]
  const start = lastChangeId()
  const written = writeKbFiles(files, '测试', () => { const id = db.logChange('Codex', 'pa_object', object, '更新对象', '合成测试'); attachKbFiles(id, files); return id })
  for (const [i, b] of written.backups.entries()) assert.equal(readFileSync(b.backup, 'utf8'), files[i].before)
  assert.equal(changeCards(start, null)[0].revert, 'ready')
  put(log, read(log) + '老板后来加的\n')
  assert.throws(() => revertChange(written.result, '网页'), /后来又改过/)
  assert.equal(read(object), files[0].after)
  put(log, files[1].after)
  const undone = revertChange(written.result, '网页')
  files.forEach((f) => assert.equal(read(f.path), f.before))
  revertChange(undone.by, '网页')
  files.forEach((f) => assert.equal(read(f.path), f.after))
})

test('整批写入先检查所有文件；记改动失败时文件和数据库都退回', () => {
  profile()
  put('02-项目/春茶/动态.md', '- 旧\n')
  const files = [{ path: object, before: read(object), after: '临时稿' }, { path: '02-项目/春茶/动态.md', before: '- 错的原文', after: '- 新\n' }]
  assert.throws(() => writeKbFiles(files, '测试', () => undefined), /后来又改过/)
  assert.equal(read(object), original)
  files[1].before = read(files[1].path)
  const start = lastChangeId()
  assert.throws(() => writeKbFiles(files, '测试', () => { db.logChange('Codex', 'pa_object', object, '更新对象', '不应留下'); throw new Error('模拟记改动失败') }), /模拟记改动失败/)
  files.forEach((f) => assert.equal(read(f.path), f.before))
  assert.equal(lastChangeId(), start)
})

test('CRM 预览显示外置路径，写回和原撤销入口覆盖两份文件，别处新文字不会被覆盖', () => {
  profile()
  const log = '02-项目/春茶/动态.md'
  put(log, '# 动态\n- 2026-11-21｜微信｜旧二\n- 2026-11-20｜电话｜旧一\n')
  const before = read(log)
  const c = createClient({ name: '合成客户', kb_path: object }, '网页')
  const x = { line: '- 2026-11-29｜微信｜新往来', date: '2026-11-29', today: '2026-11-29', rows: [] }
  assert.equal(kbPreview(c.id, x).log_path, log)
  const done = kbAppend(c.id, x, 'CRM测试')
  assert.ok(read(log).indexOf('新往来') < read(log).indexOf('旧二'))
  assert.doesNotMatch(read(object), /## 往来记录/)
  put(log, read(log) + '老板后来写的\n')
  assert.equal(kbRevert(object, done).ok, false)
  put(log, done.files!.find((f) => f.path === log)!.after)
  assert.equal(kbRevert(object, done).ok, true)
  assert.equal(read(log), before)
  assert.equal(read(object), original)
})

test('CRM 正文小节也按叫法写，来源用登记标题定位；拒写时正文和独立记录都不变', () => {
  profile('沟通')
  const c = createClient({ name: '合成正文客户', kb_path: object }, '网页')
  const x = { line: '- 2026-11-29｜电话｜新往来', date: '2026-11-29', today: '2026-11-29', rows: [] }
  const done = kbAppend(c.id, x, '正文测试')
  const text = read(object)
  assert.match(text, /## 沟通/)
  assert.doesNotMatch(text, /## 往来记录/)
  assert.ok(text.indexOf('## 沟通') < text.indexOf('## 依据'))
  assert.equal(kbRevert(object, done).ok, true)
  profile('动态.md')
  const log = '02-项目/春茶/动态.md'
  put(log, '- 2026-11-20｜甲\n- 2026-11-19｜乙\n- 2026-11-21｜丙\n')
  const before = read(log)
  assert.throws(() => kbAppend(c.id, x, '拒写测试'), /日期排法不一致/)
  assert.equal(read(object), original)
  assert.equal(read(log), before)
  put('01-AI协作/建库档案.md', '## 目录对应\n\n| 层 | 实际位置 |\n|---|---|\n| 原有·不读 | 02-项目/春茶/动态.md |\n')
  assert.throws(() => writableLog(object), /不读/)
  assert.equal(readObjectParts(object).parts.往来记录, '')
  rmSync(join(root, '01-AI协作/建库档案.md'))
})
