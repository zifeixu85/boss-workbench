#!/usr/bin/env node
// 确认页的推荐初稿（2026-12-01）：能从知识库直接算出来的部分由脚本写，AI 只补复述，省下手写一整份 recommendations.json 的时间。
// 脚本写：kb（文件数、各文件夹）、模块（勾不勾、锁不锁、为什么、预览）、我注意到的（知识库检测、日期、示例库、收件箱）、
//        配色推荐（只写编号，颜色在 themes.json）、使用方式那一问、导航和数据位置。
// AI 补：boss（称呼、店名）、profile（六块复述，见 references/复述规则.md），需要时再改 wants、theme、某个模块的 why。
//
// 用法（只读知识库，只写 <工作目录>/recommendations.json）：
//   node draft.mjs "<知识库根目录>" --out "<工作目录>" [--today 2026-12-01] [--with 复述.json]
//   --with：AI 写好的那一小份（boss、profile，可选 wants、theme、notes、modules 里按 id 改几项），合进初稿；不写就只出初稿
// 初稿里 boss.call 和 profile 是空的，确认页启动时会拦下并说缺什么，所以一定要补上再开确认页。
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveRegistration } from '../../template/scripts/registration.mjs'
import { scanKnowledgeBase } from '../kb_scan.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const THEMES = JSON.parse(await readFile(join(HERE, 'themes.json'), 'utf8'))
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function parseArgs(argv) {
  const o = { root: null, out: null, today: null, with: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--out') o.out = argv[++i]
    else if (a === '--today') o.today = argv[++i]
    else if (a === '--with') o.with = argv[++i]
    else if (!a.startsWith('--') && !o.root) o.root = a
  }
  if (!o.root || !o.out) throw new Error('用法：node draft.mjs "<知识库根目录>" --out "<工作目录>" [--today YYYY-MM-DD] [--with 复述.json]')
  if (o.today && !/^\d{4}-\d{2}-\d{2}$/.test(o.today)) throw new Error('--today 写成 2026-12-01 这样')
  return o
}

const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const md = (day) => { const [, m, d] = day.split('-'); return `${Number(m)}/${Number(d)}` }
const cnDay = (day) => { const [y, m, d] = day.split('-').map(Number); return `${m} 月 ${d} 日 ${WEEK[new Date(y, m - 1, d).getDay()]}` }
const clip = (s, n = 40) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t }

/** 知识库检测（模板的 kb-check.mjs）：模板不在时跳过，不耽误出初稿 */
async function kbCheck(root) {
  const file = join(HERE, '..', '..', 'template', 'scripts', 'kb-check.mjs')
  if (!existsSync(file)) return null
  try { const m = await import(pathToFileURL(file).href); return { r: m.checkKb(root), folderLine: m.folderLine } } catch { return null }
}

/** 读一个对象文件开头的几样：更新日期、截至日期、下一步的第一条（只读前 8KB） */
async function objectFacts(root, rel) {
  let text = ''
  try { text = (await readFile(join(root, rel), 'utf8')).slice(0, 8000) } catch { return {} }
  const dates = []
  const upd = text.match(/^更新\s*[:：]\s*["']?(\d{4}-\d{2}-\d{2})/m)
  if (upd) dates.push(upd[1])
  for (const m of text.matchAll(/截至日期\s*[:：]\s*(\d{4}-\d{2}-\d{2})/g)) dates.push(m[1])
  const nextSec = text.split(/\r?\n## /).find((sec) => /^下一步/.test(sec))
  const next = nextSec ? (nextSec.split(/\r?\n/).slice(1).find((l) => l.trim() && !/^\s*(#|\||>)/.test(l)) || '').replace(/^\s*(?:[-*]|\d+[.、])\s*(\[.\]\s*)?/, '') : ''
  return { dates, next: clip(next, 36) }
}

/** “我关注的”表里的状态对照：在谈=未开始；…… → { 在谈: 0 } */
async function stageMap(root) {
  const map = {}
  let text = ''
  try { text = resolveRegistration(root).text } catch { return map }
  const IDX = { 未开始: 0, 进行中: 1, 已结束: 2 }
  for (const m of text.matchAll(/([^\s|；;=]+)\s*=\s*(未开始|进行中|已结束)/g)) map[m[1]] = IDX[m[2]]
  return map
}
const stageOf = (status, map) => (status in map ? map[status] : /结束|完成|暂停|取消|搁着|流失/.test(status) ? 2 : /进行|合作|交付|推进|执行/.test(status) ? 1 : 0)

/** 助理花名册：助理文件夹下“类型-名字”的子文件夹 → [{ kind, name }] */
async function assistants(root, where) {
  if (!where) return []
  try {
    return (await readdir(join(root, where), { withFileTypes: true }))
      .filter((e) => e.isDirectory() && /-/.test(e.name) && !e.name.startsWith('.'))
      .map((e) => { const [kind, ...rest] = e.name.split('-'); return { kind, name: rest.join('-') } })
  } catch { return [] }
}

function modulesFrom(scan, ctx) {
  const { today, projects, customers, todosOpen, events, inbox, helpers, items = 0 } = ctx
  // 外测 B5：知识库里有在办的事项（当前事项表），或已经开过总助，也默认勾上待办与日程
  const chief = helpers.find((h) => /总助/.test(h.kind))
  const hasTasks = todosOpen > 0 || events.length > 0 || items > 0 || !!chief
  const helperNames = helpers.map((h) => h.name)
  const who = helperNames.length ? helperNames.slice(0, 2).join('、') : '你的助理'
  const projItems = projects.slice(0, 4).map((p) => ({ name: p.name, due: p.status || '', next: p.next || '看原档案', steps: ['未开始', '进行中', '已结束'], at: p.stage }))
  const mods = []
  mods.push({
    id: 'today', name: '今日', group: '首页', status: 'recommended', selected: true, locked: true,
    why: '早上打开先看这一页：项目推进到哪、AI 做完了什么、要你看的东西。',
    uses: [projects.length && `项目 ${projects.length} 个`, customers.length && `客户 ${customers.length} 位`, todosOpen && `待办 ${todosOpen} 件`].filter(Boolean),
    preview: {
      kind: 'today', date: cnDay(today), greeting: '早上好',
      ...(projects[0] ? { focus: { title: projects[0].next && projects[0].next !== '看原档案' ? projects[0].next : projects[0].name, text: `${projects[0].name} · ${projects[0].status || '状态没写'}` } } : {}),
      kpis: [
        { label: '项目', value: String(projects.length), unit: '个', note: '在推的' },
        ...(customers.length ? [{ label: '客户', value: String(customers.length), unit: '位', note: '在跟的' }] : []),
        ...(hasTasks ? [{ label: '待办', value: String(todosOpen), unit: '件', note: '没做完的' }] : []),
        { label: '收件箱', value: String(inbox), unit: '份', note: inbox ? '还没整理' : '都整理了' },
      ],
      agenda: events.slice(0, 3).map((e) => ({ time: e.time || md(e.date), title: clip(e.title, 24), meta: e.where || '' })),
      todos: (scan.todos.samples || []).slice(0, 3).map((t) => ({ title: clip(t.replace(/^\s*-\s*\[.\]\s*/, ''), 28), due: '' })),
      contacts: customers.slice(0, 3).map((c) => ({ name: c.name, note: c.status || '', when: '' })),
    },
  })
  mods.push(hasTasks ? {
    id: 'tasks', name: '待办与日程', group: '每天用', status: 'recommended', selected: true, locked: false,
    why: todosOpen || events.length
      ? `知识库里有${todosOpen ? ` ${todosOpen} 件没做完的事` : ''}${todosOpen && events.length ? '、' : ''}${events.length ? `未来七天 ${events.length} 个安排` : ''}，搬进来以后打勾、改日期都在这里。`
      : `${items ? `知识库里有 ${items} 件在办的事` : ''}${items && chief ? '，' : ''}${chief ? `总助${chief.name ? `${chief.name}` : ''}会往这里派待办、记日程` : ''}，打勾、改日期、看日程都在这里。`,
    uses: [todosOpen && `待办 ${todosOpen} 件`, events.length && `日程 ${events.length} 个`, items && `在办的事 ${items} 件`].filter(Boolean),
    preview: { kind: 'tasks', week: [], todos: ((scan.todos.samples || []).length ? scan.todos.samples : scan.items?.samples || []).slice(0, 5).map((t) => ({ title: clip(t.replace(/^\s*-\s*\[.\]\s*/, ''), 28), due: '', tag: '' })) },
  } : {
    id: 'tasks', name: '待办与日程', group: '每天用', status: 'optional', selected: false, locked: false,
    why: '知识库里还没有待办和日程。以后想在工作台里记待办、排日程，再勾上（搭好后在“设置 → 模块”里也能打开）。',
    preview: { kind: 'empty', title: '待办与日程', text: '还没有内容。勾上以后，在这里新建待办和日程，也能接上你自己的日历（只读）。' },
  })
  mods.push({
    id: 'projects', name: '项目', group: '每天用', status: projects.length ? 'recommended' : 'optional', selected: true, locked: true,
    why: projects.length ? `${projects.length} 个项目一页看清：现在到哪、下一步做什么，点开就是原档案。` : '还没有项目档案；搭好后可以在这里新建，也可以在 Codex 里说一句。',
    uses: projects.length ? [`项目 ${projects.length} 个`] : [],
    preview: projItems.length ? { kind: 'projects', items: projItems } : { kind: 'empty', title: '项目', text: '还没有项目。搭好后在这里新建。' },
  })
  mods.push({
    id: 'inbox', name: '收件箱', group: '每天用', status: 'recommended', selected: true, locked: true,
    why: '随手记、转进来的聊天和文件先放这；分不清归谁的，等你点一下再归档。',
    preview: { kind: 'list', title: inbox ? `收件箱 · ${inbox} 份等你看` : '收件箱', items: scan.inbox.slice(0, 3).map((f) => ({ title: f.split('/').pop(), meta: '还没整理' })) },
  })
  mods.push({
    id: 'pa', name: '我的助理', group: '每天用', status: 'recommended', selected: true, locked: true,
    why: `看项目、客户，和${who}在做什么、做完了什么、在等你回什么。`,
    note: '会在本机读 Codex、Claude Code、WorkBuddy 的对话记录，只记标题、文件夹、时间、写过哪些文件和用量数字（Codex、Claude Code 另取第一句话的前 80 个字当摘要）；不存对话正文，不上传。',
    uses: helperNames.length ? [`助理 ${helperNames.join('、')}`] : [],
    preview: { kind: 'list', title: '我的助理 · AI 做了什么', items: [
      ...helpers.slice(0, 2).map((h) => ({ title: `${h.name}（${h.kind}）`, meta: '它的定位、档案、做过的事和用量' })),
      { title: '做完了等你看', meta: '每次 AI 对话做到哪了，做完的先给你看' },
      { title: '在等你回话', meta: 'AI 问了你问题还没回的，排在最前面' },
    ] },
  })
  if (customers.length) {
    const many = customers.length >= 3
    mods.push({
      id: 'clients', name: '客户跟进', group: '生意', status: many ? 'recommended' : 'optional', selected: many, locked: false,
      why: many ? `${customers.length} 位客户，每家聊到哪、下次什么时候跟进都在一处。` : `现在只有 ${customers.length} 位客户的档案，“我的助理”里已经能看；客户多起来、要按阶段跟进时再勾上。`,
      uses: [`客户 ${customers.length} 位`],
      preview: { kind: 'clients', stages: [{ name: '在跟', items: customers.slice(0, 4).map((c) => ({ name: c.name, meta: c.status || '', when: '' })) }], detail: { name: customers[0].name, contact: '', facts: [['状态', customers[0].status || '没写']], timeline: [] } },
    })
  }
  mods.push({
    id: 'kb', name: scan.short_context ? '资料' : '知识库', group: '资料', status: 'recommended', selected: true, locked: true,
    why: '在工作台里翻你的资料；原文还在你的文件夹里，工作台只读不改。',
    preview: { kind: 'kb', tree: scan.layers.slice(0, 8).map((l, i) => ({ name: l.name, count: l.count, ...(i === 0 ? { on: true } : {}) })), doc: { title: scan.entry || 'AGENTS.md', lines: String(scan.entry_excerpt || '').split(/\r?\n/).filter((l) => l.trim() && !/^[|#-]/.test(l.trim())).slice(0, 3).map((l) => clip(l, 60)) } },
  })
  return mods
}

function notesFrom(scan, ctx, check) {
  const notes = []
  const { today, future, inbox } = ctx
  if (scan.sample) {
    notes.push({ id: 'sample', level: 'info', text: `这是示例库，里面的老板、客户和待办都是虚构的${scan.demo_date ? `；日期按演示日期 ${md(scan.demo_date).replace('/', ' 月 ')} 日算“今天”` : ''}。建好你自己的库以后再搭一次。`, sources: [scan.sample_from || scan.entry].filter(Boolean) })
  } else if (future.length) {
    const ex = future[0]
    notes.push({ id: 'dates', level: 'warn', text: `有 ${future.length} 份档案写的日期在今天（${md(today)}）之后，比如“${ex.name}”写的是 ${md(ex.date)}。我先照原文放进来，不改；哪份写错了，跟我说一声。`, sources: future.slice(0, 5).map((f) => f.file) })
  }
  if (check && !check.r.kbReady && !check.r.building) {
    const fixes = check.r.says.filter((x) => x.page)
    const ok = check.r.pages.filter((p) => p.status === '能用').map((p) => p.label)
    if (fixes.length) notes.push({ id: 'kb-folders', level: 'info', text: `报告页和驾驶舱里“要你确认的资料”，要先有放报告、收件箱的文件夹（现在还没有）。这次先把别的搭好；${check.folderLine(fixes)}`, sources: [check.r.profile.path].filter(Boolean) })
    else if (check.r.says.some((x) => x.say === '检查一下我的知识库')) notes.push({ id: 'kb-check', level: 'info', text: `现在能用的是：${ok.join('、')}。还有几页要等知识库登记好才有内容，这次先搭能用的；想都用起来，跟我说“检查一下我的知识库”。`, sources: [check.r.profile.path || scan.entry].filter(Boolean) })
  }
  if (inbox) notes.push({ id: 'inbox', level: 'info', text: `收件箱里有 ${inbox} 份还没整理的材料，搭好后会列在工作台的收件箱里，你点一下再归档。`, sources: [scan.positions?.['收件箱'] || '00-收件箱'] })
  return notes.slice(0, 3)
}

export async function draft(rootArg, { today: todayArg = null } = {}) {
  const root = resolve(rootArg)
  const scan = await scanKnowledgeBase(root)
  if (!scan.kb) throw new Error('这个文件夹认不出是知识库（kb: false）。先按 SKILL.md 第 1 步问老板知识库在哪，或走空白起步。')
  const today = scan.sample && scan.demo_date ? scan.demo_date : todayArg || localDay()
  const map = await stageMap(root)
  const future = []
  const facts = async (x, kind) => {
    const f = await objectFacts(root, x.file)
    const status = x['状态'] || x['阶段'] || ''
    for (const d of f.dates || []) if (d > today && !future.some((y) => y.file === x.file)) future.push({ file: x.file, name: x['名称'] || x.file, date: d })
    return { file: x.file, name: x['名称'] || x.file.split('/').slice(-2, -1)[0], status, next: f.next, stage: stageOf(status, map), kind }
  }
  const projects = []
  for (const p of scan.projects) projects.push(await facts(p, '项目'))
  const customers = []
  for (const c of scan.customers) customers.push(await facts(c, '客户'))
  const check = await kbCheck(root)
  const helpers = await assistants(root, check?.r.positions?.['助理'] || scan.positions?.['助理'])
  const events = scan.events.items || []
  const todosOpen = (scan.todos.open || 0) + (scan.todos.doing || 0)
  const ctx = { today, projects, customers, todosOpen, events, inbox: scan.inbox.length, helpers, future, items: scan.items?.count || 0 }
  return {
    version: 2,
    _draft: '由 scripts/confirm_ui/draft.mjs 生成。boss、profile 要 AI 按知识库补上（用 --with 合进来），确认页才能打开。',
    boss: { call: '', business: '' },
    kb: { files: scan.files, entry: scan.entry || 'AGENTS.md', layers: scan.layers.slice(0, 9) },
    profile: [],
    notes: notesFrom(scan, ctx, check),
    modules: modulesFrom(scan, ctx),
    theme: THEMES.default,
    schedule: { view: { question: '开了提醒以后，想几点看到今天的汇总？', options: [{ id: 'boot', label: '一开电脑就看' }, { id: '0830', label: '8:30' }, { id: '0900', label: '9:00' }, { id: '1130', label: '午饭前' }], default: '0830' } },
    auto: [
      { label: '导航', value: '顶上一排分区，左边列这个分区的页面；以后在“设置”里能换' },
      { label: '数据放哪', value: scan.cloud_synced || scan.cloud_maybe ? '程序和数据放在知识库外面不同步的文件夹（知识库在云盘里）；你的资料原文一个字都不改' : '知识库里新建“工作台”文件夹；你的资料原文一个字都不改' },
    ],
    _scan: { sample: scan.sample, demo_date: scan.demo_date, today, todos: todosOpen, events: events.length, future_dates: future.length },
  }
}

/** 把 AI 写的那一小份合进初稿：boss、profile、wants、theme 整个换；notes 接在后面（总数最多 3 条）；modules 按 id 只改写到的字段 */
export function merge(base, extra) {
  const out = { ...base }
  for (const k of ['boss', 'profile', 'wants', 'theme']) if (extra[k] !== undefined) out[k] = extra[k]
  if (Array.isArray(extra.notes)) out.notes = [...extra.notes, ...base.notes.filter((n) => !extra.notes.some((x) => x.id === n.id))].slice(0, 3)
  if (extra.modules && typeof extra.modules === 'object') {
    out.modules = base.modules.map((m) => {
      const patch = extra.modules[m.id]
      if (!patch) return m
      const { locked, ...rest } = patch // 锁不锁由规则定（今日、项目、收件箱、知识库、我的助理必选），这里不让改
      return { ...m, ...rest }
    })
  }
  // “最想先看到”勾上的，对应模块没勾（比如知识库里没有待办，待办与日程默认不勾）：先不勾，老板点了会自动把模块放进来
  if (Array.isArray(out.wants)) out.wants = out.wants.map((w) => (w.selected && w.module && out.modules.some((m) => m.id === w.module && !m.selected) ? { ...w, selected: false } : w))
  const call = out.boss?.call
  const today = out.modules.find((m) => m.id === 'today')
  if (call && today?.preview?.kind === 'today') today.preview = { ...today.preview, greeting: `早上好，${call}` }
  delete out._draft
  return out
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const o = parseArgs(process.argv.slice(2))
    let rec = await draft(o.root, { today: o.today })
    if (o.with) rec = merge(rec, JSON.parse(await readFile(resolve(o.with), 'utf8')))
    await mkdir(resolve(o.out), { recursive: true })
    const file = join(resolve(o.out), 'recommendations.json')
    await writeFile(file, JSON.stringify(rec, null, 2) + '\n', 'utf8')
    const lack = [!rec.boss.call && 'boss.call', !rec.profile.length && 'profile'].filter(Boolean)
    console.log(`已写 ${file}`)
    console.log(`模块：${rec.modules.map((m) => `${m.name}${m.locked ? '（必选）' : m.selected ? '（勾上）' : '（不勾）'}`).join('、')}`)
    console.log(`我注意到的：${rec.notes.length} 条；待办 ${rec._scan.todos} 件、日程 ${rec._scan.events} 个${rec._scan.sample ? `；示例库${rec._scan.demo_date ? `，演示日期 ${rec._scan.demo_date}` : ''}` : ''}`)
    if (lack.length) console.log(`还要补：${lack.join('、')}。写一小份 JSON（boss、profile），用 --with 再跑一次。`)
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
