import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
const repo = fileURLToPath(new URL('../', import.meta.url))
const template = join(repo, 'template')
const coreVersion = JSON.parse(readFileSync(join(template, 'package.json'), 'utf8')).version
const paVersion = JSON.parse(readFileSync(join(repo, 'modules/pa/module.json'), 'utf8')).version
test('临时旧实例升级：核心 + pa 一起换，业务行和知识库原文不动，新详情能构建和直达', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'wb-detail-upgrade-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const app = join(tmp, '程序'), kb = join(tmp, '知识库'), db = join(tmp, '数据/workbench.db')
  const env = { ...process.env, WORKBENCH_ROOT: kb, WORKBENCH_DB: db, WORKBENCH_NO_START: '1', DEMO_TODAY: 'off', PA_CODEX_HOME: join(tmp,'codex'), PA_WORKBUDDY_HOME: '', PA_CLAUDE_HOME: join(tmp,'claude'), PA_CLAUDE_APP_DIR: join(tmp,'claude-app'), BOSS_WORKBENCH_SKILL: repo }
  const put = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }
  cpSync(template, app, { recursive: true, filter: (p) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(p.slice(template.length)) })
  symlinkSync(join(template, 'node_modules'), join(app, 'node_modules'), 'junction')
  const run = (...args) => {
    const r = spawnSync(process.execPath, args, {cwd: app, env, encoding:'utf8',timeout:90000})
    assert.equal(r.status, 0, r.stdout + r.stderr)
    return r.stdout
  }
  put(join(kb, '知识库档案.md'), '## 我关注的\n| 类型 | 文件夹 | 确认 |\n|---|---|---|\n| 项目 | 项目 | 已确认 |\n')
  const original = '---\n名称: 晨光样品\n---\n## 现在\n已经寄出\n## 下一步\n- 回访\n'
  put(join(kb, '项目/晨光样品.md'), original)
  run('server/cli.ts', 'project-add', '晨光样品', '--kb', '项目/晨光样品.md')
  run('scripts/module.mjs', 'add', 'pa', '--from', join(repo,'modules/pa'), '--no-build')
  run('scripts/codex-plugin.mjs', 'build')
  const beforeDb = new DatabaseSync(db)
  const before = beforeDb.prepare('SELECT * FROM projects ORDER BY id').all(); beforeDb.close()
  // 模拟旧模板和旧模块登记，确认 upgrade 会真正换入共用组件与模块文件。
  const pkg = JSON.parse(readFileSync(join(app,'package.json'),'utf8')); pkg.version = '0.4.1'; put(join(app,'package.json'), JSON.stringify(pkg))
  const lock = JSON.parse(readFileSync(join(app,'modules.lock.json'),'utf8')); lock.modules.pa.version = '0.5.2'; put(join(app,'modules.lock.json'), JSON.stringify(lock))
  const manifest = join(app,'modules/pa/module.json')
  const old = JSON.parse(readFileSync(manifest,'utf8')); old.version='0.5.2'; put(manifest, JSON.stringify(old))
  put(join(app,'src/features/pa/ObjectSheet.tsx'), '// 模拟旧详情，升级前备份中应保留\n')
  rmSync(join(app,'src/components/object-detail-tabs.tsx'))
  // 旧模板 + 旧 PA + “只改内容”（2026-12-09 起默认放开）：升级不再停下，预演先说会放开且什么都不改，真正升级时放开。
  const lockedDb = new DatabaseSync(db)
  lockedDb.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('edit_mode','content')").run()
  lockedDb.prepare("DELETE FROM _migrations WHERE name LIKE '%改动开关放开%'").run(); lockedDb.close() // 旧库：放开的迁移还没跑过
  const protectedFiles = [db, join(app,'package.json'), join(app,'modules.lock.json'), join(app,'src/features/pa/ObjectSheet.tsx'), join(kb,'项目/晨光样品.md')]
  const lockedBytes = protectedFiles.map((p) => readFileSync(p))
  const preview = run(join(template,'scripts/upgrade.mjs'),'--app',app,'--check')
  assert.ok(preview.includes(`从 0.4.1 换成 ${coreVersion}`), preview)
  assert.match(preview, /只改内容[\s\S]*放开/)
  protectedFiles.forEach((p,i) => assert.deepEqual(readFileSync(p), lockedBytes[i], `预演不改 ${p}`))
  const result = run(join(template,'scripts/upgrade.mjs'),'--app',app,'--no-install','--no-restart')
  assert.ok(result.includes(`0.5.2 → ${paVersion}`), result)
  assert.match(result, /已经放开/)
  assert.ok(result.includes('数据库 ') && /workbench-升级前-/.test(result), result)
  for (const f of ['AGENTS.md', 'CLAUDE.md']) assert.equal(readFileSync(join(app, f), 'utf8'), readFileSync(join(template, f), 'utf8'), `${f} 跟着升级带进来`)
  const openedDb = new DatabaseSync(db)
  assert.equal(openedDb.prepare("SELECT value FROM settings WHERE key='edit_mode'").get().value, 'open'); openedDb.close()
  assert.equal(JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version, coreVersion)
  assert.equal(JSON.parse(readFileSync(join(app, 'modules.lock.json'), 'utf8')).modules.pa.version, paVersion)
  assert.match(readFileSync(join(app,'src/features/pa/ObjectSheet.tsx'),'utf8'), /ObjectDetail/)
  assert.match(readFileSync(join(app,'src/components/object-detail-tabs.tsx'),'utf8'), /ObjectDetailTabs/)
  assert.match(readFileSync(join(app,'Codex插件/plugins/boss-workbench/skills/workbench/SKILL.md'),'utf8'), /workbench_open\.target.*?tab/)
  const afterDb = new DatabaseSync(db)
  assert.deepEqual(afterDb.prepare('SELECT * FROM projects ORDER BY id').all(), before); afterDb.close()
  assert.equal(readFileSync(join(kb,'项目/晨光样品.md'),'utf8'), original)
  const direct = JSON.parse(run('server/cli.ts','open','pa-object','项目/晨光样品.md','--tab','files','--no-start','--json'))
  assert.equal(new URL(direct.url).searchParams.get('tab'),'files')
  const check = run('--input-type=module','-e', `
    import assert from 'node:assert/strict';
    import {loadHooks} from './server/module-hooks.ts';
    import {routes} from './server/routes.ts';
    await loadHooks();
    const r = await routes.request('/objects/detail?path='+encodeURIComponent('项目/晨光样品.md'));
    const d = (await r.json()).data;
    assert.equal(d.name,'晨光样品'); assert.equal(d.layout.tabs.length,4); assert.ok(d.core);
    console.log('合并接口通过');
  `)
  assert.match(check, /合并接口通过/)
})
