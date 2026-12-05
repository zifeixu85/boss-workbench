// 实时推送的连接部分（不引 React，好测；页面里由 api.ts 的 useLiveRefresh 接上）。
//
// 浏览器对同一地址最多同时开 6 条连接。Codex 右边的面板藏起来时不报“页面隐藏”，以前每个面板各挂一条 /api/live，
// 开到第 7 个页面请求就一直排队、一直转圈。做法（参照 A梦 个人工作台 2026-10 的两次修复：多面板共用一条推送、
// 跨面板只用浏览器本地通道传通知）：
// - 同一浏览器里的工作台页面用 Web Locks 选一个“主页面”，只有它连 /api/live；收到的事件经 BroadcastChannel 转给别的页面。
//   主页面关了，锁自动交给下一个排队的页面，它连上后让大家补拉一次。面板再多也只占 1 条连接。
// - 页面切到后台超过半分钟、或者离开（pagehide）：退出排队、交出主页面；回来再排队并补拉。
//   全部页面都在后台时没有连接，提醒照旧改走电脑系统通知（server/reminders/）。
// - 浏览器没有 Web Locks 或 BroadcastChannel：每个页面自己连，但每条只连 30 秒（?ttl=30），
//   断开后页面有焦点就马上重连，没焦点等 30 秒或等它拿到焦点再连——藏起来的面板不会长期占着名额。

export type LiveState = 'connecting' | 'live' | 'offline'
/** 交给页面处理的事件：服务端的 change / reminder 原样带 data；resync = 可能漏了变化，整体补拉一次 */
export type LiveEvent = { type: 'change' | 'reminder'; data: string } | { type: 'resync' }

type ChannelMessage = LiveEvent | { type: 'state'; state: LiveState } | { type: 'state?' } | { type: 'notify' }

export interface EventSourceLike {
  readyState: number
  onopen: ((e: Event) => void) | null
  onerror: ((e: Event) => void) | null
  addEventListener(type: string, listener: (e: { data?: unknown }) => void): void
  close(): void
}
export interface ChannelLike {
  onmessage: ((e: MessageEvent) => void) | null
  postMessage(message: unknown): void
  close(): void
}
export interface LocksLike {
  request(name: string, options: { signal?: AbortSignal }, callback: () => Promise<void>): Promise<unknown>
}
interface Listenable {
  addEventListener(type: string, listener: (e: Event) => void): void
  removeEventListener(type: string, listener: (e: Event) => void): void
}

export interface LiveDeps {
  EventSource: new (url: string) => EventSourceLike
  BroadcastChannel?: new (name: string) => ChannelLike
  locks?: LocksLike
  win: Listenable
  doc: Listenable & { visibilityState: string; hasFocus(): boolean }
  /** 这个浏览器点过“开启提醒”、也允许了通知 */
  notify: () => boolean
  /** 开启 / 关掉提醒时 win 上发的事件名 */
  notifyEvent: string
  now?: () => number
  setTimeout?: (fn: () => void, ms: number) => unknown
  clearTimeout?: (id: unknown) => void
}

export interface LiveHandlers {
  onEvent: (e: LiveEvent) => void
  onState: (s: LiveState) => void
}

export const LIVE_LOCK = 'boss-workbench-live'
export const LIVE_CHANNEL = 'boss-workbench-live'
/** 切到后台多久才退出（来回切换不打扰） */
export const HIDDEN_GRACE_MS = 30_000
/** 不能选主时每条连接连多久（秒）、没焦点时断开后等多久再连 */
export const FALLBACK_TTL_S = 30
export const FALLBACK_IDLE_MS = 30_000
/** 连接被关死后多久重连 */
export const RETRY_MS = 5_000
/** 页面打开这么久以后再连上（重连、接手主页面），就补拉一次：期间可能漏了变化 */
export const RESYNC_AFTER_MS = 3_000

const CLOSED = 2

export function startLiveLink(deps: LiveDeps, handlers: LiveHandlers) {
  const now = deps.now ?? Date.now
  const later = deps.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const cancel = deps.clearTimeout ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const startedAt = now()
  const shared = !!(deps.locks && deps.BroadcastChannel)

  let es: EventSourceLike | null = null
  let state: LiveState = 'connecting'
  let active = false // 在排队 / 在连（页面在前台，或切到后台还没满半分钟）
  let stopped = false
  let leader = false
  let release: (() => void) | null = null
  let pending: AbortController | null = null
  let idle: unknown = null // 切到后台的计时
  let retry: unknown = null // 重连的计时

  let chan: ChannelLike | null = null
  if (shared) {
    try { chan = new deps.BroadcastChannel!(LIVE_CHANNEL) } catch { chan = null }
  }
  const sharing = shared && chan !== null
  const post = (m: ChannelMessage) => { try { chan?.postMessage(m) } catch { /* 页面正在关 */ } }

  const setState = (s: LiveState) => {
    state = s
    handlers.onState(s)
    if (leader) post({ type: 'state', state: s })
  }
  /** 主页面（或自己连的页面）收到的事件：自己处理，再转给别的页面 */
  const deliver = (e: LiveEvent) => {
    handlers.onEvent(e)
    if (leader) post(e)
  }

  const url = () => `/api/live?v=2${deps.notify() ? '&notify=on' : ''}${sharing ? '' : `&ttl=${FALLBACK_TTL_S}`}`
  const clearRetry = () => { if (retry !== null) { cancel(retry); retry = null } }
  const owns = () => !stopped && active && (sharing ? leader : true)

  function open() {
    if (es || !owns()) return
    clearRetry()
    const source = new deps.EventSource(url())
    es = source
    setState('connecting')
    source.onopen = () => {
      if (es !== source) return
      setState('live')
      if (now() - startedAt > RESYNC_AFTER_MS) deliver({ type: 'resync' })
    }
    source.onerror = () => {
      if (es !== source) return
      setState('offline')
      // 浏览器一般会自己重连；连接被关死了（服务重启时有的浏览器会这样）就过 5 秒自己重连
      if (source.readyState === CLOSED) { es = null; schedule(RETRY_MS) }
    }
    const pass = (type: 'change' | 'reminder') => (e: { data?: unknown }) => {
      if (es === source) deliver({ type, data: typeof e.data === 'string' ? e.data : '{}' })
    }
    source.addEventListener('change', pass('change'))
    source.addEventListener('reminder', pass('reminder'))
    // 服务端到点断开（只有不能选主、带 ttl 的连接才会）：自己安排重连，不让浏览器按默认间隔乱连
    source.addEventListener('bye', () => {
      if (es !== source) return
      close()
      schedule(sharing || deps.doc.hasFocus() ? 0 : FALLBACK_IDLE_MS)
    })
  }
  function close() {
    clearRetry()
    const source = es
    es = null
    source?.close()
  }
  function schedule(ms: number) {
    clearRetry()
    retry = later(() => { retry = null; open() }, ms)
  }
  function reconnect() { close(); open() }

  // ── 选主（Web Locks）：拿到锁的页面连，别的排队；锁随页面关闭自动交出 ──
  function join() {
    if (!sharing || leader || pending || !active || stopped) return
    const ac = new AbortController()
    pending = ac
    deps.locks!.request(LIVE_LOCK, { signal: ac.signal }, () => new Promise<void>((done) => {
      if (pending === ac) pending = null
      if (stopped || !active || ac.signal.aborted) { done(); return }
      leader = true
      release = done
      open()
    })).catch(() => { /* 退出排队（AbortError） */ })
    post({ type: 'state?' })
  }
  function quit() {
    if (pending) { pending.abort(); pending = null }
    if (leader) {
      close()
      setState('offline')
      leader = false
      const done = release
      release = null
      done?.()
    }
  }

  if (chan) {
    chan.onmessage = (e) => {
      const m = e.data as ChannelMessage | null
      if (!m || typeof m !== 'object' || stopped) return
      if (m.type === 'state?') { if (leader) post({ type: 'state', state }); return }
      if (m.type === 'notify') { if (leader) reconnect(); return }
      if (leader || !active) return // 在后台退出了的页面不处理：回来时会补拉
      if (m.type === 'state') { state = m.state; handlers.onState(m.state); return }
      handlers.onEvent(m)
    }
  }

  function activate(resync: boolean) {
    if (stopped || active) return
    active = true
    if (sharing) join(); else open()
    if (resync) handlers.onEvent({ type: 'resync' })
  }
  function deactivate() {
    if (!active) return
    active = false
    if (sharing) quit()
    else { close(); setState('offline') }
  }

  const visible = () => deps.doc.visibilityState !== 'hidden'
  const onVisibility = () => {
    if (idle !== null) { cancel(idle); idle = null }
    if (visible()) activate(true)
    else idle = later(() => { idle = null; deactivate() }, HIDDEN_GRACE_MS)
  }
  const onPageHide = () => deactivate()
  const onPageShow = (e: Event) => { if ((e as PageTransitionEvent).persisted && visible()) activate(true) }
  // 没法选主的浏览器：断开等重连时拿到焦点，马上连上并补拉
  const onFocus = () => {
    if (sharing || !active || es) return
    open()
    handlers.onEvent({ type: 'resync' })
  }
  // 刚开启 / 关掉提醒：主页面重连，让服务端知道；不是主页面就转告主页面
  const onNotify = () => {
    if (!active) return
    if (!sharing || leader) reconnect()
    else post({ type: 'notify' })
  }

  deps.doc.addEventListener('visibilitychange', onVisibility)
  deps.win.addEventListener('pagehide', onPageHide)
  deps.win.addEventListener('pageshow', onPageShow)
  deps.win.addEventListener('focus', onFocus)
  deps.win.addEventListener(deps.notifyEvent, onNotify)
  handlers.onState(state)
  // 页面藏着打开的（比如后台标签页）：先不连，等它露出来
  if (visible()) activate(false)

  return {
    get state() { return state },
    get leader() { return leader },
    get connected() { return es !== null },
    /** 这个页面是不是共用连接的模式（测试和排查用） */
    sharing,
    stop() {
      if (stopped) return
      deactivate()
      stopped = true
      if (idle !== null) { cancel(idle); idle = null }
      clearRetry()
      deps.doc.removeEventListener('visibilitychange', onVisibility)
      deps.win.removeEventListener('pagehide', onPageHide)
      deps.win.removeEventListener('pageshow', onPageShow)
      deps.win.removeEventListener('focus', onFocus)
      deps.win.removeEventListener(deps.notifyEvent, onNotify)
      try { chan?.close() } catch { /* 已经关了 */ }
    },
  }
}
