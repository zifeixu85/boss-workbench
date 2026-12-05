// 显式演示实例的元信息夹具。开启后不接触真实 Codex/Claude 目录；错误时拒绝回退。
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join, sep } from 'node:path'
import { z } from 'zod'
import { ROOT, get, run, tx } from '../../db.ts'
const fixturePath = '工作台/演示/会话计数.json'
// 夹具读取协议：demo-v1；更早灌入的演示实例写的是 ranjie-v1，照样认。
const DEMO_PROTOCOLS = new Set(['demo-v1', 'ranjie-v1'])
export function demoEnabled() { return DEMO_PROTOCOLS.has(get<{ value: string }>("SELECT value FROM settings WHERE key='pa_demo_fixture'")?.value ?? '') }
export const demoNow = () => demoEnabled() ? Date.parse('2026-12-09T09:30:00+08:00') : null
const session = z.object({ id: z.string().regex(/^(codex|claude|workbuddy):demo-[a-z0-9-]+$/), tool: z.enum(['codex', 'claude', 'workbuddy']), title: z.string(), cwd: z.string(), started_at: z.string().datetime(), last_at: z.string().datetime(), status: z.enum(['进行中', '在等我', '做完未读', '做完了']), usage: z.array(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fresh: z.number().int().nonnegative(), cached: z.number().int().nonnegative(), output: z.number().int().nonnegative() }).strict()), outputs: z.array(z.string()) }).strict()
const schema = z.object({ demo: z.literal(true), version: z.literal(1), sessions: z.array(session) }).strict()
export function scanDemo() {
  const file = join(ROOT, fixturePath)
  if (!existsSync(file) || !realpathSync(file).startsWith(realpathSync(ROOT) + sep)) throw new Error('演示夹具缺失或越出实例，已停止；不会改读真实对话')
  const data = schema.parse(JSON.parse(readFileSync(file, 'utf8')))
  if (data.sessions.some((s) => s.tool === 'workbuddy' && (s.usage.length || s.outputs.length))) throw new Error('WorkBuddy 演示只包含元信息，不造 Token 或产出计数')
  tx(() => {
    for (const s of data.sessions) {
      const sid = s.id.split(':')[1]
      if (!s.id.startsWith(s.tool + ':')) throw new Error('演示来源与编号不一致')
      run(`INSERT INTO pa_sessions (id,tool,sid,file,cwd,title,title_from,first,origin,kind,started_at,last_at,last_role,turn_open,asks,aborted,turns,seen,archived)
        VALUES (:id,:tool,:sid,:file,:cwd,:title,'演示','','演示夹具','对话',:started_at,:last_at,'assistant',:running,:asks,0,6,:seen,0)
        ON CONFLICT(id) DO UPDATE SET title=:title,cwd=:cwd,last_at=:last_at,turn_open=:running,asks=:asks,seen=:seen`, { id: s.id, tool: s.tool, title: s.title, cwd: s.cwd, started_at: s.started_at, last_at: s.last_at, sid, file: `${file}#${sid}`, running: s.status === '进行中' ? 1 : 0, asks: s.status === '在等我' ? 1 : 0, seen: s.status === '做完了' ? 1 : 0 })
      run('DELETE FROM pa_usage WHERE src=:src', { src: `demo:${sid}` })
      for (const u of s.usage) run('INSERT INTO pa_usage (src,day,session_id,tool,cwd,fresh,cached,output) VALUES (:src,:day,:id,:tool,:cwd,:fresh,:cached,:output)', { ...u, src: `demo:${sid}`, id: s.id, tool: s.tool, cwd: s.cwd })
      s.outputs.forEach((path, i) => run("INSERT OR REPLACE INTO pa_outputs (id,session_id,path,kind,action,source,tool,at) VALUES (:oid,:id,:path,'文档','新建','演示',:tool,:at)", { oid: `demo:${sid}:${i}`, id: s.id, path, tool: s.tool, at: s.last_at }))
    }
    run("INSERT INTO pa_state (key,value) VALUES ('scanned_at',:at) ON CONFLICT(key) DO UPDATE SET value=:at", { at: new Date().toISOString() })
  })
  return { files: 1, read: 1, left: 0, sessions: data.sessions.length, ms: 0, errors: [] }
}
