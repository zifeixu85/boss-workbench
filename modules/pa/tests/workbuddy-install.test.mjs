import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
const repo = new URL('../../../', import.meta.url).pathname

test('旧 PA 升级后 WorkBuddy 扫描、进展/助理/项目归属、失败保留、软删移除和能力说明', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'wb-source-integration-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const app = join(temp, 'app'), root = join(temp, 'kb'), wb = join(temp, 'source'), old = join(temp, 'old')
  for (const dir of [app, root, wb, old]) mkdirSync(dir)
  const put = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }
  const env = { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: join(temp, 'data/workbench.db'), WORKBENCH_NO_START: '1', DEMO_TODAY: 'off', PA_CODEX_HOME: join(temp, 'codex'), PA_CLAUDE_HOME: join(temp, 'claude'), PA_CLAUDE_APP_DIR: join(temp, 'claude-app'), PA_WORKBUDDY_HOME: wb }
  const call = (args, cwd = app) => { const r = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout }
  const archive = spawnSync('git', ['archive', 'd7ae95f', 'modules/pa'], { cwd: repo })
  assert.equal(archive.status, 0)
  assert.equal(spawnSync('tar', ['-x', '-C', old], { input: archive.stdout }).status, 0)
  cpSync(join(repo, 'template'), app, { recursive: true, filter: (p) => !/\/(node_modules|dist|\.vite)(\/|$)/.test(p) })
  symlinkSync(join(repo, 'template/node_modules'), join(app, 'node_modules'))
  call(['scripts/module.mjs', 'add', 'pa', '--from', join(old, 'modules/pa'), '--no-build'])
  call(['server/cli.ts', 'pa-scan']) // 旧迁移创建现有数据库
  call(['scripts/module.mjs', 'update', 'pa', '--from', join(repo, 'modules/pa'), '--no-build'])
  put(join(root, '知识库档案.md'), '## 我关注的\n\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 项目 | 已确认 |\n')
  put(join(root, '项目/海风礼盒.md'), '---\n类型: 项目\n名称: 海风礼盒\n状态: 进行中\n更新: 2026-12-01\n确认: 已确认\n工作文件夹:\n  - /virtual/gift\n---\n## 现在\n整理素材。\n')
  put(join(root, '01-关于我/助理/内容-星禾/IDENTITY.md'), '---\n类型: 角色\n名称: 星禾\n头像: ✍️\n职责: 内容助理\n管什么: 内容\n不管什么: 商务\n怎么叫: 叫星禾\n---\n')
  put(join(root, '01-关于我/助理/总助-青石/IDENTITY.md'), '---\n类型: 角色\n名称: 青石\n总协调: 是\n---\n')
  put(join(root, '01-关于我/助理/花名册.md'), '# 花名册\n\n| 名字 | 常驻对话 |\n|---|---|\n| 星禾 | workbuddy:resident |\n')
  put(join(root, '01-关于我/助理/总助-青石/派单记录.md'), '| 哪天 | 什么事 | 交给谁 | 助理 | 对话编号 | 项目 | 到哪一档 |\n|---|---|---|---|---|---|---|\n| 2026-12-01 | 备料 | 星禾 | 内容-星禾 | workbuddy:dispatch | 项目/海风礼盒.md | 对方已接手 |\n')
  const source = new DatabaseSync(join(wb, 'workbuddy.db'))
  source.exec('CREATE TABLE sessions (id TEXT PRIMARY KEY,cwd TEXT,title TEXT,custom_title TEXT,status TEXT,created_at INTEGER,updated_at INTEGER,deleted_at INTEGER,last_activity_at INTEGER,unread INTEGER,is_background_automation INTEGER,transport TEXT,body TEXT)')
  const at = Date.now()
  for (const [id, cwd] of [['resident','/virtual/gift/sub'],['dispatch',''],['unclassified','/elsewhere']]) source.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,cwd,id,'','completed',at-60000,at,null,at,1,0,'local','PRIVATE-BODY-DO-NOT-READ')
  source.close()
  call(['--input-type=module', '-e', `
    import assert from 'node:assert/strict'; import {DatabaseSync} from 'node:sqlite';
    import {open,all} from './server/db.ts'; open(); const {loadHooks}=await import('./server/module-hooks.ts');await loadHooks();
    const {scan,sources}=await import('./server/modules/pa/scan.ts');const {listSessions}=await import('./server/modules/pa/store.ts');
    for(let i=0;i<2;i++){const r=await scan();assert.deepEqual(r.errors,[]);assert.equal(r.left,0)}
    let sessions=listSessions();assert.equal(sessions.length,3);assert.equal(all("SELECT * FROM pa_usage").length,0);
    assert.ok(sessions.every(s=>s.tool_name==='WorkBuddy'&&s.turns===null&&!s.link&&!s.resume&&!s.first));
    assert.equal(sessions.find(s=>s.id==='workbuddy:resident').object.path,'项目/海风礼盒.md');
    assert.equal(sessions.find(s=>s.id==='workbuddy:dispatch').object.path,'项目/海风礼盒.md');
    assert.equal(sessions.find(s=>s.id==='workbuddy:unclassified').object,null);
    const {sessionAssistants,assistantDetail}=await import('./server/modules/pa/assistants.ts');
    const links=sessionAssistants(sessions);assert.equal(links.size,2);assert.equal(links.get('workbuddy:dispatch').key,'内容-星禾');
    const detail=assistantDetail('内容-星禾');assert.equal(detail.resident.id,'workbuddy:resident');assert.ok(detail.sessions.every(s=>s.tool_name==='WorkBuddy'));assert.equal(links.get('workbuddy:dispatch').by,'派单记录');
    const {focusObject}=await import('./server/modules/pa/focus.ts');assert.equal(focusObject('项目/海风礼盒.md').sessions.length,2);
    assert.ok(sources().some(s=>s.tool==='workbuddy'&&s.found));assert.ok(!sources().some(s=>s.tool==='doubao'));
    const {Hono}=await import('hono');const {paRoutes}=await import('./server/modules/pa/routes.ts');const h=new Hono();h.route('/m/pa',paRoutes);
    const p=await (await h.request('http://localhost/m/pa/progress')).json();assert.equal(p.data.sessions.length,3);assert.ok(p.data.sessions.every(s=>!s.token_usage));
    const db=new DatabaseSync(${JSON.stringify(join(wb,'workbuddy.db'))});db.exec('ALTER TABLE sessions RENAME COLUMN title TO old_title');
    assert.match((await scan()).errors.join(' '),/WorkBuddy.*格式/);assert.equal(listSessions().length,3);
    const failed=await (await h.request('http://localhost/m/pa/progress')).json();assert.ok(failed.data.errors.length);
    db.exec('ALTER TABLE sessions RENAME COLUMN old_title TO title');db.exec("UPDATE sessions SET deleted_at=1 WHERE id='resident'");db.close();
    assert.deepEqual((await scan()).errors,[]);assert.equal(listSessions().length,2);
    assert.doesNotMatch(JSON.stringify(all('SELECT * FROM pa_sessions')),/PRIVATE-BODY/);
  `])
  assert.match(call(['server/cli.ts', 'capabilities', '--json']), /WorkBuddy/)
  assert.equal(JSON.parse(readFileSync(join(app, 'modules/pa/module.json'),'utf8')).version, JSON.parse(readFileSync(join(repo,'modules/pa/module.json'),'utf8')).version)
})
