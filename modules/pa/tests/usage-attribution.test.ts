import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attributeUsage } from '../files/server/modules/pa/usage-attribution.ts'
const assistants = [{ key: 'chief', name: '知秋', thread: 'codex:resident' }, { key: 'content', name: '青禾', thread: '内容常驻' }]
const projects = [{ path: '项目/礼盒.md', name: '礼盒', workdirs: ['/demo/礼盒'] }, { path: '项目/打样.md', name: '打样', workdirs: ['/demo/礼盒/打样'] }]
const session = { id: 'codex:task', title: '内容任务', cwd: '/demo/礼盒/打样/work' }
test('明确常驻编号、派单助理和项目路径；派单归接单助理，不归总助', () => {
  const d = [{ to: '青禾', assistant: 'content', thread: '[任务](codex://threads/task)', project: '项目/礼盒.md' }]
  assert.deepEqual([attributeUsage(session, assistants, d, projects, '/home').assistant, attributeUsage(session, assistants, d, projects, '/home').project], ['content', '项目/礼盒.md'])
  assert.equal(attributeUsage({ ...session, id: 'codex:resident' }, assistants, [], projects, '/home').assistant, 'chief')
})
test('cwd 取最具体目录；同目录多个项目留没归类，不能按标题猜', () => {
  assert.equal(attributeUsage(session, assistants, [], projects, '/home').project, '项目/打样.md')
  assert.equal(attributeUsage(session, assistants, [], [...projects, { ...projects[1], path: '项目/冲突.md' }], '/home').project, null)
  assert.equal(attributeUsage({ ...session, cwd: '/demo/礼盒二', title: '礼盒' }, assistants, [], projects, '/home').project, null)
  assert.equal(attributeUsage({ ...session, title: '青禾｜内容' }, assistants, [], projects, '/home').assistant, null)
})
test('重复登记只计一次；冲突归没归类；没有父子或总助推断', () => {
  const d = { to: '青禾', assistant: 'content', thread: 'codex:task' }
  assert.equal(attributeUsage(session, assistants, [d, d], projects, '/home').assistant, 'content')
  assert.equal(attributeUsage(session, assistants, [d, { ...d, assistant: 'chief' }], projects, '/home').assistant, null)
  assert.equal(attributeUsage(session, assistants, [{ to: session.title }], projects, '/home').assistant, null)
})
test('项目工作文件夹写相对知识库根目录：按根目录认 cwd', () => {
  const rel = [{ path: '项目/礼盒.md', name: '礼盒', workdirs: ['演示资料/礼盒'] }]
  assert.equal(attributeUsage({ ...session, cwd: '/kb/演示资料/礼盒/output' }, assistants, [], rel, '/home', '/kb').project, '项目/礼盒.md')
  assert.equal(attributeUsage({ ...session, cwd: '/other/演示资料/礼盒' }, assistants, [], rel, '/home', '/kb').project, null)
})
