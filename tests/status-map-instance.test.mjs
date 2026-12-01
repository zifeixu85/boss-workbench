import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
const repo = fileURLToPath(new URL('../', import.meta.url))
test('临时实例：旧叫法正常出列表和详情；未匹配与缺字段分开；核心和 PA 一起构建', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'wb-status-instance-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const app = join(tmp, '程序'), kb = join(tmp, '知识库'), template = join(repo, 'template')
  const env = { ...process.env, WORKBENCH_ROOT: kb, WORKBENCH_DB: join(tmp, '数据/workbench.db'), WORKBENCH_NO_START: '1', DEMO_TODAY: 'off', PA_CODEX_HOME: join(tmp, 'codex'), PA_WORKBUDDY_HOME: '', PA_CLAUDE_HOME: join(tmp, 'claude'), PA_CLAUDE_APP_DIR: join(tmp, 'claude-app') }
  cpSync(template, app, { recursive: true, filter: (p) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(p.slice(template.length)) })
  symlinkSync(join(template, 'node_modules'), join(app, 'node_modules'), 'junction')
  mkdirSync(join(kb, '客户'), { recursive: true })
  const run = (bin, args) => {
    const r = spawnSync(bin, args, { cwd: app, env, encoding: 'utf8', timeout: 90000 })
    assert.equal(r.status, 0, r.stdout + r.stderr)
  }
  run(process.execPath, ['scripts/module.mjs', 'add', 'pa', '--from', join(repo, 'modules/pa'), '--no-build'])
  run(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import {readFileSync, writeFileSync} from 'node:fs';
    import {join} from 'node:path';
    import {loadHooks} from './server/module-hooks.ts';
    import {routes} from './server/routes.ts';
    import {paRoutes} from './server/modules/pa/routes.ts';
    await loadHooks();
    const kb = process.env.WORKBENCH_ROOT;
    const profile = (map) => '## 我关注的\\n| 类型 | 文件夹 | 确认 | 文件怎么认 | 名称取自 | 状态字段 | 状态对照 |\\n|---|---|---|---|---|---|---|\\n| 客户 | 客户 | 已确认 | | | 阶段 | ' + map + ' |\\n';
    const path = join(kb, '知识库档案.md');
    const object = '---\\n类型: 客户\\n名称: 甲\\n阶段: 方案中\\n更新: 2026-11-30\\n确认: 已确认\\n隐私: 内部\\n来源: 口述\\n---\\n## 现在\\n方案已讨论。\\n';
    writeFileSync(join(kb, '客户/甲.md'), object);
    writeFileSync(join(kb, '客户/乙.md'), object.replace('名称: 甲', '名称: 乙').replace('阶段: 方案中', '阶段: 沉默'));
    writeFileSync(join(kb, '客户/丙.md'), object.replace('名称: 甲', '名称: 丙').replace('阶段: 方案中', '阶段: 流失'));
    const get = async (app, url) => { const r = await app.request(url); assert.equal(r.status, 200); return (await r.json()).data; };
    const detail = () => get(routes, '/objects/detail?path=' + encodeURIComponent('客户/甲.md'));
    writeFileSync(path, profile('方案中=在谈；合作中=合作中；流失=已结束'));
    const before = readFileSync(path, 'utf8');
    let list = await get(paRoutes, '/focus/' + encodeURIComponent('客户'));
    assert.deepEqual(list.problems, []);
    assert.deepEqual(Object.fromEntries(list.items.map(x => [x.name, x.stage])), {甲:'进行中',乙:'进行中',丙:'已结束'});
    let d = await detail();
    assert.equal(d.knowledge.status, '方案中'); assert.deepEqual(d.knowledge.warnings, []);
    assert.equal(readFileSync(path, 'utf8'), before); assert.equal(readFileSync(join(kb, '客户/甲.md'), 'utf8'), object);
    writeFileSync(path, profile('方案中=成交；流失=已结束'));
    list = await get(paRoutes, '/focus/' + encodeURIComponent('客户'));
    assert.match(list.problems.join(''), /知识库档案.md 第 4 行.*方案中=成交/);
    d = await detail();
    assert.match(d.knowledge.warnings.join(''), /状态“方案中”在对照表里没有对应的阶段.*第 4 行/);
    assert.doesNotMatch(d.knowledge.warnings.join(''), /文件开头没写状态/);
    writeFileSync(path, profile('流失=已结束'));
    d = await detail(); assert.match(d.knowledge.warnings.join(''), /状态“方案中”在对照表里没有对应的阶段/);
    writeFileSync(join(kb, '客户/甲.md'), object.replace('阶段: 方案中', '阶段:'));
    d = await detail(); assert.ok(d.knowledge.warnings.includes('文件开头没写阶段'));
  `])
  run('npm', ['run', 'build'])
  run('npm', ['run', 'check:server'])
})
