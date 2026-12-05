// 实时推送 GET /api/live（2026-12-05 从 index.ts 挪出来，好测）：数据库、知识库、提醒有变化就推给开着的页面。
//
// 浏览器对同一地址最多同时开 6 条连接。Codex 右边面板藏起来时不报“页面隐藏”，以前每个面板各挂一条推送，
// 开到第 7 个页面请求就一直排队。现在：
// - 新页面（?v=2）：同一浏览器里的页面选一个出来连（src/lib/live-core.ts），连接不限时；
//   浏览器不支持选主时页面带 ?ttl=秒，到点服务端先发 bye 再断开，页面按自己在不在用决定多久后重连。
// - 老页面（升级前打开、还没刷新的，不带 v）：告诉浏览器 60 秒后再重连（retry），连 15 秒就断，不再长期占着名额。
//
// ?notify=on 表示“这个浏览器点过开启提醒、也允许了通知”：有这样的连接开着，提醒走浏览器通知；
// 一个都没有（页面关了、切到后台超过半分钟会断开、没允许通知），提醒走电脑系统通知（见 reminders/service.ts）。
import type { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'

type Sink = (data: string, event?: string) => Promise<void>

export interface LiveOptions {
  /** 来源是不是本机（只认工作台自己的页面才能把提醒改成浏览器通知） */
  isLocal: (hostPort: string) => boolean
  /** 心跳间隔 */
  heartbeatMs?: number
  /** 老页面每次连多久 */
  legacyTtlMs?: number
  /** 老页面断开后过多久再连（写进 SSE 的 retry） */
  legacyRetryMs?: number
}

export const LIVE_TTL_MIN_S = 5
export const LIVE_TTL_MAX_S = 600

/** ?ttl=秒：限在 5～600 秒；不带或不是数字 = 不限时 */
export function parseTtl(raw: string | undefined): number | null {
  if (raw === undefined || raw === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  return Math.min(LIVE_TTL_MAX_S, Math.max(LIVE_TTL_MIN_S, Math.round(n))) * 1000
}

export function createLive(options: LiveOptions) {
  const heartbeatMs = options.heartbeatMs ?? 25_000
  const legacyTtlMs = options.legacyTtlMs ?? 15_000
  const legacyRetryMs = options.legacyRetryMs ?? 60_000
  const sinks = new Set<Sink>()
  const notifySinks = new Set<Sink>()
  const drop = (s: Sink) => { sinks.delete(s); notifySinks.delete(s) }

  function broadcast(payload: Record<string, unknown>, event = 'change') {
    const data = JSON.stringify({ ...payload, at: Date.now() })
    for (const s of sinks) s(data, event).catch(() => drop(s))
  }

  function mount(app: Hono) {
    app.get('/api/live', (c) => streamSSE(c, async (stream) => {
      const sink: Sink = (data, event = 'change') => stream.writeSSE({ data, event })
      const modern = c.req.query('v') === '2'
      const ttl = modern ? parseTtl(c.req.query('ttl')) : legacyTtlMs
      sinks.add(sink)
      // 只认工作台自己的页面：别的网站也能连这个地址，不能让它“占个名额”把系统通知都改成浏览器通知
      const origin = c.req.header('origin')
      const site = c.req.header('sec-fetch-site')
      const own = (!origin || options.isLocal(origin.replace(/^https?:\/\//, ''))) && (!site || site === 'same-origin')
      // notify=on：页面里点过“开启提醒”（老版本页面发的 notify=1 不算：那时只看有没有权限，打开页面就会弹）
      if (c.req.query('notify') === 'on' && own) notifySinks.add(sink)
      stream.onAbort(() => { drop(sink) })
      // 老页面：浏览器断开后按这个间隔才重连
      if (!modern) await stream.writeSSE({ data: '{}', event: 'ping', retry: legacyRetryMs })
      await stream.writeSSE({ data: JSON.stringify({ reason: 'hello' }), event: 'change' })
      const deadline = ttl === null ? Infinity : Date.now() + ttl
      while (!stream.aborted) {
        const left = deadline - Date.now()
        if (left <= 0) break
        await stream.sleep(Math.min(heartbeatMs, left))
        if (stream.aborted || Date.now() >= deadline) break
        await stream.writeSSE({ data: '{}', event: 'ping' })
      }
      drop(sink)
      // 到点了：先说一声再断，新页面收到 bye 自己安排重连（不靠浏览器的自动重连）
      if (!stream.aborted) await stream.writeSSE({ data: '{}', event: 'bye' }).catch(() => {})
    }))
  }

  return {
    mount,
    broadcast,
    /** 开着、点过开启提醒的页面连接数（提醒据此决定走浏览器通知还是系统通知） */
    notifyBrowsers: () => notifySinks.size,
    /** 当前推送连接数 */
    size: () => sinks.size,
  }
}
