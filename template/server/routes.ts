import { automationList, registerAutomation, recordAutomation } from './jobs/registry.ts'
// /api 下的接口。统一返回 { ok, data } 或 { ok:false, error }
// 公共接口写在这里；3 个业务模块各自的接口在 modules/<模块>/routes.ts，挂在 /api/crm、/api/biz、/api/data 下；装进来的模块的接口挂在 /api/m/<模块编号>/ 下（index.ts）。
import { unifiedObject } from './services/object-detail.ts'
import { Hono } from 'hono'
import * as clients from './services/clients.ts'
import * as schedule from './services/schedule.ts'
import * as projects from './services/projects.ts'
import * as money from './services/money.ts'
import * as kb from './services/kb.ts'
import * as home from './services/today.ts'
import * as modules from './services/modules.ts'
import { crmRoutes } from './modules/crm/routes.ts'
import { bizRoutes } from './modules/biz/routes.ts'
import { dataRoutes } from './modules/data/routes.ts'
import { reminderRoutes } from './reminders/routes.ts'
import * as assistant from './assistant/service.ts'
import { saveAttachment } from './assistant/attachments.ts'
import { revertChange } from './services/revert.ts'
import { readFileSync as readFileForRoute } from 'node:fs'
import { calendarRoutes } from './calendar/routes.ts'
import { maybeSync } from './calendar/service.ts'
import { APP_DIR, DB_PATH } from './db.ts'

const WEB = '网页' as const
export const routes = new Hono()
const ok = <T>(data: T) => ({ ok: true as const, data })
const body = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}))

// 日历同步（2026-10-27）：打开今日、日程页时，离上次同步超过 2 分钟就在后台再同步一次（不等结果，同步完推送刷新）
routes.use('/overview', async (_c, next) => { maybeSync(); await next() })
routes.use('/events', async (c, next) => { if (c.req.method === 'GET') maybeSync(); await next() })
routes.get('/overview', (c) => c.json(ok(home.overview())))
routes.get('/follow', (c) => c.json(ok(home.followUps())))
routes.get('/changes', (c) => c.json(ok(home.recentChanges(50))))
routes.get('/search', (c) => c.json(ok(home.search(c.req.query('q') ?? ''))))
routes.get('/settings', (c) => c.json(ok(home.getSettings())))
// 这是哪一个工作台（2026-11-12）：Codex 插件打开页面前核对端口上开着的是不是自己这一个（server/assistant/launch.ts）
routes.get('/instance', (c) => c.json(ok({ app: APP_DIR, db: DB_PATH })))
// AI 助手（2026-10-15）：每页右边的对话栏，后台调本机 Codex（assistant/runner.ts）
routes.get('/assistant/status', async (c) => c.json(ok(await assistant.status(c.req.query('refresh') === '1'))))
routes.get('/assistant/messages', (c) => { const t = c.req.query('thread'); return c.json(ok(assistant.messages(t === undefined ? undefined : t || null))) })
// 对话（历史）：列、改名、归档 / 找回（2026-11-26 照 A梦 自用工作台的对话框）
routes.get('/assistant/personas', (c) => c.json(ok(assistant.personas())))
// 对话栏的模型选择（2026-12-08）：他 Codex 能用的模型和默认的那个；选了只影响这个对话，不改他的设置
routes.get('/assistant/models', async (c) => c.json(ok(await assistant.models(c.req.query('refresh') === '1'))))
routes.get('/assistant/threads', (c) => c.json(ok(assistant.threads({ archived: c.req.query('archived') === '1' }))))
routes.patch('/assistant/threads/:id', async (c) => c.json(ok(assistant.updateThread(c.req.param('id'), await body(c) as { title?: unknown; archived?: unknown }))))
routes.post('/assistant/ask', async (c) => c.json(ok(await assistant.ask(await body(c) as { text?: unknown; thread?: unknown; attachments?: unknown; persona?: unknown; model?: unknown }))))
routes.post('/assistant/stop', (c) => c.json(ok(assistant.stop())))
// 回答里生成的图：按消息编号和第几步取（只给这条回答里记下的图，不认网页传来的路径）
routes.get('/assistant/images/:msg/:step', (c) => {
  const path = assistant.assistantImage(c.req.param('msg'), Number(c.req.param('step')))
  const ext = path.split('.').pop()!.toLowerCase()
  const type = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/png'
  return new Response(readFileForRoute(path), { headers: { 'content-type': type, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } })
})
// 附件：粘贴的截图、拖进来的文件（base64），存在数据库旁边的 对话附件/
routes.post('/assistant/attachments', async (c) => c.json(ok(saveAttachment(await body(c) as { name?: unknown; data?: unknown }))))
// 撤回一条改动（结果卡上的“撤回”）
routes.post('/changes/:id/revert', (c) => c.json(ok(revertChange(Number(c.req.param('id')), '网页'))))
// 常驻对话里 Codex 问“是否允许”：网页点了允许 / 这次对话都允许 / 不允许
routes.post('/assistant/approve', async (c) => c.json(ok(assistant.approve(await body(c) as { key?: unknown; choice?: unknown }))))
routes.delete('/assistant/messages', (c) => c.json(ok(assistant.clear())))
routes.patch('/settings', async (c) => c.json(ok(home.saveSettings(await body(c), WEB))))
// 模块开关（shared/modules.ts）：GET 看每个模块开没开；PATCH { on: [...], off: [...] } 打开 / 收起，或 { set: [...] | 'all' } 整组设
routes.get('/modules', (c) => c.json(ok(modules.list())))
routes.patch('/modules', async (c) => {
  const b = (await body(c)) as { on?: unknown; off?: unknown; set?: unknown }
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  if (b.set !== undefined) return c.json(ok(modules.setModules(b.set === 'all' ? 'all' : ids(b.set), WEB)))
  return c.json(ok(modules.toggleModules(ids(b.on), ids(b.off), WEB)))
})

routes.get('/clients', (c) => c.json(ok(clients.listClients())))
routes.post('/clients', async (c) => c.json(ok(clients.createClient(await body(c), WEB))))
routes.get('/clients/:id', (c) => c.json(ok(clients.clientDetail(c.req.param('id')))))
routes.patch('/clients/:id', async (c) => c.json(ok(clients.updateClient(c.req.param('id'), await body(c), WEB))))
routes.post('/interactions', async (c) => c.json(ok(clients.logInteraction(await body(c), WEB))))
routes.get('/deals', (c) => c.json(ok(clients.listDeals())))
routes.post('/deals', async (c) => c.json(ok(clients.createDeal(await body(c), WEB))))
routes.patch('/deals/:id', async (c) => c.json(ok(clients.updateDeal(c.req.param('id'), await body(c), WEB))))

routes.get('/events', (c) => c.json(ok(schedule.listEvents(c.req.query('from'), c.req.query('to')))))
routes.post('/events', async (c) => c.json(ok(schedule.createEvent(await body(c), WEB))))
routes.get('/events/:id', (c) => c.json(ok(schedule.getEvent(c.req.param('id')))))
routes.patch('/events/:id', async (c) => c.json(ok(schedule.updateEvent(c.req.param('id'), await body(c), WEB))))
routes.delete('/events/:id', (c) => c.json(ok(schedule.deleteEvent(c.req.param('id'), WEB))))

routes.get('/todos', (c) => c.json(ok(schedule.listTodos({ open: c.req.query('open') === '1' }))))
routes.get('/todos/:id', (c) => c.json(ok(schedule.getTodo(c.req.param('id')))))
routes.post('/todos', async (c) => c.json(ok(schedule.createTodo(await body(c), WEB))))
routes.patch('/todos/:id', async (c) => c.json(ok(schedule.updateTodo(c.req.param('id'), await body(c), WEB))))
routes.delete('/todos/:id', (c) => c.json(ok(schedule.deleteTodo(c.req.param('id'), WEB))))

routes.get('/objects/detail', (c) => c.json(ok(unifiedObject({ path: c.req.query('path'), kind: c.req.query('kind') as 'project' | 'client', id: c.req.query('id') }))))

routes.get('/projects', (c) => c.json(ok(projects.listProjects())))
routes.post('/projects', async (c) => c.json(ok(projects.createProject(await body(c), WEB))))
routes.get('/projects/:id', (c) => c.json(ok(projects.getProject(c.req.param('id')))))
routes.patch('/projects/:id', async (c) => c.json(ok(projects.updateProject(c.req.param('id'), await body(c), WEB))))
routes.patch('/milestones/:id', async (c) => c.json(ok(projects.updateMilestone(c.req.param('id'), await body(c), WEB))))

routes.get('/cash', (c) => c.json(ok(money.cashSummary())))
routes.get('/receivables', (c) => c.json(ok(money.listReceivables())))
routes.post('/receivables', async (c) => c.json(ok(money.createReceivable(await body(c), WEB))))
routes.post('/collect', async (c) => c.json(ok(money.collect(await body(c), WEB))))
routes.get('/ledger', (c) => c.json(ok(money.listLedger(c.req.query('month')))))
routes.post('/ledger', async (c) => c.json(ok(money.addLedger(await body(c), WEB))))

routes.get('/kb/tree', (c) => c.json(ok(kb.kbTree())))
routes.get('/kb/file', (c) => c.json(ok(kb.readKb(c.req.query('path') ?? ''))))
routes.get('/kb/recent', (c) => c.json(ok(kb.recentKb())))
routes.get('/kb/profile', (c) => c.json(ok(kb.profileDocs()))) // 设置页“我的资料”：知识库里关于你的几份

routes.get('/inbox', (c) => c.json(ok(home.listInbox())))
routes.post('/inbox', async (c) => c.json(ok(home.addInbox(await body(c), WEB))))
routes.post('/inbox/:id/done', async (c) => c.json(ok(home.doneInbox(c.req.param('id'), String((await body(c) as { result?: string }).result ?? '已处理'), WEB))))

// 业务模块（各自的文件夹，见 README“后续模块开发者须知”）
routes.route('/crm', crmRoutes)
routes.route('/biz', bizRoutes)
routes.route('/data', dataRoutes)
routes.route('/reminders', reminderRoutes) // 提醒（公共，2026-10-12）
routes.route('/calendar', calendarRoutes) // 日历来源与同步（公共，2026-10-27）

routes.get('/automations', async (c) => c.json(ok(await automationList())))
routes.post('/automations/register', async (c) => c.json(ok(registerAutomation(await body(c), WEB))))
routes.post('/automations/:id/runs', async (c) => c.json(ok(recordAutomation(c.req.param('id'), await body(c), WEB))))
