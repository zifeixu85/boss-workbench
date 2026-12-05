// 实时推送连接的规则（live-core.ts）：多个页面共用一条 /api/live、后台页面交出连接、不能选主时限时连接、提醒照常转给每个页面。
import test from 'node:test'
import assert from 'node:assert/strict'
import { FALLBACK_IDLE_MS, HIDDEN_GRACE_MS, RESYNC_AFTER_MS, startLiveLink, type LiveDeps, type LiveEvent, type LiveState } from './live-core.ts'

// ── 假的浏览器：一个“浏览器”里的连接、锁、本地通道、计时器都是同步的，好断言 ──

class Clock {
  t = 0
  timers = new Map<number, { at: number; fn: () => void }>()
  seq = 0
  setTimeout = (fn: () => void, ms: number) => { const id = ++this.seq; this.timers.set(id, { at: this.t + ms, fn }); return id }
  clearTimeout = (id: unknown) => { this.timers.delete(id as number) }
  advance(ms: number) {
    const end = this.t + ms
    for (;;) {
      const next = [...this.timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      this.timers.delete(next[0])
      this.t = next[1].at
      next[1].fn()
    }
    this.t = end
  }
}

class Browser {
  clock = new Clock()
  sources: FakeSource[] = []
  channels = new Set<FakeChannel>()
  holder: { release: () => void } | null = null
  queue: { cb: () => Promise<void>; signal?: AbortSignal; resolve: () => void }[] = []

  get open() { return this.sources.filter((s) => s.readyState !== 2) }

  locks = {
    request: (_name: string, options: { signal?: AbortSignal }, cb: () => Promise<void>) => new Promise<unknown>((resolve, reject) => {
      const entry = { cb, signal: options.signal, resolve: () => resolve(undefined) }
      options.signal?.addEventListener('abort', () => {
        const i = this.queue.indexOf(entry)
        if (i >= 0) { this.queue.splice(i, 1); reject(new Error('AbortError')) }
      })
      this.queue.push(entry)
      this.grant()
    }),
  }
  grant() {
    if (this.holder || !this.queue.length) return
    const entry = this.queue.shift()!
    let released = false
    const release = () => {
      if (released) return
      released = true
      this.holder = null
      entry.resolve()
      this.grant()
    }
    this.holder = { release }
    void entry.cb().then(release)
  }

  page(opts: { shared?: boolean; notify?: () => boolean; hidden?: boolean } = {}) {
    const win = new EventTarget()
    const doc = Object.assign(new EventTarget(), { visibilityState: opts.hidden ? 'hidden' : 'visible', focused: true, hasFocus() { return this.focused } })
    const events: LiveEvent[] = []
    const states: LiveState[] = []
    const shared = opts.shared ?? true
    const sources = this.sources
    const channels = this.channels
    class Source extends FakeSource { constructor(url: string) { super(url); sources.push(this) } }
    class Channel extends FakeChannel { constructor(name: string) { super(name, channels) } }
    const deps: LiveDeps = {
      EventSource: Source,
      BroadcastChannel: shared ? Channel : undefined,
      locks: shared ? this.locks : undefined,
      win, doc,
      notify: opts.notify ?? (() => false),
      notifyEvent: 'wb-notify-change',
      now: () => this.clock.t,
      setTimeout: this.clock.setTimeout,
      clearTimeout: this.clock.clearTimeout,
    }
    const link = startLiveLink(deps, { onEvent: (e) => events.push(e), onState: (s) => states.push(s) })
    return {
      link, events, states, win, doc,
      hide() { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')) },
      show() { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')) },
      close() { link.stop() },
    }
  }
}

class FakeSource {
  readyState = 0
  onopen: ((e: Event) => void) | null = null
  onerror: ((e: Event) => void) | null = null
  listeners = new Map<string, ((e: { data?: unknown }) => void)[]>()
  url: string
  constructor(url: string) { this.url = url }
  addEventListener(type: string, fn: (e: { data?: unknown }) => void) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]) }
  close() { this.readyState = 2 }
  /** 服务端：连上 */
  accept() { this.readyState = 1; this.onopen?.(new Event('open')) }
  /** 服务端：推一条 */
  emit(type: string, data = '{}') { for (const fn of this.listeners.get(type) ?? []) fn({ data }) }
}

class FakeChannel {
  onmessage: ((e: MessageEvent) => void) | null = null
  name: string
  all: Set<FakeChannel>
  constructor(name: string, all: Set<FakeChannel>) { this.name = name; this.all = all; all.add(this) }
  postMessage(data: unknown) {
    const copy = structuredClone(data)
    for (const c of this.all) if (c !== this && c.name === this.name) c.onmessage?.(new MessageEvent('message', { data: copy }))
  }
  close() { this.all.delete(this) }
}

/** 等锁的 Promise 回调跑完 */
const flush = () => new Promise((r) => setImmediate(r))

// ── 测试 ──

test('八个页面同一浏览器只占一条 /api/live，事件转给每个页面', async () => {
  const b = new Browser()
  const pages = Array.from({ length: 8 }, () => b.page())
  await flush()
  assert.equal(b.open.length, 1)
  assert.equal(pages.filter((p) => p.link.leader).length, 1)
  assert.match(b.open[0].url, /^\/api\/live\?v=2$/)
  b.open[0].accept()
  b.open[0].emit('change', JSON.stringify({ reason: 'external' }))
  for (const p of pages) {
    assert.deepEqual(p.events.filter((e) => e.type === 'change').length, 1)
    assert.equal(p.states.at(-1), 'live')
  }
})

test('提醒事件也转给每个页面（浏览器通知靠 tag 只显示一次），notify=on 由连着的那条带上', async () => {
  const b = new Browser()
  const a = b.page({ notify: () => true })
  const c = b.page({ notify: () => true })
  await flush()
  assert.match(b.open[0].url, /notify=on/)
  b.open[0].accept()
  b.open[0].emit('reminder', JSON.stringify({ popups: [{ title: 't', body: '', link: null, ids: [1] }] }))
  assert.equal(a.events.filter((e) => e.type === 'reminder').length, 1)
  assert.equal(c.events.filter((e) => e.type === 'reminder').length, 1)
})

test('主页面关了：下一个页面接手连接，连上后大家补拉一次', async () => {
  const b = new Browser()
  const first = b.page()
  const second = b.page()
  await flush()
  b.open[0].accept()
  b.clock.advance(RESYNC_AFTER_MS + 1000)
  first.close()
  await flush()
  assert.equal(b.open.length, 1)
  assert.ok(second.link.leader)
  b.open[0].accept()
  assert.ok(second.events.some((e) => e.type === 'resync'))
})

test('切到后台满半分钟交出连接；没有前台页面时一条都不占；回来再连并补拉', async () => {
  const b = new Browser()
  const p = b.page()
  await flush()
  b.open[0].accept()
  p.hide()
  b.clock.advance(HIDDEN_GRACE_MS - 1)
  assert.equal(b.open.length, 1, '半分钟内来回切不打扰')
  b.clock.advance(1)
  await flush()
  assert.equal(b.open.length, 0)
  assert.equal(b.holder, null)
  p.show()
  await flush()
  assert.equal(b.open.length, 1)
  assert.ok(p.events.some((e) => e.type === 'resync'))
})

test('后台页面交出主页面后，前台页面接手', async () => {
  const b = new Browser()
  const back = b.page()
  const front = b.page()
  await flush()
  assert.ok(back.link.leader)
  back.hide()
  b.clock.advance(HIDDEN_GRACE_MS)
  await flush()
  assert.ok(front.link.leader)
  assert.equal(b.open.length, 1)
})

test('藏着打开的页面先不连，露出来才排队', async () => {
  const b = new Browser()
  const p = b.page({ hidden: true })
  await flush()
  assert.equal(b.open.length, 0)
  p.show()
  await flush()
  assert.equal(b.open.length, 1)
})

test('非主页面开启提醒：转告主页面重连，让服务端知道', async () => {
  const b = new Browser()
  let on = false
  b.page({ notify: () => on })
  const other = b.page({ notify: () => on })
  await flush()
  assert.doesNotMatch(b.open[0].url, /notify=on/)
  on = true
  other.win.dispatchEvent(new Event('wb-notify-change'))
  assert.equal(b.open.length, 1)
  assert.match(b.open[0].url, /notify=on/)
})

test('不能选主的浏览器：每页自己连、带 ttl；没焦点时到点断开后等一阵再连，拿到焦点马上连', async () => {
  const b = new Browser()
  const p = b.page({ shared: false })
  assert.equal(p.link.sharing, false)
  assert.equal(b.open.length, 1)
  assert.match(b.open[0].url, /ttl=30/)
  b.open[0].accept()
  p.doc.focused = false
  b.open[0].emit('bye')
  assert.equal(b.open.length, 0, '藏起来的面板不长期占着名额')
  b.clock.advance(FALLBACK_IDLE_MS - 1)
  assert.equal(b.open.length, 0)
  p.doc.focused = true
  p.win.dispatchEvent(new Event('focus'))
  assert.equal(b.open.length, 1)
  assert.ok(p.events.some((e) => e.type === 'resync'))
  // 有焦点时到点断开马上重连
  b.open[0].accept()
  b.open[0].emit('bye')
  b.clock.advance(0)
  assert.equal(b.open.length, 1)
})

test('连接被关死（服务重启）5 秒后重连；停掉以后不留连接', async () => {
  const b = new Browser()
  const p = b.page()
  await flush()
  const s = b.open[0]
  s.readyState = 2
  s.onerror?.(new Event('error'))
  assert.equal(p.states.at(-1), 'offline')
  b.clock.advance(5000)
  assert.equal(b.open.length, 1)
  p.close()
  await flush()
  assert.equal(b.open.length, 0)
  assert.equal(b.holder, null)
  assert.equal(b.clock.timers.size, 0)
})
