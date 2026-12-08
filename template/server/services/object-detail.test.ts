import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
const dir = mkdtempSync(join(tmpdir(), 'wb-unified-'))
process.env.WORKBENCH_ROOT = join(dir, '知识库')
process.env.WORKBENCH_DB = join(dir, '数据/workbench.db')
process.env.DEMO_TODAY = 'off'
const db = await import('../db.ts')
const { unifiedObject } = await import('./object-detail.ts')
const { createProject, addMilestones } = await import('./projects.ts')
const { createClient } = await import('./clients.ts')
const put = (p: string, text: string) => { const full = join(process.env.WORKBENCH_ROOT!, p); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, text) }
put('知识库档案.md', '## 我关注的\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 项目 | 已确认 |\n| 客户 | 客户 | 已确认 |\n')
after(() => { db.open().close(); rmSync(dir, { recursive: true, force: true }) })
const note = (type: string, name: string) => `---\n类型: ${type}\n名称: ${name}\n状态: 进行中\n---\n## 现在\n看[客户档案](../客户/远山.md)\n## 下一步\n- [ ] 知识库里的下一步\n## 往来记录\n- 2026-11-30｜电话｜聊了交付\n`

test('下一步保留真正待办的标记；普通正文、普通列表不伪造成待办', () => {
  put('项目/晨光.md', '---\n类型: 项目\n名称: 晨光\n---\n## 下一步\n普通正文\n- 普通列表\n- [ ] 未做\n- [x] 做完\n[ ] 只是文字\n')
  const d = unifiedObject({ path: '项目/晨光.md' })
  assert.deepEqual(d.knowledge?.next.map((n) => [n.text, n.done, n.checkbox]), [
    ['普通正文', false, false], ['普通列表', false, false], ['未做', false, true], ['做完', true, true], ['[ ] 只是文字', false, false],
  ])
})

test('客户列表合并知识库往来日期与摘要：不修改数据库、不猜同名、不覆盖较新的工作台往来', async () => {
  const { clientList } = await import('../modules/crm/service.ts')
  put('客户/青松.md', '---\n类型: 客户\n名称: 青松\n---\n## 往来记录\n- 2026-11-29｜通话｜约好再看样品\n')
  const c = createClient({ name: '青松' }, 'Codex')
  const before = db.get('SELECT * FROM clients WHERE id=:id', { id: c.id })
  let listed = clientList().find((r) => r.id === c.id)!
  assert.equal(listed.last_contact, '2026-11-29')
  assert.equal(listed.last_summary, '约好再看样品')
  assert.equal(unifiedObject({ kind: 'client', id: c.id }).core?.lastContact, listed.last_contact)
  assert.deepEqual(db.get('SELECT * FROM clients WHERE id=:id', { id: c.id }), before)
  const { logInteraction } = await import('./clients.ts')
  logInteraction({ client_id: c.id, date: '2026-11-30', channel: '微信', summary: '工作台的新往来' }, 'Codex')
  listed = clientList().find((r) => r.id === c.id)!
  assert.equal(listed.last_summary, '工作台的新往来')
  const duplicate = createClient({ name: '青松' }, 'Codex')
  assert.equal(clientList().find((r) => r.id === duplicate.id)?.last_contact, null)
  // 同目录独立往来的日期小标题也能供列表使用；不能把文件标题误当最新摘要。
  const profile = '## 我关注的\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 项目 | 已确认 |\n| 客户 | 客户 | 已确认 |\n'
  put('知识库档案.md', profile + '\n## 叫法：客户\n| 标准 | 我的叫法 |\n|---|---|\n| 往来记录 | 动态.md |\n')
  put('客户/云杉/README.md', '---\n类型: 客户\n名称: 云杉\n---\n')
  put('客户/云杉/动态.md', '# 往来\n\n## 2026-11-28 通话\n多行正文\n第二行\n')
  const external = createClient({ name: '云杉', kb_path: '客户/云杉/README.md' }, 'Codex')
  const card = clientList().find((r) => r.id === external.id)!
  assert.equal(card.last_contact, '2026-11-28')
  assert.match(card.last_summary!, /通话\n多行正文\n第二行/)
  assert.equal(unifiedObject({ kind: 'client', id: external.id }).timeline.length, 1)
  put('知识库档案.md', profile)
})

test('路径关联：数据库和知识库入口拿到同一对象，下一步保留两份，业务数据不丢', () => {
  put('项目/远山.md', note('项目', '远山'))
  const p = createProject({ name: '数据库旧名', kb_path: '项目/远山.md', next_step: '工作台里的下一步' }, 'Codex').project
  addMilestones(p.id, [{ date: '2026-12-10', title: '交样品' }], 'Codex')
  const a = unifiedObject({ kind: 'project', id: p.id }), b = unifiedObject({ path: '项目/远山.md' })
  assert.deepEqual(a, b)
  assert.equal(a.core?.next, '工作台里的下一步')
  assert.equal(a.knowledge?.next[0].text, '知识库里的下一步')
  assert.equal(a.milestones[0].title, '交样品')
  assert.equal(a.timeline[0].at, '2026-11-30')
})
test('无显式路径时按同类型唯一名字合并；另一类的同名不串', () => {
  put('客户/青禾.md', note('客户', '青禾'))
  put('项目/青禾.md', note('项目', '青禾'))
  const c = createClient({ name: '青禾' }, 'Codex')
  assert.equal(unifiedObject({ kind: 'client', id: c.id }).knowledge?.path, '客户/青禾.md')
  assert.equal(unifiedObject({ path: '客户/青禾.md' }).core?.id, c.id)
  assert.equal(unifiedObject({ path: '项目/青禾.md' }).core, null)
})
test('两边只有一边有、坏链接、缺档案都能读；不捏造合并', () => {
  put('项目/只在库里.md', note('项目', '只在库里'))
  assert.equal(unifiedObject({ path: '项目/只在库里.md' }).core, null)
  const p = createProject({ name: '只在工作台', kb_path: '项目/不存在.md' }, 'Codex').project
  const d = unifiedObject({ kind: 'project', id: p.id })
  assert.equal(d.knowledge, null)
  assert.ok(d.warnings.length)
  assert.throws(() => unifiedObject({ path: '../秘密.md' }), /没有这个对象/)
})
test('知识库同名多份不随便挑；显式指向其他文件时不按名字覆盖', () => {
  put('项目/同名甲.md', note('项目', '重名'))
  put('项目/同名乙.md', note('项目', '重名'))
  const p = createProject({ name: '重名' }, 'Codex').project
  assert.equal(unifiedObject({ kind: 'project', id: p.id }).knowledge, null)
  assert.match(unifiedObject({ kind: 'project', id: p.id }).warnings.join(''), /同名/)
  const q = createProject({ name: '只在库里', kb_path: '项目/不存在2.md' }, 'Codex').project
  assert.equal(unifiedObject({ kind: 'project', id: q.id }).knowledge, null)
  assert.equal(unifiedObject({ path: '项目/只在库里.md' }).core, null)
})

test('双链短文件名和文件夹对象唯一时能在知识库阅读器打开；重名要求补路径', async () => {
  const { readKb } = await import('./kb.ts')
  assert.equal(readKb('只在库里.md').path, '项目/只在库里.md')
  assert.throws(() => readKb('青禾.md'), /同名/)
  put('项目/文件夹对象/README.md', '# 演示')
  assert.equal(readKb('项目/文件夹对象.md').path, '项目/文件夹对象/README.md')
})

test('客户和项目的待办、日程、里程碑、答应的事合进详情，项目风险保留；不串到另一客户', async () => {
  const { createTodo, createEvent } = await import('./schedule.ts')
  const { addPromise } = await import('../modules/crm/actions.ts')
  const c = createClient({ name: '晨星文具' }, 'Codex')
  const p = createProject({ name: '晨星试用', client_id: c.id, risk: '等样纸' }, 'Codex').project
  createTodo({ title: '核对样纸', client_id: c.id, project_id: p.id }, 'Codex')
  createEvent({ title: '看样品', client_id: c.id, project_id: p.id, start: '2099-12-10T14:00' }, 'Codex')
  addMilestones(p.id, [{title:'样品确认',date:'2099-12-12'}], 'Codex')
  addPromise({client_id:c.id,text:'寄两份样纸',who:'我方'},'Codex')
  const project = unifiedObject({kind:'project',id:p.id}), client = unifiedObject({kind:'client',id:c.id})
  for (const d of [project, client]) {
    assert.equal(d.todos[0].title, '核对样纸')
    assert.equal(d.events[0].title, '看样品')
    assert.equal(d.milestones[0].title, '样品确认')
    assert.equal(d.promises[0].title, '寄两份样纸')
  }
  assert.ok(project.risks.includes('等样纸'))
  assert.equal(client.milestones[0].note, '所属项目：晨星试用')
  const other = createClient({name:'无关客户'},'Codex')
  assert.equal(unifiedObject({kind:'client',id:other.id}).promises.length, 0)
})

test('数据库重名时两边都不猜；显式关联未登记目录的文件仍可从两边打开', () => {
  put('项目/重名库.md', note('项目','两条同名'))
  const a = createProject({name:'两条同名'},'Codex').project
  createProject({name:'两条同名'},'Codex')
  assert.equal(unifiedObject({kind:'project',id:a.id}).knowledge, null)
  assert.equal(unifiedObject({path:'项目/重名库.md'}).core, null)
  put('参考/明确关联.md', '# 情况\n## 现在\n等反馈')
  const b = createProject({name:'有明确文件',kb_path:'参考/明确关联.md'},'Codex').project
  assert.deepEqual(unifiedObject({kind:'project',id:b.id}), unifiedObject({path:'参考/明确关联.md'}))
})

test('对象详情的日程不被旧 LIMIT 截断，过去/完成的数据仍可供历史折叠区使用', async () => {
  const { createTodo, createEvent } = await import('./schedule.ts')
  const c = createClient({ name: '虚构计数学员' }, 'Codex')
  const p = createProject({ name: '虚构计数项目', client_id: c.id }, 'Codex').project
  createTodo({ title: '完成的历史', client_id: c.id, project_id: p.id, status: '完成' }, 'Codex')
  for (let i = 0; i < 25; i++) createEvent({ title: `未来日程${i}`, client_id: c.id, project_id: p.id, start: '2099-12-09T12:00', kind: '会面' }, 'Codex')
  createEvent({ title: '过去日程', client_id: c.id, project_id: p.id, start: '2000-01-01T12:00', kind: '会面' }, 'Codex')
  for (const ref of [{ kind: 'project', id: p.id }, { kind: 'client', id: c.id }] as const) {
    const d = unifiedObject(ref)
    assert.equal(d.events.length, 26)
    assert.equal(d.todos.filter((t) => t.status === '完成').length, 1)
    assert.equal(d.events.filter((e) => e.date.startsWith('2099')).length, 25)
  }
})

test('外测 B10：基础版客户列表（/clients 用的 listClients）的“上次联系”和详情同一套读法，读知识库里的往来；AI 工作对话不算', async () => {
  const { listClients } = await import('./clients.ts')
  put('客户/哆啦铜锣烧铺.md', '---\n类型: 客户\n名称: 哆啦铜锣烧铺\n---\n## 往来记录\n- 2026-12-09｜电话｜大雄要 50 盒年会铜锣烧\n')
  const c = createClient({ name: '哆啦铜锣烧铺' }, 'Codex')
  const row = listClients().find((r) => r.id === c.id)!
  assert.equal(row.last_contact, '2026-12-09', '列表不再是空的')
  assert.equal(row.last_summary, '大雄要 50 盒年会铜锣烧')
  assert.equal(unifiedObject({ kind: 'client', id: c.id }).core?.lastContact, row.last_contact, '和详情一致')
  assert.equal(db.get<{ last_contact: string | null }>('SELECT last_contact FROM clients WHERE id=:id', { id: c.id })!.last_contact, null, '只读，不回写数据库')
})

test('模块按登记认得、核心对照表没认出来的对象：照模块的读法打开并说明；模块也不认的照旧报没有', async () => {
  const { loadHooks } = await import('../module-hooks.ts')
  const path = '导航/常用入口.md'
  put(path, '# 常用入口\n')
  assert.throws(() => unifiedObject({ path }), /知识库里没有这个对象/)
  // “知识库”模块一定开着，拿它的编号挂一个虚构的接入点
  await loadHooks([{ id: 'kb', name: '虚构模块', hooks: async () => ({ objectKnowledge: (p: string) => (p === path ? { path, name: '常用入口', type: '资料导航', status: '', updated: '', fields: {}, sectionNames: {}, now: '', next: [], timeline: [], files: [], warnings: [] } : null) }) }] as never)
  try {
    const d = unifiedObject({ path })
    assert.deepEqual([d.knowledge?.name, d.knowledge?.type], ['常用入口', '资料导航'])
    assert.ok(d.warnings.some((w) => /我关注的.*不标准/.test(w)))
    assert.throws(() => unifiedObject({ path: '导航/没登记.md' }), /知识库里没有这个对象/)
  } finally { await loadHooks([]) }
})
