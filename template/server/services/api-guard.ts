// /api 写请求（不是 GET 的）要过的两道关，server/index.ts 的全局中间件用：
//   1. 带了 Origin 的，必须是本机地址（挡别的网站跨站写入）
//   2. 请求体必须是 JSON（Content-Type: application/json）
// 内测反馈（Windows 10，0.9.1/0.9.2）：DELETE /api/events/:id 空包、不带 Content-Type 回 415。
// DELETE 不是“简单请求”，别的网站发不出来（浏览器会先预检，本机服务不答应），所以没有请求体的 DELETE 不要求 JSON 头；
// 有请求体又不是 JSON 的照样拒。POST、PUT、PATCH 照旧要 JSON（空包也不放行）。
export type Rejection = { status: 403 | 415; error: string }

/** 有没有请求体：分块传的算有；Content-Length 没写或写 0 算没有 */
function hasBody(header: (name: string) => string | undefined): boolean {
  if (header('transfer-encoding')) return true
  const n = Number(header('content-length') ?? 0)
  return Number.isFinite(n) && n > 0
}

/** 这个请求要不要拦：要拦返回状态码和一句人话，放行返回 null。host 的检查在 index.ts（GET 也要查） */
export function writeRejection(method: string, header: (name: string) => string | undefined, isLocal: (hostPort: string) => boolean): Rejection | null {
  if (method === 'GET') return null
  const origin = header('origin')
  if (origin && !isLocal(origin.replace(/^https?:\/\//, ''))) return { status: 403, error: '来源不被允许' }
  if ((header('content-type') ?? '').includes('application/json')) return null
  if (method === 'DELETE' && !hasBody(header)) return null
  return { status: 415, error: '请用 JSON 提交' }
}
