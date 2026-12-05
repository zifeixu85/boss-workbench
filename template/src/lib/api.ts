// 和本地服务通信。所有数据都走这里；文件或数据库变了，服务推送事件，页面自动重新取数。
import { QueryClient, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { NOTIFY_EVENT, notifyEnabled, showPopups, type PushedPopup } from './reminders'
import { startLiveLink, type LiveEvent, type LiveState } from './live-core'

export class ApiError extends Error {
  issues?: { path: string; message: string }[]
  constructor(message: string, issues?: { path: string; message: string }[]) {
    super(message)
    this.issues = issues
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  // 写操作一律按 JSON 发（服务端只收 JSON 写请求，防跨站表单）；删除这类没有正文的也带一个空对象，不然会被拒（415）
  const write = method !== 'GET'
  const res = await fetch(`/api${url}`, {
    method,
    headers: write ? { 'content-type': 'application/json' } : undefined,
    body: write ? JSON.stringify(body ?? {}) : undefined,
  })
  const json = await res.json().catch(() => ({ ok: false, error: `本地服务没有响应（${res.status}）` }))
  if (!json.ok) throw new ApiError(json.error ?? '出错了', json.issues)
  return json.data as T
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body: unknown) => request<T>('POST', url, body),
  patch: <T>(url: string, body: unknown) => request<T>('PATCH', url, body),
  put: <T>(url: string, body: unknown) => request<T>('PUT', url, body),
  del: <T>(url: string) => request<T>('DELETE', url),
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: 1 } },
})

export function useApi<T>(url: string | null, key?: QueryKey) {
  return useQuery<T>({ queryKey: key ?? [url], queryFn: () => api.get<T>(url!), enabled: url !== null })
}

/** 写操作：成功后提示并刷新全部数据（数据量小，整体刷新最省心） */
export function useWrite<TInput, TOut = unknown>(fn: (input: TInput) => Promise<TOut>, success?: string | ((out: TOut) => string)) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (out) => {
      qc.invalidateQueries()
      if (success) toast.success(typeof success === 'function' ? success(out) : success)
    },
    onError: (err) => toast.error(err.message),
  })
}

export type { LiveState } from './live-core'

/** 订阅本地服务推送：Codex 改了数据库或知识库，页面几乎立刻更新。
 *  浏览器对同一网站最多同时开 6 个连接：同一浏览器的工作台页面选一个连、别的经浏览器本地通道收（Codex 里藏起来的面板也不多占），
 *  切到后台超过半分钟或离开页面就交出连接，回来再连并补一次刷新。规则在 live-core.ts。 */
export function useLiveRefresh() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const nav = useRef(navigate) // 放进 ref：换页时不用重连推送
  useEffect(() => { nav.current = navigate }, [navigate])
  const [state, setState] = useState<LiveState>('connecting')
  useEffect(() => {
    const parse = (data: string) => { try { return JSON.parse(data || '{}') } catch { return {} } }
    const onEvent = (e: LiveEvent) => {
      if (e.type === 'resync') { qc.invalidateQueries(); return }
      if (e.type === 'change') {
        const msg = parse(e.data)
        if (msg.reason === 'hello') return
        qc.invalidateQueries()
        if (msg.reason === 'external') toast('Codex 刚更新了数据', { description: '页面已同步' })
        if (msg.reason === 'kb') toast('知识库文件有改动', { description: String(msg.file ?? '').split('/').pop() })
        return
      }
      // 提醒：新记下的刷新“提醒”页和角标；要弹的用浏览器通知弹（同一条几个页面只显示一次，靠 tag），点了打开对应页面、标已读
      const msg = parse(e.data) as { popups?: PushedPopup[] }
      qc.invalidateQueries()
      if (msg.popups?.length) showPopups(msg.popups, (link, ids) => {
        nav.current(link)
        request('POST', '/reminders/read', { ids }).then(() => qc.invalidateQueries()).catch(() => {})
      })
    }
    const link = startLiveLink({
      EventSource,
      BroadcastChannel: typeof BroadcastChannel === 'undefined' ? undefined : BroadcastChannel,
      locks: typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : undefined,
      win: window,
      doc: document,
      // 在这个浏览器点过“开启提醒”、也允许了通知：告诉服务端，到点的提醒推到这里用浏览器通知弹（server/live.ts）
      notify: notifyEnabled,
      notifyEvent: NOTIFY_EVENT,
    }, { onEvent, onState: setState })
    return () => link.stop()
  }, [qc])
  return state
}
