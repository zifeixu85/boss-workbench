// 网页成果使用独立的本机源。该地址上的所有请求都在进入工作台 API 和前端路由之前分流。
import type { MiddlewareHandler } from 'hono'

export const artifactOrigin = new URL('http://artifacts.localhost:' + (process.env.PORT || 4517)).origin
const artifactHost = new URL(artifactOrigin).host

export function artifactHostRoutes(read: (request: Request) => Promise<Response>): MiddlewareHandler {
  return async (c, next) => {
    const url = new URL(c.req.url)
    if (url.host !== artifactHost) return next()
    if (c.req.method !== 'GET' || !url.pathname.startsWith('/api/m/pa/artifacts/')) return c.notFound()
    return read(c.req.raw)
  }
}
