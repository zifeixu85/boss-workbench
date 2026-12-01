import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
const repo = new URL('..', import.meta.url).pathname.replace(/\/$/, '')
const root = mkdtempSync(join(tmpdir(), 'wb-demo-test-'))
const app = join(root, '工作台/程序')
const db = join(root, '工作台/数据/workbench.db')
const env = { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: db, PA_CODEX_HOME: join(root, 'empty-codex'), PA_CLAUDE_HOME: join(root, 'empty-claude'), PA_CLAUDE_APP_DIR: join(root, 'empty-app'), PA_IMAGE_DIRS: join(root, 'empty-images') }
const call = (args, cwd = app) => spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' })
const ok = (r) => { assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout }
const seed = () => call([join(repo, 'scripts/demo-seed.mjs'), '--instance', root, '--demo'])
const query = (sql) => { const d = new DatabaseSync(db, { readOnly: true }); try { return d.prepare(sql).all() } finally { d.close() } }
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
after(() => rmSync(root, { recursive: true, force: true }))

test('演示灌入默认不写入；未标演示的现有知识库和符号链接拒绝写入', () => {
  const empty = call([join(repo, 'scripts/demo-seed.mjs')], root)
  assert.match(ok(empty), /未写入/); assert.equal(existsSync(db), false)
  mkdirSync(app, { recursive: true })
  cpSync(join(repo, 'template'), app, { recursive: true, filter: (p) => !/\/(node_modules|dist|\.vite|\.git)(\/|$)/.test(p) })
  symlinkSync(join(repo, 'template/node_modules'), join(app, 'node_modules'))
  for (const m of ['pa', 'xhs', 'codex-chat']) ok(call(['scripts/module.mjs', 'add', m, '--from', join(repo, 'modules', m), '--no-build']))
  const profile = join(root, '知识库档案.md')
  writeFileSync(profile, '# 自己的资料\n')
  assert.notEqual(seed().status, 0); assert.equal(readFileSync(profile, 'utf8'), '# 自己的资料\n'); assert.equal(existsSync(db), false)
  writeFileSync(profile, '---\n示例: 是\n---\n# 旧演示\n')
  symlinkSync(join(root, '知识库档案.md'), join(root, '符号链接.md'))
  assert.notEqual(seed().status, 0); assert.equal(existsSync(db), false)
  rmSync(join(root, '符号链接.md'))
})

test('显式演示实例完整灌入、备份旧文、四位助理与十个项目均有用量，同版重跑不重复', () => {
  ok(seed())
  const manifestPath = join(root, '工作台/演示/manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.deepEqual(manifest.counts, { projects: 10, todos: 20, events: 10, weekly_reports: 3, daily_reports: 7, assistants: 4, dispatch: 21, sessions: 26, automations: 5, topics: 12, drafts: 6, versions: 18, published: 3 })
  assert.match(readFileSync(join(manifest.backup, '文件/知识库档案.md'), 'utf8'), /旧演示/)
  for (const [table, count] of Object.entries({ projects: 10, todos: 20, events: 10, pa_sessions: 26, automation_registry: 5, xhs_pieces: 12, xhs_versions: 18, xhs_notes: 3 })) assert.equal(query(`SELECT count(*) AS n FROM ${table}`)[0].n, count, table)
  assert.equal(query("SELECT count(*) AS n FROM job_runs WHERE status='失败'")[0].n, 2)
  assert.equal(query("SELECT count(*) AS n FROM job_runs WHERE job_id='external:demo.news'")[0].n, 0)
  assert.equal(query("SELECT count(*) AS n FROM pa_sessions WHERE origin!='演示夹具'")[0].n, 0)
  const source = `import assert from 'node:assert/strict';import {open} from './server/db.ts';open(); const {scopedUsage}=await import('./server/modules/pa/scoped-usage.ts'); const {assistantDetail}=await import('./server/modules/pa/assistants.ts'); const {listSessions}=await import('./server/modules/pa/store.ts');const u=scopedUsage();assert.equal(u.assistants.length,4);assert.equal(u.projects.length,10); for(const a of u.assistants){assert.ok(a.usage.sources[0].d7>0);assert.ok(assistantDetail(a.key).resident?.id)};for(const p of u.projects)assert.ok(p.usage.sources[0].d7>0);assert.equal(u.unclassified.assistant.sessions,1);assert.equal(u.unclassified.project.sessions,5);assert.ok(u.total.sources.find(s=>s.tool==='claude').total>0);const statuses=listSessions({days:30}).map(s=>s.status);for(const s of ['在等我','做完未读','进行中'])assert.ok(statuses.filter(x=>x===s).length>=3,s);console.log('归属及状态通过')`
  ok(call(['--input-type=module', '-e', source]))
  const before = [digest(db), digest(manifestPath)]
  assert.match(ok(seed()), /未重复写入/)
  assert.deepEqual([digest(db), digest(manifestPath)], before)
})

test('夹具缺失即报错，不回退读取其他对话源；正文不属于夹具合法字段', () => {
  const fixture = join(root, '工作台/演示/会话计数.json')
  const text = readFileSync(fixture, 'utf8');const count=query('SELECT count(*) AS n FROM pa_sessions')[0].n
  rmSync(fixture)
  const missing = call(['server/cli.ts', 'pa-scan']);assert.notEqual(missing.status,0);assert.match(missing.stdout+missing.stderr,/不会改读真实对话/)
  const malformed=JSON.parse(text); malformed.sessions[0].body='不应该保存的正文';writeFileSync(fixture,JSON.stringify(malformed))
  assert.notEqual(call(['server/cli.ts', 'pa-scan']).status,0)
  assert.equal(query('SELECT count(*) AS n FROM pa_sessions')[0].n,count)
  writeFileSync(fixture,text)
})

test('真实报告组件渲染新旧原文，内部链接保留 embed，本机统计只有显式请求才出现', () => {
  const source = `import React from 'react';import assert from 'node:assert/strict';import {renderToStaticMarkup} from 'react-dom/server';import {MemoryRouter} from 'react-router';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {writeFileSync} from 'node:fs';import {join} from 'node:path';import {open,ROOT} from './server/db.ts';open();const {reportView,registerReport}=await import('./server/modules/pa/reports.ts');globalThis.React=React;const ReportsPage=(await import('./src/features/pa/ReportsPage.tsx')).default;
  function render(kind,period,local=false){const q=new URLSearchParams({kind,period,...(local?{stats:'local'}:{})});const c=new QueryClient();c.setQueryData(['/m/pa/reports?'+q],reportView(kind,period,local));return renderToStaticMarkup(React.createElement(QueryClientProvider,{client:c},React.createElement(MemoryRouter,{initialEntries:['/reports?embed=1&'+q]},React.createElement(ReportsPage))))}
  const html=render('周报','2026-W49');assert.equal((html.match(/<article/g)||[]).length,1);for(const section of ['要你定的事','这一期的进展','卡住的和风险','下一期要做的'])assert.ok(html.includes(section));assert.match(html,/href="\\/progress\\?s=codex%3Ademo-task-1-1&amp;embed=1"/);assert.match(html,/href="\\/focus\\/-\\?o=/);assert.doesNotMatch(html,/aria-label="本机统计"/);assert.match(render('周报','2026-W49',true),/aria-label="本机统计"/);
  const old='90-持续生长/日报/2026-12-02.md';writeFileSync(join(ROOT,old),'---\\n类型: 日报\\n期间: 2026-12-02\\n---\\n前言保留\\n## 原来的小节\\n原来的内容');registerReport(old,'Codex');const legacy=render('日报','2026-12-02');assert.match(legacy,/前言保留/);assert.match(legacy,/原来的小节/);assert.match(legacy,/原来的内容/);console.log('报告真实组件通过')`
  const r=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',source],{cwd:app,env:{...env,TSX_TSCONFIG_PATH:join(app,'tsconfig.app.json')},encoding:'utf8'})
  ok(r)
})

test('临时实例的 HTTP 路由处理器返回报告、用量、进展和自动任务，运行回报幂等', () => {
  const source=`import assert from 'node:assert/strict';import {Hono} from 'hono';import {open} from './server/db.ts';open();const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks();const {routes}=await import('./server/routes.ts');const {paRoutes}=await import('./server/modules/pa/routes.ts');const a=new Hono();a.route('/api',routes);a.route('/api/m/pa',paRoutes);const read=async(path)=>{const r=await a.request('http://localhost/api'+path);assert.equal(r.status,200,path);const j=await r.json();assert.equal(j.ok,true,path);return j.data};const usage=await read('/m/pa/usage/scopes');assert.equal(usage.projects.length,10);assert.equal(usage.assistants.length,4);const progress=await read('/m/pa/progress');assert.equal(progress.sessions.length,26);assert.ok(progress.sessions.every(s=>s.token_usage));assert.equal((await read('/m/pa/reports?kind=周报&period=2026-W49')).data,null);const tasks=await read('/automations');assert.equal(tasks.filter(t=>t.kind==='external').length,5);assert.equal(tasks[0].id,'demo.mail');assert.equal(tasks[0].failures,2);assert.equal(tasks.find(t=>t.id==='demo.news').status,'还没跑过');assert.ok(tasks.find(t=>t.id==='demo.wechat').token_usage);const body={run_key:'route-test',status:'成功',started_at:'2026-12-09T10:00:00+08:00',finished_at:'2026-12-09T10:01:00+08:00',rows_count:4};for(let i=0;i<2;i++){const r=await a.request('http://localhost/api/automations/demo.news/runs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);assert.equal((await r.json()).data.duplicate,!!i)}console.log('路由处理器通过；未监听端口')`
  ok(call(['--input-type=module','-e',source]))
})
