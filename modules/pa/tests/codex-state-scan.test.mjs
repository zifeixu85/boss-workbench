// P1-9（2026-12-06）：Codex 26.928 的本机库没有 thread_read_receipts，pa-scan 不能再报“有文件没读成：Codex 已读记录”，其余照常汇总。
// 装一份工作台到临时目录，造一个 Codex 对话记录和一个没有已读表的 state_5.sqlite，真跑一遍扫描。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
const repo = new URL('../../../', import.meta.url).pathname

test('Codex 库没有已读记录表：扫描不报错，对话和用量照常读进来，归档照表里的', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'pa-codex-state-scan-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const app = join(temp, 'app'), root = join(temp, 'kb'), codex = join(temp, 'codex')
  for (const dir of [app, root]) mkdirSync(dir)
  const put = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }
  const env = { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: join(temp, 'data/workbench.db'), WORKBENCH_NO_START: '1', DEMO_TODAY: 'off', PA_CODEX_HOME: codex, PA_CLAUDE_HOME: join(temp, 'claude'), PA_CLAUDE_APP_DIR: join(temp, 'claude-app'), PA_WORKBUDDY_HOME: join(temp, 'wb') }
  const call = (args) => { const r = spawnSync(process.execPath, args, { cwd: app, env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout }
  cpSync(join(repo, 'template'), app, { recursive: true, filter: (p) => !/\/(node_modules|dist|\.vite)(\/|$)/.test(p) })
  symlinkSync(join(repo, 'template/node_modules'), join(app, 'node_modules'))
  call(['scripts/module.mjs', 'add', 'pa', '--from', join(repo, 'modules/pa'), '--no-build'])

  const now = new Date().toISOString()
  const line = (type, payload) => JSON.stringify({ timestamp: now, type, payload })
  const usage = { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 40, total_tokens: 1040 }
  put(join(codex, 'sessions/2026/12/06/rollout-a.jsonl'), [
    line('session_meta', { id: 'thread-a', cwd: '/virtual/哆啦/工作', originator: 'Codex Desktop', timestamp: now }),
    line('event_msg', { type: 'task_started' }),
    line('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '叫铃铛，帮我排一下这周的事' }] }),
    line('event_msg', { type: 'token_count', info: { total_token_usage: usage, last_token_usage: usage }, rate_limits: null }),
    line('event_msg', { type: 'task_complete', last_agent_message: '排好了。' }),
  ].join('\n') + '\n')
  const state = new DatabaseSync(join(codex, 'state_5.sqlite'))
  state.exec("CREATE TABLE threads (id TEXT PRIMARY KEY, archived INTEGER); INSERT INTO threads VALUES ('thread-a', 1);")
  state.close()

  call(['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import {open,all} from './server/db.ts'; open(); const {loadHooks}=await import('./server/module-hooks.ts'); await loadHooks();
    const {scan,scanErrors}=await import('./server/modules/pa/scan.ts');
    const r=await scan(); assert.deepEqual(r.errors,[]); assert.deepEqual(scanErrors(),[]); assert.equal(r.left,0);
    const rows=all("SELECT id, first, seen, archived FROM pa_sessions WHERE tool='codex'");
    assert.deepEqual(rows.map(x=>({...x})),[{id:'codex:thread-a',first:'叫铃铛，帮我排一下这周的事',seen:null,archived:1}]);
    const n=all("SELECT SUM(fresh + cached + output) AS n FROM pa_usage")[0].n; assert.equal(n,1040);
  `])
})
