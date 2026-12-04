// 哆啦演示夹具（--fixture dora）：完整灌入临时实例、重跑空操作、与然姐夹具互不混写。只用临时目录。
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import * as D from '../scripts/demo-data-dora.mjs'

const repo = new URL('..', import.meta.url).pathname.replace(/\/$/, '')
const base = mkdtempSync(join(tmpdir(), 'wb-dora-test-'))
const app = join(base, 'app/工作台/程序')
const dora = join(base, 'dora')
const ranjie = join(base, 'ranjie')
const env = { ...process.env, WORKBENCH_ROOT: dora, WORKBENCH_DB: join(dora, '工作台/数据/workbench.db'), PA_CODEX_HOME: join(base, 'empty-codex'), PA_WORKBUDDY_HOME: '', PA_CLAUDE_HOME: join(base, 'empty-claude'), PA_CLAUDE_APP_DIR: join(base, 'empty-app'), PA_IMAGE_DIRS: join(base, 'empty-images') }
const call = (args, cwd = app, extra = {}) => spawnSync(process.execPath, args, { cwd, env: { ...env, ...extra }, encoding: 'utf8' })
const ok = (r) => { assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout }
const seedArgs = (root, fixture) => [join(repo, 'scripts/demo-seed.mjs'), '--instance', root, '--app', app, '--demo', ...(fixture ? ['--fixture', fixture] : [])]
const dbOf = (root) => join(root, '工作台/数据/workbench.db')
const query = (root, sql) => { const d = new DatabaseSync(dbOf(root), { readOnly: true }); try { return d.prepare(sql).all() } finally { d.close() } }
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.name === '工作台' || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : [])
after(() => rmSync(base, { recursive: true, force: true }))

test('准备临时实例；无参数、未知夹具都不写入', () => {
  mkdirSync(app, { recursive: true }); mkdirSync(dora); mkdirSync(ranjie)
  cpSync(join(repo, 'template'), app, { recursive: true, filter: (p) => !/\/(node_modules|dist|\.vite|\.git)(\/|$)/.test(p) })
  symlinkSync(join(repo, 'template/node_modules'), join(app, 'node_modules'))
  for (const m of ['pa', 'xhs', 'codex-chat']) ok(call(['scripts/module.mjs', 'add', m, '--from', join(repo, 'modules', m), '--no-build'], app, { WORKBENCH_ROOT: join(base, 'app'), WORKBENCH_DB: join(base, 'app/工作台/数据/workbench.db') }))
  assert.match(ok(call([join(repo, 'scripts/demo-seed.mjs'), '--fixture', 'dora'], base)), /未写入/)
  const unknown = call(seedArgs(dora, 'nobody'))
  assert.notEqual(unknown.status, 0); assert.match(unknown.stderr, /未知夹具/)
  assert.equal(existsSync(dbOf(dora)), false)
})

test('哆啦夹具拒绝未标演示的知识库和符号链接（与然姐共用保护）', () => {
  const guarded = join(base, 'guarded'); mkdirSync(guarded)
  writeFileSync(join(guarded, '知识库档案.md'), '# 自己的资料\n')
  assert.notEqual(call(seedArgs(guarded, 'dora')).status, 0)
  assert.equal(readFileSync(join(guarded, '知识库档案.md'), 'utf8'), '# 自己的资料\n'); assert.equal(existsSync(dbOf(guarded)), false)
  writeFileSync(join(guarded, '知识库档案.md'), '---\n示例: 是\n---\n')
  symlinkSync(join(guarded, '知识库档案.md'), join(guarded, '链接.md'))
  assert.notEqual(call(seedArgs(guarded, 'dora')).status, 0); assert.equal(existsSync(dbOf(guarded)), false)
})

test('完整灌入临时实例：计数、项目路径、六个等你回的对话、五位助理均有用量', () => {
  ok(call(seedArgs(dora, 'dora')))
  const manifest = JSON.parse(readFileSync(join(dora, '工作台/演示/manifest.json'), 'utf8'))
  assert.equal(manifest.version, 'dora-v1'); assert.equal(manifest.complete, true); assert.equal(manifest.previous_version, null)
  assert.deepEqual(manifest.counts, { projects: 11, clients: 3, todos: 24, events: 11, weekly_reports: 3, daily_reports: 7, assistants: 5, dispatch: 34, sessions: 40, waiting: 6, automations: 5, topics: 12, drafts: 6, versions: 18, published: 3 })
  for (const [table, n] of Object.entries({ projects: 11, todos: 24, events: 11, pa_sessions: 40, automation_registry: 5, xhs_pieces: 12, xhs_versions: 18, xhs_notes: 3 })) assert.equal(query(dora, `SELECT count(*) AS n FROM ${table}`)[0].n, n, table)
  assert.equal(query(dora, "SELECT count(*) AS n FROM pa_sessions WHERE origin!='演示夹具'")[0].n, 0)
  assert.equal(query(dora, "SELECT value FROM settings WHERE key='owner'")[0].value, '哆啦')
  for (const p of D.projects) assert.ok(existsSync(join(dora, `06-在办的事/${p.group}/${p.name}.md`)), p.name)
  for (const c of D.clients) assert.ok(existsSync(join(dora, `04-客户/${c.name}.md`)), c.name)
  for (const a of D.assistants) assert.ok(existsSync(join(dora, `助理/${a[0]}/IDENTITY.md`)), a[0])
  const source = `import assert from 'node:assert/strict';import {open} from './server/db.ts';open();const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks()
  const {focusList}=await import('./server/modules/pa/focus.ts');const p=focusList('项目');assert.deepEqual(p.problems,[]);assert.equal(p.items.length,11);for(const o of p.items){assert.deepEqual(o.missing,[],o.name);assert.deepEqual(o.warnings,[],o.name)}
  const c=focusList('客户');assert.equal(c.items.length,3);for(const o of c.items){assert.deepEqual(o.missing,[],o.name);assert.deepEqual(o.warnings,[],o.name)}
  const {scopedUsage}=await import('./server/modules/pa/scoped-usage.ts');const u=scopedUsage();assert.equal(u.assistants.length,5);assert.equal(u.projects.length,11);for(const a of u.assistants)assert.ok(a.usage.sources[0].d7>0,a.key);for(const x of u.projects)assert.ok(x.usage.sources[0].d7>0,x.name)
  const {listSessions}=await import('./server/modules/pa/store.ts');const ss=listSessions({days:30});const waiting=ss.filter(s=>s.status==='在等我').map(s=>s.title.split('｜')[1]).sort();assert.deepEqual(waiting,${JSON.stringify(D.waiting.map((w) => w[2]).sort())});for(const s of ['进行中','做完未读'])assert.ok(ss.filter(x=>x.status===s).length>=3,s)
  const {overview}=await import('./server/services/today.ts');const home=overview();assert.equal(home.events.length,3);assert.equal(home.inbox_open,4)
  const {automationList}=await import('./server/jobs/registry.ts');const tasks=await automationList();assert.equal(tasks.filter(t=>t.kind==='external').length,5);assert.equal(tasks.find(t=>t.id==='demo.mail').failures,2);assert.equal(tasks.find(t=>t.id==='demo.news').status,'还没跑过');assert.ok(tasks.filter(t=>t.kind==='builtin').every(t=>!t.enabled))
  const {centerToday}=await import('./server/modules/xhs/center.ts');const {listAccounts}=await import('./server/modules/xhs/accounts.ts');const ct=centerToday();assert.equal(ct.account.name,'哆啦聊 AI 落地');assert.equal(listAccounts().length,1);assert.equal(ct.main.piece.status,'待发布');assert.equal(ct.main.versions.length,3);assert.equal(ct.week.days.flatMap(d=>d.items).length,4)
  console.log('哆啦夹具各页通过')`
  ok(call(['--input-type=module', '-e', source]))
  const fixture = JSON.parse(readFileSync(join(dora, '工作台/演示/会话计数.json'), 'utf8'))
  assert.equal(new Set(fixture.sessions.map((s) => s.last_at)).size, fixture.sessions.length)
  for (const s of fixture.sessions) { assert.ok(s.started_at <= s.last_at); assert.ok(s.last_at <= '2026-12-09T01:30:00.000Z', s.id); assert.ok(s.usage.every((u) => u.day <= '2026-12-09')) }
})

test('报告带两个总助案例，小红书灵感池按课堂要求留题不留稿，全文无真实或旧人物名', () => {
  const w49 = readFileSync(join(dora, '90-持续生长/周报/2026-W49.md'), 'utf8')
  for (const t of [D.cases.oneWeek, D.cases.twoWeek, '做了很多，但客户不知道', '说好的事，一周没动']) assert.ok(w49.includes(t), t)
  const d9 = readFileSync(join(dora, '90-持续生长/日报/2026-12-09.md'), 'utf8')
  for (const t of [D.cases.oneToday, D.cases.twoToday, '其中 4 个要你定']) assert.ok(d9.includes(t), t)
  assert.equal(query(dora, "SELECT count(*) AS n FROM pa_reports")[0].n >= 10, true)
  const pieces = query(dora, 'SELECT title,status FROM xhs_pieces')
  assert.equal(pieces.find((p) => p.title === '客户上了知识库助手，第一周没人用')?.status, '灵感池')
  assert.ok(!pieces.some((p) => /上线第一周，员工一个问题都没问/.test(p.title)))
  const bodies = query(dora, 'SELECT data FROM xhs_versions').map((r) => r.data).join('\n')
  assert.doesNotMatch(bodies, /远山|青禾教育|云栖|王姐|周总|芳芳|小雨|赋能|抓手|闭环/)
  const all = walk(dora).map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync(join(dora, '工作台/演示/会话计数.json'), 'utf8')
  const banned = ['sux' + 'iefang', '然姐', '山野小铺', '麦穗', '会议待办机'] // 真实客户名拆开写，仓库里不留原词
  for (const word of banned) assert.ok(!all.toLowerCase().includes(word), word)
  assert.doesNotMatch(all, /[0-9]+\s*(元|万元)|¥/)
})

test('同版重跑完全不写', () => {
  const manifest = join(dora, '工作台/演示/manifest.json')
  const before = [digest(dbOf(dora)), digest(manifest), statSync(manifest).mtimeMs]
  assert.match(ok(call(seedArgs(dora, 'dora'))), /未重复写入/)
  assert.deepEqual([digest(dbOf(dora)), digest(manifest), statSync(manifest).mtimeMs], before)
})

test('不影响然姐夹具：默认仍灌然姐 v6；两套实例互相拒绝混写', () => {
  ok(call(seedArgs(ranjie), app, { WORKBENCH_ROOT: ranjie, WORKBENCH_DB: dbOf(ranjie) }))
  const rm = JSON.parse(readFileSync(join(ranjie, '工作台/演示/manifest.json'), 'utf8'))
  assert.equal(rm.version, 'ranjie-v6'); assert.equal(rm.counts.sessions, 36); assert.equal(rm.counts.assistants, 4)
  assert.equal(query(ranjie, "SELECT value FROM settings WHERE key='owner'")[0].value, '然姐')
  const r0 = digest(dbOf(ranjie)), d0 = digest(dbOf(dora))
  const doraOnRanjie = call(seedArgs(ranjie, 'dora')); assert.notEqual(doraOnRanjie.status, 0); assert.match(doraOnRanjie.stderr, /ranjie-v6/)
  const ranjieOnDora = call(seedArgs(dora)); assert.notEqual(ranjieOnDora.status, 0)
  assert.equal(digest(dbOf(ranjie)), r0); assert.equal(digest(dbOf(dora)), d0)
})
