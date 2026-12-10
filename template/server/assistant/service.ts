// 页面里的 AI 助手（默认关，设置里能打开）的对话和调度：一次只跑一轮；网页每 1.5 秒取一次进度（跑完以后，Codex 写的东西由实时刷新带到各页面）
// 两种方式（设置 assistant_engine）：simple 一问一答（每问一次跑一次 codex exec，隔离）；codex 常驻对话（内嵌 Codex 模块的引擎：和他在 Codex 里开对话一样，
// 用他自己的插件、技能、规矩，权限照他 Codex 的设置，要问“是否允许”时网页上弹出来）。常驻对话起不来、握手不通，降级成一问一答并说明（不按版本号拦）。
// 2026-11-26 照 A梦 自用工作台的对话框改：能开好几个对话（assistant_threads），在历史里切换、改名；常驻对话的每个对话对应他 Codex 里的一个对话。
import { all, get, run, uid, nowIso } from '../db.ts'
import { BadRequest, NotFound } from '../services/common.ts'
import { getSettings } from '../services/today.ts'
import { today } from '../services/common.ts'
import { buildPrompt, codexInfo, runAssistant, type PageContext, type Progress, type RunHandle } from './runner.ts'
import type { AssistantApproval as Approval, AssistantHost, AssistantModel, AssistantPersona } from '../module-types.ts'
import { moduleHooks } from '../module-hooks.ts'
import { APP_DIR, DB_PATH, ROOT } from '../db.ts'
import { describePage, openObject } from './page-context.ts'
import { resolveAttachments } from './attachments.ts'
import { changeCards, lastChangeId } from '../services/revert.ts'
import { existsSync } from 'node:fs'
import { extname } from 'node:path'

type Row = { id: string; thread_id: string | null; role: 'user' | 'assistant'; text: string; status: string; error: string | null; steps_json: string | null; page_title: string | null; page_path: string | null; page_selection: string | null; created_at: string; finished_at: string | null; change_from: number | null; change_to: number | null; attachments_json: string | null }
type ThreadRow = { id: string; title: string; codex_thread_id: string | null; archived: number; created_at: string; updated_at: string; persona: string | null }
const shape = (r: Row) => {
  const steps = (r.steps_json ? JSON.parse(r.steps_json) : []) as { image?: string }[]
  return {
    ...r, steps, steps_json: undefined, attachments_json: undefined,
    attachments: r.attachments_json ? JSON.parse(r.attachments_json) : [],
    // 生成的图：网页按编号取（/assistant/images/<消息>/<第几张>），不把本机路径给网页
    images: steps.flatMap((s, i) => (s.image ? [{ step: i, url: `/api/assistant/images/${r.id}/${i}`, name: s.image.split('/').pop() }] : [])),
    // 结果卡：这一轮 AI 写进工作台的（打开、撤回）
    cards: r.role === 'assistant' && r.change_from !== null ? changeCards(r.change_from, r.change_to) : [],
  }
}

let current: { id: string; thread: string; handle: RunHandle } | null = null
let host: AssistantHost | null = null
/** 有没有装了给常驻对话引擎的模块（内嵌 Codex）；没装就只有一问一答，设置里也不出这个开关 */
const hostMaker = () => moduleHooks().find((x) => x.hooks.assistantHost)?.hooks.assistantHost ?? null
/** 常驻对话这一轮在等他点的审批（只在内存里：工作台重启了，Codex 那边这一轮也就断了） */
let waiting: Approval[] = []
/** 常驻对话上一次没起来的原因（只在内存里）：设置页照实说，下一次起来了就清掉。2026-12-10 起不按版本号拦，先试再退回一问一答 */
let hostNote: { at: string; why: string } | null = null
// 装了内嵌 Codex 就默认常驻对话（设置里能换回一问一答）；没装一律一问一答
const engineOf = () => (hostMaker() && get<{ value: string }>("SELECT value FROM settings WHERE key = 'assistant_engine'")?.value !== 'simple' ? 'codex' : 'simple')
/** 给常驻对话的话：它在哪个工作台里（一台电脑上可能有好几个工作台，Codex 里也可能接着别的工作台的工具），用哪条命令读写这一个 */
const instructions = () => [
  '你在老板工作台网页右边的对话栏里被调用，和他在 Codex 里开对话是同一回事：照他的规矩、技能、插件做事。',
  '每条消息前面带着他当时在看的工作台页面（哪一页、打开的是哪个对象、选中的文字），“这个”“这里”指的就是它。',
  `这个工作台：程序在 ${APP_DIR}，数据库 ${DB_PATH}，知识库 ${ROOT}。读写这个工作台里的东西，在程序文件夹里用 WORKBENCH_ROOT="${ROOT}" WORKBENCH_DB="${DB_PATH}" node server/cli.ts <命令>（先 capabilities 看有哪些命令），或者用指向这个程序的工作台插件；名字不同、指向别的工作台的工具不是这一个，不要拿来读写。写完网页会自己刷新。`,
  '用中文，先说结论。',
].join('\n')

let starting: { cancelled: boolean } | null = null

export async function status(force = false) {
  const { info } = await codexInfo(force)
  const s = get<{ value: string }>("SELECT value FROM settings WHERE key = 'assistant_on'")?.value
  // 默认关（2026-11-12）：日常用法是在 Codex 里说、工作台开在右侧面板（Codex 插件）；页面里的对话栏要用再到设置里打开
  return { ready: info.ready, version: info.version, detail: info.detail, fix: info.fix, on: s === '1', running: current?.id ?? null, running_thread: current?.thread ?? null, engine: engineOf(), persistent: !!hostMaker(), host_note: hostNote }
}

// ───────────────────────────── 模型（2026-12-08）

/** 常驻对话的引擎：起过就用同一个；正在起的也等同一个（两处同时要，不会起两个） */
let hostStarting: Promise<AssistantHost> | null = null
async function makeHost(): Promise<AssistantHost> {
  const { info } = await codexInfo()
  if (!info.bin) throw new Error('没找到 Codex 的命令')
  const make = hostMaker()
  if (!make) throw new Error('没装内嵌 Codex')
  return make({ bin: info.bin, cwd: ROOT, instructions: instructions() })
}
function hostNow(): Promise<AssistantHost> {
  if (host) return Promise.resolve(host)
  hostStarting ??= makeHost().then((h) => { host = h; return h }).finally(() => { hostStarting = null })
  return hostStarting
}

type Models = { list: AssistantModel[]; current: string | null; note?: string }
let modelCache: { at: number; engine: string; data: Models } | null = null
/** 对话栏的模型选择：他 Codex 能用的模型 + 默认的那个。只读，不改他的 config.toml。
 *  列表靠内嵌 Codex 模块问 Codex 要（model/list）；没装那个模块就不出选择。
 *  常驻对话：用常驻的那个引擎问，默认 = 他 config.toml 里的模型；
 *  一问一答（不读他的设置）：单独起一个只为列清单的引擎，问完就关，默认 = Codex 目录里标的默认。缓存 5 分钟 */
export async function models(force = false): Promise<Models> {
  const engine = engineOf()
  if (!force && modelCache && modelCache.engine === engine && Date.now() - modelCache.at < 300000) return modelCache.data
  if (!hostMaker()) return { list: [], current: null, note: '没装内嵌 Codex，用 Codex 的默认模型' }
  let data: Models
  try {
    if (engine === 'codex') {
      const h = await hostNow()
      if (!h.models) return { list: [], current: null, note: '内嵌 Codex 版本太老，没有模型选择' }
      const r = await h.models()
      data = { list: r.list, current: r.current }
    } else {
      const probe = await makeHost()
      try {
        if (!probe.models) return { list: [], current: null, note: '内嵌 Codex 版本太老，没有模型选择' }
        const r = await probe.models()
        data = { list: r.list, current: r.list.find((m) => m.isDefault)?.id ?? null }
      } finally { probe.close() }
    }
  } catch (e) { return { list: [], current: null, note: `读不到模型清单：${(e as Error).message}` } }
  modelCache = { at: Date.now(), engine, data }
  return data
}

/** 网页传来的模型（只有他在对话栏里选过才传）：只认 Codex 列出来的；空 = 用默认。
 *  清单这会儿读不到（Codex 刚升级、一时连不上）就用默认，不拦着他发 */
async function pickModel(raw: unknown): Promise<string | undefined> {
  const id = raw === undefined || raw === null ? '' : String(raw).trim()
  if (!id) return undefined
  const first = await models()
  if (first.list.some((m) => m.id === id)) return id
  const again = await models(true)
  if (again.list.some((m) => m.id === id)) return id
  if (!again.list.length) return undefined
  throw new BadRequest('没有这个模型（可能 Codex 刚更新了清单），重新选一下')
}

// ───────────────────────────── 对话（历史）

/** 历史里的对话：标题、最后一句、在不在答；按最后动的时间从新到旧 */
export function threads(o: { archived?: boolean } = {}) {
  const rows = all<ThreadRow>('SELECT * FROM assistant_threads WHERE archived = :a ORDER BY updated_at DESC LIMIT 200', { a: o.archived ? 1 : 0 })
  return rows.map((t) => {
    const last = get<{ text: string }>("SELECT text FROM assistant_messages WHERE thread_id = :id AND text <> '' ORDER BY created_at DESC, rowid DESC LIMIT 1", { id: t.id })
    return { id: t.id, title: t.title, archived: !!t.archived, created_at: t.created_at, updated_at: t.updated_at, last: (last?.text ?? '').replace(/\s+/g, ' ').slice(0, 80), running: current?.thread === t.id, codex: !!t.codex_thread_id, persona: t.persona }
  })
}

const threadRow = (id: string) => get<ThreadRow>('SELECT * FROM assistant_threads WHERE id = :id', { id })

/** 新开一个对话（还没说话前不进历史：第一句发出去才建） */
function createThread(firstText: string) {
  const id = uid('at')
  const at = nowIso()
  const title = firstText.replace(/\s+/g, ' ').trim().slice(0, 24) || '新对话'
  run('INSERT INTO assistant_threads (id, title, created_at, updated_at) VALUES (:id, :title, :at, :at)', { id, title, at })
  return id
}

/** 改名、归档、找回 */
export function updateThread(id: string, input: { title?: unknown; archived?: unknown }) {
  if (!threadRow(id)) throw new NotFound('没有这个对话')
  if (input.title !== undefined) {
    const title = String(input.title).replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!title) throw new BadRequest('对话名不能是空的')
    run('UPDATE assistant_threads SET title = :title WHERE id = :id', { id, title })
  }
  if (input.archived !== undefined) {
    if (input.archived && current?.thread === id) throw new BadRequest('这个对话还在答，等它答完再归档')
    run('UPDATE assistant_threads SET archived = :a WHERE id = :id', { id, a: input.archived ? 1 : 0 })
  }
  return threads().find((t) => t.id === id) ?? threads({ archived: true }).find((t) => t.id === id)
}

/** 一个对话里的消息（没给对话：最近的那个对话）；在等他点的“是否允许”挂在正在答的那一条上 */
export function messages(threadId?: string | null, limit = 80) {
  const id = threadId === undefined ? get<{ id: string }>('SELECT id FROM assistant_threads WHERE archived = 0 ORDER BY updated_at DESC LIMIT 1')?.id ?? null : threadId
  if (!id) return []
  const rows = all<Row & { seq?: number }>('SELECT * FROM (SELECT *, rowid AS seq FROM assistant_messages WHERE thread_id = :t ORDER BY created_at DESC, rowid DESC LIMIT :n) ORDER BY created_at, seq', { t: id, n: limit })
  return rows.map(({ seq: _seq, ...r }) => ({ ...shape(r), ...(current?.id === r.id && waiting.length ? { approvals: waiting } : {}) }))
}

/** 老接口：清掉记录 = 正在跑的先停；之后的一句开新对话（旧对话留在历史里） */
export function clear() {
  if (starting) starting.cancelled = true
  current?.handle.cancel()
  return { cleared: true }
}

// ───────────────────────────── 叫哪位助理（约定 11.11）

/** 对话栏里能叫的助理：装了的模块给（个人助理模块给知识库里的助理）；没有就是空的，对话栏不出这个选择 */
export function personas(): AssistantPersona[] {
  const out: AssistantPersona[] = []
  for (const h of moduleHooks()) {
    try { for (const p of h.hooks.assistantPersonas?.() ?? []) if (p?.key && p.name && !out.some((x) => x.key === p.key)) out.push(p) } catch { /* 这个模块读不出来就当没有 */ }
  }
  return out
}

/** 选了某位助理：句首加“叫<名字>，”（他自己已经这么写了就不重复） */
export function callLead(p: AssistantPersona | null, text: string): string {
  if (!p) return ''
  const call = (p.call || `叫${p.name}`).replace(/[，,。\s]+$/, '')
  return text.startsWith(call) ? '' : `${call}，`
}

// ───────────────────────────── 说一句

export async function ask(input: { text?: unknown; page?: PageContext; thread?: unknown; attachments?: unknown; persona?: unknown; model?: unknown }) {
  const typed = String(input.text ?? '').trim()
  if (!typed) throw new BadRequest('要写想让 AI 做什么')
  if (typed.length > 4000) throw new BadRequest('一次说得太长了，拆成几次说')
  if (current || starting) throw new BadRequest('上一个问题还在答，等它答完或者先点“停止”')
  const asked = input.thread ? String(input.thread) : null
  if (asked && !threadRow(asked)) throw new NotFound('这个对话不在了，开一个新对话再说')
  // 叫哪位助理：只认模块给的编号；空串 = 不指定（默认总协调的那位）
  const personaKey = input.persona === undefined ? undefined : String(input.persona ?? '')
  const persona = personaKey ? personas().find((p) => p.key === personaKey) ?? null : null
  if (personaKey && !persona) throw new BadRequest('没有这位助理（可能刚改了名），重新选一下')
  const text = `${callLead(persona, typed)}${typed}`
  const attempt = { cancelled: false }
  starting = attempt
  try {
  // 核对模型要等一下：放在占住“正在开始”之后，免得两句同时进来都过了上面那道检查
  const model = await pickModel(input.model)
  const st = await status()
  if (attempt.cancelled) throw new BadRequest('这一轮已停止')
  if (!st.on) throw new BadRequest('AI 助手关着：到“设置 → AI 助手”打开')
  if (!st.ready) throw new BadRequest(`${st.detail}。${st.fix ?? ''}`)
  const thread = asked ?? createThread(typed)
  const history = all<{ role: 'user' | 'assistant'; text: string }>("SELECT role, text FROM assistant_messages WHERE thread_id = :t AND status = 'done' ORDER BY created_at DESC, rowid DESC LIMIT 10", { t: thread }).reverse()
  const at = nowIso()
  const pg = input.page as (PageContext & { selection?: unknown }) | undefined
  const page = pg && typeof pg === 'object' ? { title: String(pg.title ?? '').slice(0, 80), path: String(pg.path ?? '').slice(0, 200), text: String(pg.text ?? ''), selection: String(pg.selection ?? '').slice(0, 2000) } : undefined
  const att = resolveAttachments(input.attachments)
  const uidUser = uid('am'), uidBot = uid('am')
  // 本页胶囊显示的是“打开的对象”（认得出就用对象名，认不出用页面标题）
  const shown = page?.path ? (openObject(page.path).replace(/（.*$/, '').replace(/^“我关注的”对象 · /, '') || page.title) : null
  run('INSERT INTO assistant_messages (id, thread_id, role, text, status, page_title, page_path, page_selection, attachments_json, created_at, finished_at) VALUES (:id, :t, \'user\', :text, \'done\', :pt, :pp, :ps, :aj, :at, :at)',
    { id: uidUser, t: thread, text, pt: shown, pp: page?.path ?? null, ps: page?.selection || null, aj: att.items.length ? JSON.stringify(att.items.map(({ path: _p, ...a }) => a)) : null, at })
  // 这一轮开始时改动记录到哪了：答完以后，这之后 AI 写的就是这一轮的结果
  run('INSERT INTO assistant_messages (id, thread_id, role, text, status, change_from, created_at) VALUES (:id, :t, \'assistant\', \'\', \'running\', :cf, :at)', { id: uidBot, t: thread, cf: lastChangeId(), at: nowIso() })
  run('UPDATE assistant_threads SET updated_at = :at, archived = 0 WHERE id = :id', { id: thread, at })
  if (personaKey !== undefined) run('UPDATE assistant_threads SET persona = :p WHERE id = :id', { id: thread, p: persona?.key ?? null })
  const s = getSettings()
  const said = att.note ? `${text}\n\n${att.note}` : text
  const prompt = buildPrompt({ text: said, page, history, today: today(), owner: s.owner, business: s.business, modules: s.modules })
  const save = (p: Progress) => {
    const fields: string[] = []
    const params: Record<string, string | null> = { id: uidBot }
    if (p.text !== undefined) { fields.push('text = :text'); params.text = p.text }
    if (p.steps) { fields.push('steps_json = :steps'); params.steps = JSON.stringify(p.steps) }
    if (p.status) { fields.push('status = :status', 'finished_at = :fin', 'change_to = :ct'); params.status = p.status; params.fin = nowIso(); params.ct = String(lastChangeId()) }
    if (p.error !== undefined) { fields.push('error = :error'); params.error = p.error }
    if (fields.length) run(`UPDATE assistant_messages SET ${fields.join(', ')} WHERE id = :id`, params)
    if (p.status) run('UPDATE assistant_threads SET updated_at = :at WHERE id = :id', { id: thread, at: nowIso() })
  }
  if (engineOf() === 'codex') {
    const viaHost = await startOnHost(thread, uidBot, said, page, save, att.images, model).catch((e: Error) => e)
    if (!(viaHost instanceof Error)) { hostNote = null; return { id: uidBot, thread } }
    // 常驻对话起不来（app-server 起不来、握手不通、协议对不上、进程退了）：降级成一问一答，说一句原因，不报错；设置页也照实说
    hostNote = { at: nowIso(), why: viaHost.message }
    save({ steps: [{ tool: 'fallback', label: `常驻对话没起来，先用一问一答：${viaHost.message}`, state: 'failed' }] })
  }
  const handle = runAssistant(prompt, save, { images: att.images, model })
  current = { id: uidBot, thread, handle }
  handle.done.finally(() => { if (current?.id === uidBot) current = null })
  return { id: uidBot, thread }
  } finally { if (starting === attempt) starting = null }
}

/** 发给常驻对话的一句：页面说明在前；句首是“叫<名字>，”的，把它提到最前面（Codex 那边认人、个人助理模块认对话都看第一句开头） */
export function hostText(text: string, page: (PageContext & { selection?: string }) | undefined) {
  const lead = text.match(/^叫[^，,\s]{1,12}[，,]/)?.[0]
  return lead ? `${lead}${describePage(page)}\n\n${text.slice(lead.length)}` : `${describePage(page)}\n\n${text}`
}

/** 常驻对话开一轮：每句前面带上他在看的页面（哪一页、打开的对象、选中的文字），对话记在他自己的 Codex 历史里（一个工作台对话对应一个 Codex 对话） */
async function startOnHost(thread: string, uidBot: string, text: string, page: (PageContext & { selection?: string }) | undefined, save: (p: Progress) => void, images: string[] = [], model?: string) {
  const h = await hostNow()
  let steps: Progress['steps'] = []
  const turn = await h.startTurn(threadRow(thread)?.codex_thread_id ?? null, hostText(text, page), (p) => {
    if (p.approvals) waiting = p.approvals
    if (p.steps) steps = p.steps
    save({ ...(p.text !== undefined ? { text: p.text } : {}), ...(p.steps ? { steps } : {}), ...(p.status ? { status: p.status } : {}), ...(p.error !== undefined ? { error: p.error } : {}) })
  }, images, model ? { model } : undefined)
  run('UPDATE assistant_threads SET codex_thread_id = :c WHERE id = :id', { id: thread, c: turn.threadId })
  const handle: RunHandle = { cancel: turn.cancel, done: turn.done.then(() => undefined) }
  current = { id: uidBot, thread, handle }
  turn.done.finally(() => { waiting = []; if (current?.id === uidBot) current = null })
}

const IMAGE_EXT = /^\.(png|jpe?g|gif|webp)$/i
/** 一条回答里第 i 步生成的图在本机哪儿（网页按编号取图、小红书“放进当前稿子”都用这个；只认这条回答里记下的） */
export function assistantImage(messageId: string, step: number): string {
  const r = get<{ steps_json: string | null }>('SELECT steps_json FROM assistant_messages WHERE id = :id', { id: messageId })
  const path = r?.steps_json ? (JSON.parse(r.steps_json) as { image?: string }[])[step]?.image : undefined
  if (!path || !IMAGE_EXT.test(extname(path))) throw new NotFound('没有这张图')
  if (!existsSync(path)) throw new NotFound('这张图在电脑上找不到了（可能被挪走或删了）')
  return path
}

/** 网页上点了“允许 / 这次对话都允许 / 不允许” */
export function approve(input: { key?: unknown; choice?: unknown }) {
  const key = String(input.key ?? '')
  const choice = input.choice === 'allow' || input.choice === 'allow-session' || input.choice === 'deny' ? input.choice : null
  if (!choice) throw new BadRequest('choice 只能是 allow、allow-session、deny')
  if (!host?.answer(key, choice)) throw new BadRequest('这一条已经答过了，或者这一轮已经结束')
  waiting = waiting.filter((a) => a.key !== key)
  return { answered: true }
}

export function stop() {
  if (starting) { starting.cancelled = true; return { stopped: true } }
  if (!current) return { stopped: false }
  current.handle.cancel()
  return { stopped: true }
}

/** 服务重启时，上次没跑完的标成中断 */
export function markInterrupted() {
  run("UPDATE assistant_messages SET status = 'failed', error = '工作台重启了，这一轮没答完', finished_at = :at WHERE status = 'running'", { at: nowIso() })
}
