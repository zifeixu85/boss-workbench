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
const env = { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: db, PA_CODEX_HOME: join(root, 'empty-codex'), PA_WORKBUDDY_HOME: '', PA_CLAUDE_HOME: join(root, 'empty-claude'), PA_CLAUDE_APP_DIR: join(root, 'empty-app'), PA_IMAGE_DIRS: join(root, 'empty-images') }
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

test('从 5ad0433 的真实 v1 灌入结果直接升级：旧模块示例和收件箱确实在场', () => {
  const legacy=join(root,'legacy-seed');mkdirSync(legacy)
  for(const file of ['demo-seed.mjs','demo-data.mjs']) {
    const old=spawnSync('git',['show',`5ad0433:scripts/${file}`],{cwd:repo,encoding:'utf8'})
    writeFileSync(join(legacy,file),ok(old))
  }
  ok(call(['--input-type=module','-e',`import {open,run} from './server/db.ts';open();const {xhsSeed}=await import('./server/modules/xhs/seed/content.ts');xhsSeed.seed();run("INSERT INTO inbox(id,text,source,created_at) VALUES ('old-orange','交给橙子起草一版','演示','2026-10-27')")`]))
  ok(call([join(legacy,'demo-seed.mjs'),'--instance',root,'--demo']))
  assert.equal(query('SELECT count(*) AS n FROM xhs_account')[0].n,2)
  assert.ok(query('SELECT count(*) AS n FROM xhs_pieces')[0].n>12)
  assert.equal(query("SELECT count(*) AS n FROM data_sources WHERE id='src_xhs_notes'")[0].n,1)
  assert.equal(query("SELECT count(*) AS n FROM inbox WHERE done_at IS NULL AND text LIKE '%橙子%'")[0].n,1)
  const oldManifest=JSON.parse(readFileSync(join(root,'工作台/演示/manifest.json'),'utf8'));assert.equal(oldManifest.version,'ranjie-v1')
  ok(seed())
  const upgraded=JSON.parse(readFileSync(join(root,'工作台/演示/manifest.json'),'utf8'));assert.equal(upgraded.version,'ranjie-v6');assert.equal(upgraded.previous_version,'ranjie-v1')
  assert.equal(JSON.parse(readFileSync(join(upgraded.backup,'文件/工作台/演示/manifest.json'),'utf8')).version,'ranjie-v1')
  const backupDb=new DatabaseSync(join(upgraded.backup,'workbench.db'),{readOnly:true});assert.equal(backupDb.prepare('SELECT count(*) AS n FROM xhs_account').get().n,2);backupDb.close()
})

test('同一虚构实例切换两种登记，检测页和个人助理各页对得上', () => {
  ok(call(['--input-type=module', '-e', String.raw`
    import assert from 'node:assert/strict'
    import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
    import { join } from 'node:path'
    import { resolveRegistration } from './scripts/registration.mjs'
    import { paRoutes } from './server/modules/pa/routes.ts'
    import { scan } from './server/modules/pa/scan.ts'
    import { clearKbCache } from './server/modules/pa/kb.ts'
    import { loadHooks } from './server/module-hooks.ts'
    import { open, ROOT } from './server/db.ts'
    open()
    await loadHooks()
    await scan({ force: true })
    const agents = join(ROOT, 'AGENTS.md'), old = join(ROOT, '知识库档案.md')
    const original = readFileSync(agents, 'utf8')
    const profile = resolveRegistration(ROOT).text
    async function snapshot() {
      clearKbCache()
      const result = {}
      for (const url of ['/check', '/focus', '/focus/项目', '/focus/客户', '/pending', '/roles', '/reports', '/reports?kind=日报', '/progress', '/outputs', '/assistants', '/pulse', '/usage']) {
        const response = await paRoutes.request(encodeURI(url))
        assert.equal(response.status, 200, url)
        const { data } = await response.json()
        if (url === '/check') {
          const { profile, text, ...pages } = data
          result[url] = pages
        } else if (url === '/progress') {
          const { scanned_at, scanning, ...items } = data
          result[url] = items
        } else result[url] = data
      }
      return JSON.parse(JSON.stringify(result, (key, value) => key === 'statusLocation' ? undefined : value))
    }
    const embedded = await snapshot()
    assert.ok(embedded['/focus/项目'].items.length)
    assert.ok(embedded['/focus/客户'].items.length)
    assert.equal(embedded['/reports?kind=日报'].kind, '日报')
    try {
      writeFileSync(agents, '# 我的其他规矩\n')
      writeFileSync(old, profile)
      assert.deepEqual(await snapshot(), embedded)
    } finally {
      writeFileSync(agents, original)
      unlinkSync(old)
    }
  `]))
})

test('显式演示实例完整灌入、备份旧文、四位助理与十个项目均有用量，同版重跑不重复', () => {
  ok(seed())
  const manifestPath = join(root, '工作台/演示/manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.deepEqual(manifest.counts, { projects: 10, todos: 20, events: 10, weekly_reports: 3, daily_reports: 7, assistants: 4, dispatch: 29, sessions: 36, automations: 5, topics: 12, drafts: 6, versions: 18, published: 3 })
  assert.ok(existsSync(join(manifest.backup, 'workbench.db')))
  const profileText=readFileSync(join(root,'AGENTS.md'),'utf8')
  const focusSection=profileText.split('## 我关注的')[1].split('## 叫法')[0]
  assert.doesNotMatch(focusSection,/作品|小红书账号/)
  assert.match(profileText,/小红书稿件 \| 13-作品/)
  for(const p of query('SELECT kb_path FROM projects'))assert.match(readFileSync(join(root,p.kb_path),'utf8'),/来源:\n  - "\[\[/)
  for (const [table, count] of Object.entries({ projects: 10, todos: 20, events: 10, pa_sessions: 36, automation_registry: 5, xhs_pieces: 12, xhs_versions: 18, xhs_notes: 3 })) assert.equal(query(`SELECT count(*) AS n FROM ${table}`)[0].n, count, table)
  assert.equal(query("SELECT count(*) AS n FROM job_runs WHERE status='失败'")[0].n, 2)
  assert.equal(query("SELECT count(*) AS n FROM job_runs WHERE job_id='external:demo.news'")[0].n, 0)
  assert.equal(query("SELECT count(*) AS n FROM pa_sessions WHERE origin!='演示夹具'")[0].n, 0)
  const source = `import assert from 'node:assert/strict';import {open} from './server/db.ts';open(); const {scopedUsage}=await import('./server/modules/pa/scoped-usage.ts'); const {assistantDetail}=await import('./server/modules/pa/assistants.ts'); const {listSessions}=await import('./server/modules/pa/store.ts');const u=scopedUsage();assert.equal(u.assistants.length,4);assert.equal(u.projects.length,10); for(const a of u.assistants){assert.ok(a.usage.sources[0].d7>0);assert.ok(assistantDetail(a.key).resident?.id)};for(const p of u.projects)assert.ok(p.usage.sources[0].d7>0);assert.equal(u.unclassified.assistant.sessions,1);assert.equal(u.unclassified.project.sessions,5);assert.ok(u.total.sources.find(s=>s.tool==='claude').total>0);const statuses=listSessions({days:30}).map(s=>s.status);for(const s of ['在等我','做完未读','进行中'])assert.ok(statuses.filter(x=>x===s).length>=3,s);console.log('归属及状态通过')`
  ok(call(['--input-type=module', '-e', source]))
  const fixture = JSON.parse(readFileSync(join(root,'工作台/演示/会话计数.json'),'utf8'))
  for(const session of fixture.sessions) { assert.ok(session.started_at<=session.last_at);assert.ok(session.usage.every(u=>u.day<=session.last_at.slice(0,10))) }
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
  const source=`import assert from 'node:assert/strict';import {Hono} from 'hono';import {open} from './server/db.ts';open();const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks();const {routes}=await import('./server/routes.ts');const {paRoutes}=await import('./server/modules/pa/routes.ts');const a=new Hono();a.route('/api',routes);a.route('/api/m/pa',paRoutes);const read=async(path)=>{const r=await a.request('http://localhost/api'+path);assert.equal(r.status,200,path);const j=await r.json();assert.equal(j.ok,true,path);return j.data};const usage=await read('/m/pa/usage/scopes');assert.equal(usage.projects.length,10);assert.equal(usage.assistants.length,4);const progress=await read('/m/pa/progress');assert.equal(progress.sessions.length,36);assert.ok(progress.sessions.filter(s=>s.tool!=='workbuddy').every(s=>s.token_usage));const wb=progress.sessions.filter(s=>s.tool==='workbuddy');assert.equal(wb.length,3);assert.ok(wb.every(s=>!s.token_usage&&s.turns===null&&!s.link&&!s.resume));assert.ok(wb.find(s=>s.id==='workbuddy:demo-workbuddy-1').assistant);assert.ok(wb.find(s=>s.id==='workbuddy:demo-workbuddy-2').object);assert.equal(wb.find(s=>s.id==='workbuddy:demo-workbuddy-3').object,null);assert.equal((await read('/m/pa/reports?kind=周报&period=2026-W49')).data,null);const tasks=await read('/automations');assert.equal(tasks.filter(t=>t.kind==='external').length,5);assert.equal(tasks[0].id,'demo.mail');assert.equal(tasks[0].failures,2);assert.equal(tasks.find(t=>t.id==='demo.news').status,'还没跑过');assert.ok(tasks.find(t=>t.id==='demo.wechat').token_usage);const body={run_key:'route-test',status:'成功',started_at:'2026-12-09T10:00:00+08:00',finished_at:'2026-12-09T10:01:00+08:00',rows_count:4};for(let i=0;i<2;i++){const r=await a.request('http://localhost/api/automations/demo.news/runs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);assert.equal((await r.json()).data.duplicate,!!i)}console.log('路由处理器通过；未监听端口')`
  ok(call(['--input-type=module','-e',source]))
})

test('验收七项数据：唯一账号、支柱排期指标、项目字段、首页、近三周趋势及停用旧任务', () => {
  const source=`import assert from 'node:assert/strict';import {open,all,run} from './server/db.ts';open();const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks();
  const {centerToday}=await import('./server/modules/xhs/center.ts');const {listAccounts}=await import('./server/modules/xhs/accounts.ts');const {noteRows,reminders}=await import('./server/modules/xhs/stats.ts');
  const c=centerToday();assert.equal(c.account.name,'山野小铺');assert.equal(c.account.followers,3268);assert.equal(listAccounts().length,1);assert.equal(c.main.piece.status,'待发布');assert.equal(c.main.piece.scheduled_date,'2026-12-09');assert.equal(c.main.versions.length,3);assert.equal(c.week.days.flatMap(d=>d.items).length,4);assert.equal(all('SELECT * FROM content_pillars').length,4);assert.ok(all('SELECT * FROM xhs_pieces').every(p=>p.pillar_id));assert.equal(noteRows().length,3);assert.ok(noteRows().every(n=>n.organic.reads>0&&n.organic.saves>0&&n.pillar_name));assert.doesNotMatch(JSON.stringify(c),/ABC茶社|null」|小艾|10[/]25/);
  // 非演示笔记缺支柱时也不能露出 null，并给出能用的选题依据。
  run('UPDATE xhs_notes SET pillar_id=NULL');const hints=reminders();assert.doesNotMatch(JSON.stringify(hints),/null」/);assert.ok(hints.find(h=>h.id==='pillar').action.value);
  const {objectKnowledge}=await import('./server/modules/pa/object-knowledge.ts');for(const p of all('SELECT kb_path FROM projects')) assert.deepEqual(objectKnowledge(p.kb_path).warnings,[],p.kb_path);
  const {overview}=await import('./server/services/today.ts');const home=overview();assert.equal(home.events.length,3);assert.equal(home.inbox_open,3);assert.doesNotMatch(JSON.stringify(home.inbox_brief),/橙子/);assert.doesNotMatch(JSON.stringify(home.alerts),/10[/]25|小艾/);assert.equal(home.home_stats.find(s=>s.label==='连续在用').value,21);
  const {listSessions,now}=await import('./server/modules/pa/store.ts');const {recentOutputs}=await import('./server/modules/pa/outputs.ts');const {buildPulse}=await import('./server/modules/pa/pulse-calc.ts');const pulse=buildPulse(listSessions({days:28}),recentOutputs(28),now());assert.ok(pulse.week.done>0);assert.ok(pulse.week.last.done>0);assert.ok(pulse.days.filter(d=>d.done>0).length>=12);assert.ok(new Set(pulse.days.map(d=>d.done)).size>1);assert.ok(new Set(pulse.days.map(d=>d.files)).size>1);
  const {automationList}=await import('./server/jobs/registry.ts');const tasks=await automationList();assert.equal(tasks.filter(t=>t.kind==='external').length,5);assert.ok(tasks.filter(t=>t.kind==='builtin').every(t=>!t.enabled));assert.doesNotMatch(JSON.stringify(tasks),/小艾|src_xhs_notes/);console.log(JSON.stringify({home:home.home_stats,days:pulse.days,tasks:tasks.map(t=>({id:t.id,enabled:t.enabled}))}));`
  ok(call(['--input-type=module','-e',source]))
})

test('报告路由兼容 daily weekly monthly，未知 kind 安全回退', () => {
 const source=`import assert from 'node:assert/strict';import {Hono} from 'hono';import {open} from './server/db.ts';open();const {readFileSync,writeFileSync}=await import('node:fs');const {join}=await import('node:path');const profile=join(process.env.WORKBENCH_ROOT,'AGENTS.md');writeFileSync(profile,readFileSync(profile,'utf8').replace('| 月报 | 关 |','| 月报 | 开 |'));const {paRoutes}=await import('./server/modules/pa/routes.ts');const app=new Hono();app.route('/m/pa',paRoutes);for(const [alias,kind] of [['daily','日报'],['weekly','周报'],['monthly','月报']]) {const read=async k=>{const r=await app.request('http://localhost/m/pa/reports?kind='+encodeURIComponent(k));assert.equal(r.status,200);return (await r.json()).data};assert.deepEqual(await read(alias),await read(kind));assert.equal((await read(alias)).kind,kind)}const r=await app.request('http://localhost/m/pa/reports?kind=nonsense');assert.equal(r.status,200);assert.equal((await r.json()).data.kind,'周报');`
 ok(call(['--input-type=module','-e',source]))
})

test('全新虚构实例也可直接灌入 v6，拒绝未知版本且同版不写', () => {
 const fresh=join(root,'fresh');mkdirSync(fresh)
 const args=[join(repo,'scripts/demo-seed.mjs'),'--instance',fresh,'--app',app,'--demo'];ok(call(args))
 const path=join(fresh,'工作台/演示/manifest.json');const manifest=JSON.parse(readFileSync(path,'utf8'));assert.equal(manifest.version,'ranjie-v6');assert.equal(manifest.previous_version,null);assert.equal(manifest.counts.sessions,36)
 assert.ok(existsSync(join(fresh,'助理/总助-知秋/AGENTS.md')))
 ok(call(['--input-type=module','-e',`
   process.env.WORKBENCH_ROOT = process.argv[1]
   process.env.WORKBENCH_DB = process.argv[1] + '/工作台/数据/workbench.db'
   const {open}=await import('./server/db.ts');open()
   const {allObjects}=await import('./server/modules/pa/kb.ts')
   const {objectKnowledge}=await import('./server/modules/pa/object-knowledge.ts')
   const p=allObjects().find(o=>o.cls.name==='项目')
   const items=objectKnowledge(p.object.path).artifacts
   if(items.length!==2) throw Error('演示项目应有两份成果')
 `,fresh]))

 const dbfile=join(fresh,'工作台/数据/workbench.db'),before=digest(dbfile);assert.match(ok(call(args)),/未重复写入/);assert.equal(digest(dbfile),before)
 writeFileSync(path,JSON.stringify({...manifest,version:'unexpected'}));assert.notEqual(call(args).status,0);assert.equal(digest(dbfile),before)
})

test('项目列表两入口用同一归属，合计含已完成项目，无归属显示空而非猜标题', () => {
  const source = `import assert from 'node:assert/strict';import {open,run} from './server/db.ts';open();const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks();const {listProjects}=await import('./server/services/projects.ts');const {focusList}=await import('./server/modules/pa/focus.ts');const {sumTokenUsage}=await import('./shared/token-usage.ts');const focus=focusList('项目');const list=listProjects();assert.equal(focus.items.length,10);for(const p of list){const f=focus.items.find(f=>f.path===p.kb_path);assert.deepEqual(p.token_usage,f.token_usage);assert.ok(p.token_usage.sessions>0)}assert.deepEqual(sumTokenUsage(list.map(p=>p.token_usage)),sumTokenUsage(focus.items.map(p=>p.token_usage)));const before=sumTokenUsage(list.map(p=>p.token_usage));run('UPDATE projects SET kb_path=NULL WHERE id=:id',{id:list[0].id});const unlinked=listProjects().find(p=>p.id===list[0].id);assert.equal(unlinked.token_usage,undefined);assert.ok(before.sessions>0);console.log('两入口、精确关联与合计通过')`
  ok(call(['--input-type=module','-e',source]))
})

test('小红书新旧稿件只在内容中心：旧关注登记兼容、混合其他作品保留、产出及计数排除', () => {
  const source = String.raw`import assert from 'node:assert/strict';import {readFileSync,writeFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';import {open,ROOT,run} from './server/db.ts';open();const {focusClasses,clearKbCache}=await import('./server/modules/pa/kb.ts');const {focusList}=await import('./server/modules/pa/focus.ts');const {listOutputs,recentOutputs,outputStats}=await import('./server/modules/pa/outputs.ts');const {listPieces}=await import('./server/modules/xhs/pieces.ts');const {loadHooks}=await import('./server/module-hooks.ts');const hs=await loadHooks();assert.ok(!hs.find(x=>x.module==='xhs').hooks.works);const profile=join(ROOT,'AGENTS.md');writeFileSync(profile,readFileSync(profile,'utf8').replace('## 叫法：项目','| 作品 | 13-作品 | 已确认 | *.md | 名称 | 状态 | 草稿=未开始 |\n| 小红书账号 | 02-关于我/小红书账号 | 已确认 | *.md | 名称 | 状态 | |\n\n## 叫法：项目'));const folder=join(ROOT,'13-作品');const files=readdirSync(folder).filter(f=>f.endsWith('.md'));assert.equal(files.length,6);for(const f of files){const path=join(folder,f);writeFileSync(path,readFileSync(path,'utf8').replace('类型: 小红书稿件','类型: 作品'))};clearKbCache();assert.ok(!focusClasses().classes.some(c=>['作品','小红书账号'].includes(c.name)));assert.equal(focusClasses().problems.length,0);const keep=join(folder,'一般作品.md');writeFileSync(keep,'---\n类型: 作品\n名称: 一般作品\n状态: 草稿\n平台: 公众号\n更新: 2026-12-09\n来源: 虚构\n---\n正文');clearKbCache();assert.ok(focusClasses().classes.some(c=>c.name==='作品'));assert.deepEqual(focusList('作品').items.map(x=>x.name),['一般作品']);const before=recentOutputs(30).length;for(const [i,path] of [...files.map(f=>join(folder,f)),keep].entries())run("INSERT INTO pa_outputs(id,session_id,path,kind,action,source,tool,at) VALUES (:id,'codex:demo-task-1-1',:path,'文档','新建','虚构','codex','2026-12-09T01:00:00.000Z')",{id:'content-test-'+i,path});const out=listOutputs({limit:200});assert.equal(out.items.filter(x=>x.path.startsWith(folder)).length,1);assert.equal(recentOutputs(30).length,before+1);assert.equal(listPieces().filter(p=>p.version===3).length,6);console.log('旧登记、混合目录、通用产出排除和六篇三版通过')`
  ok(call(['--input-type=module','-e',source]))
})


test('v6 登记、项目来源及对话时间用量：重灌不带错登记、逐条不同且量级分散', () => {
  const fixture=JSON.parse(readFileSync(join(root,'工作台/演示/会话计数.json'),'utf8'))
  const totals=fixture.sessions.filter(s=>s.usage.length).map(s=>s.usage.reduce((n,u)=>n+u.fresh+u.cached+u.output,0))
  const shown=totals.map(n=>n>=1e8?(n/1e8).toFixed(1)+'亿':n>=1e4?(n/1e4).toFixed(1)+'万':String(n))
  assert.equal(new Set(shown).size,33,'每条界面显示数也不同')
  assert.ok(Math.max(...totals)/Math.min(...totals)>100)
  assert.equal(new Set(fixture.sessions.map(s=>s.last_at)).size,36)
  const dates=fixture.sessions.map(s=>s.last_at.slice(0,10))
  for(const day of ['2026-12-09','2026-12-08','2026-12-07'])assert.ok(dates.includes(day),day)
  for(const s of fixture.sessions){assert.ok(s.started_at<=s.last_at);assert.ok(s.last_at<='2026-12-09T01:30:00.000Z');assert.ok(s.usage.every(u=>u.day<=s.last_at.slice(0,10)))}
  const source=`import assert from 'node:assert/strict';import {open} from './server/db.ts';open();const {focusList}=await import('./server/modules/pa/focus.ts');const p=focusList('项目');assert.deepEqual(p.problems,[]);for(const o of p.items){assert.deepEqual(o.missing,[]);assert.deepEqual(o.warnings,[]);if(['等待','收尾'].includes(o.status))assert.equal(o.stage,'进行中')};console.log('10 个项目无缺字段、无写法警告、状态映射正确')`
  ok(call(['--input-type=module','-e',source]))
})
