// 菜单的唯一来源：简单 / 复杂 / 双层 / 顶部四种导航、手机底栏和“更多”、汉堡菜单、全局搜索都从这里生成。
// 加一个模块 = 在这里加一项（写上 section：放进哪个分区；module：归哪个模块开关）+ 在 router.tsx 登记页面。
// 外壳不直接用 NAV / SECTIONS：用 useNav()（nav-sections.ts），模块开关关掉的项不出现，空了的分区跟着不显示。
//
// 2026-10-13 改成“分区 + 二级分组”。三层各管一件事，不嵌第四层：
//   分区（section）今日 / 客户 / 经营 / 内容 / 资料（“数据”分区 2026-12-08 起没有核心页面，数据源与导入并进经营）。复杂导航顶栏的页签、顶部导航的下拉、简单导航的分段都是它。
//                  设置、组件规范在“系统”分区，不占顶栏，从头像菜单进。一个分区的模块都拿掉了，这个分区自动不显示。
//   页面           左栏只列当前分区的页面。页面可以再分组，组名是不可点的小标题：写 sub（比如经营里的“渠道”）；
//                  有子页面（children）的模块，模块名就是组名，子页面直接列在组里（不写 sub 时）。
//   页内 Tab       只切换当前页的看法（表格 / 看板、月 / 周），不跳到别的页面。
// 当前在哪一页由 resolveNav 统一算（地址最长的那项优先，全站只亮一项），外壳不要自己比地址。
import {
  BellRing, BookHeart, BookOpen, CalendarDays, ChartNoAxesCombined, Clapperboard, Database, FileCog, FileUp, FolderKanban,
  History, Inbox, LayoutDashboard, ListChecks, NotebookPen, Palette, 
  Settings, ShoppingBag, Star, Store, Users, Video, Bot, type LucideIcon,
} from 'lucide-react'
import type { Overview } from '@/lib/types'
import { MODULE_NAV } from './modules.nav.gen.ts'

/** 一级分区。系统不占顶栏，从头像菜单进 */
/** 2026-11-24 加两个分区（个人助理版）：我关注的（按知识库里“我关注的”有几类出几页）、我的助理（AI 做了什么）。没有页面时自动不显示 */
export type NavSectionKey = '今日' | '我关注的' | '客户' | '经营' | '内容' | '我的助理' | '数据' | '资料' | '系统'
/** 模块的一个子页面。icon 不写就用模块的图标 */
export type NavChild = { to: string; label: string; icon?: LucideIcon; end?: boolean }
/** 运行时给的子入口（项目的类别，2026-12-09）：地址可以带参数（/projects?g=客户），当前在哪一个看网址参数 */
export type NavChildLink = { to: string; label: string; end?: boolean; count?: number }
export type NavItem = {
  key: string; to: string; label: string; short?: string; icon: LucideIcon
  /** 放进哪个分区 */
  section: NavSectionKey
  /** 二级分组（不可点的小标题）；同一分区里挨着的同名项并成一组。不写 = 不分组；有 children 的模块不写时，模块名就是组名 */
  sub?: string
  /** 模块的子页面：左栏、下拉、“更多”里每个子页面各占一行；简单导航只列模块，子页面用页内的 SubTabs */
  children?: NavChild[]
  badge?: (o: Overview) => number | undefined
  tone?: 'warn' | 'quiet'
  /** 角标已经算在哪一项里（渠道的异常已算进经营汇总），分区合计时不重复加 */
  countedIn?: string
  /** 归哪个模块开关（id 见 shared/modules.ts；程序里没有模块开关时不起作用）。关掉的模块，它的菜单项不出现 */
  module?: string
  /** 子页面是运行时按数据给的（项目的类别）：搜索、提示里的位置名带上模块名（“驾驶舱 › 项目 › 客户”） */
  childTrail?: boolean
}

/** 某个渠道的经营异常条数（菜单角标用） */
const channelAlerts = (id: string) => (o: Overview) => o.alerts?.filter((a) => a.module === 'biz' && a.channel_id === id).length || undefined

const CORE_NAV: NavItem[] = [
  // 驾驶舱（分区编号还叫“今日”，显示成驾驶舱，2026-11-24 A梦 定）：首页、项目、收件箱平铺；
  // 待办、日程、提醒收进一组“任务与日程”（组名是可折叠的小标题），菜单看着少一些
  { key: 'today', to: '/', label: '驾驶舱', icon: LayoutDashboard, section: '今日', module: 'today' },
  { key: 'projects', to: '/projects', label: '项目', icon: FolderKanban, section: '今日', module: 'projects', badge: (o) => o.risks.length || undefined, tone: 'warn' },
  { key: 'inbox', to: '/inbox', label: '收件箱', icon: Inbox, section: '今日', module: 'inbox' },
  { key: 'todos', to: '/todos', label: '待办', icon: ListChecks, section: '今日', sub: '任务与日程', module: 'tasks', badge: (o) => o.todos.today.length || undefined },
  { key: 'calendar', to: '/calendar', label: '日程', icon: CalendarDays, section: '今日', sub: '任务与日程', module: 'tasks', badge: (o) => o.events.length || undefined, tone: 'quiet' },
  // 提醒（10-12 加）：服务端按规则算出来的提醒，角标是没读的条数
  { key: 'reminders', to: '/reminders', label: '提醒', icon: BellRing, section: '今日', sub: '任务与日程', module: 'reminders', badge: (o) => o.reminders_unread || undefined },

  // 联系人（2026-12-09 A梦 定）：核心只带基础的一页；看板、跟进清单、关怀、新材料提取、应收款搬进了“大客户管理”模块包，装上才出现在这个分区
  { key: 'clients', to: '/clients', label: '联系人', icon: Users, section: '客户', module: 'clients', badge: (o) => o.follow.dueCount || undefined, tone: 'warn' },

  // 经营入口的角标也算上数据源的异常（2026-12-08：数据源并进经营，异常挂在经营上）
  { key: 'biz', to: '/biz', label: '经营汇总', short: '经营', icon: ChartNoAxesCombined, section: '经营', module: 'biz', badge: (o) => o.alerts?.filter((a) => a.module === 'biz' || a.module === 'data').length || undefined, tone: 'warn' },
  { key: 'ch-douyin', to: '/channel/douyin', label: '抖店', icon: Clapperboard, section: '经营', module: 'biz', sub: '渠道', badge: channelAlerts('douyin'), tone: 'warn', countedIn: 'biz' },
  { key: 'ch-tmall', to: '/channel/tmall', label: '天猫', icon: ShoppingBag, section: '经营', module: 'biz', sub: '渠道', badge: channelAlerts('tmall'), tone: 'warn', countedIn: 'biz' },
  { key: 'ch-xhs', to: '/channel/xhs', label: '小红书店', icon: BookHeart, section: '经营', module: 'biz', sub: '渠道', badge: channelAlerts('xhs'), tone: 'warn', countedIn: 'biz' },
  { key: 'ch-wechat', to: '/channel/wechat', label: '视频号小店', icon: Video, section: '经营', module: 'biz', sub: '渠道', badge: channelAlerts('wechat'), tone: 'warn', countedIn: 'biz' },
  { key: 'ch-store', to: '/channel/store', label: '门店', icon: Store, section: '经营', module: 'biz', sub: '渠道', badge: channelAlerts('store'), tone: 'warn', countedIn: 'biz' },

  // 数据源与导入：2026-12-08 A梦 定，不再单独占顶栏的“数据”，并进经营，是经营下面的“数据”一组（数据源、导入文件、导入记录、导入规则）。
  // 跟着经营开关走（module: 'biz'；经营依赖数据源与导入，开着经营就一定开着它）：没装经营就不出现，老地址 /sources、/imports… 照样能打开。
  // 数据源的异常算进经营入口的角标（countedIn），分区合计不重复加
  { key: 'sources', to: '/sources', label: '数据源', icon: Database, section: '经营', sub: '数据', module: 'biz', badge: (o) => o.alerts?.filter((a) => a.module === 'data').length || undefined, tone: 'warn', countedIn: 'biz' },
  {
    key: 'imports', to: '/imports', label: '导入', icon: FileUp, section: '经营', sub: '数据', module: 'biz',
    children: [{ to: '/imports', label: '导入文件', icon: FileUp, end: true }, { to: '/imports/history', label: '导入记录', icon: History }, { to: '/imports/rules', label: '导入规则', icon: FileCog }],
  },

  { key: 'automations', to: '/automations', label: '自动任务', icon: History, section: '我的助理', module: 'settings' },

  { key: 'kb', to: '/kb', label: '知识库', icon: BookOpen, section: '资料', module: 'kb' },

  { key: 'settings', to: '/settings', label: '设置', icon: Settings, section: '系统', module: 'settings' },
  { key: 'design', to: '/design', label: '组件规范', icon: Palette, section: '系统', module: 'design' },
]

/** 装进来的模块（scripts/module.mjs add，登记在 modules.nav.gen.ts）的菜单项排在知识库前面：
 *  放进“资料”分区的在知识库上面，放进别的分区的跟在那个分区原有的项后面 */
function withModuleNav(core: NavItem[], extra: NavItem[]): NavItem[] {
  const at = core.findIndex((n) => n.key === 'kb')
  return [...core.slice(0, at), ...extra.filter((n) => !core.some((c) => c.key === n.key)), ...core.slice(at)]
}
export const NAV: NavItem[] = withModuleNav(CORE_NAV, MODULE_NAV)

/** 手机底栏的 4 个：每个分区一个入口。这里写核心的三个；拿掉了的模块自动跳过，空位按分区顺序给还没有入口的分区（见 mobileTabs），
 *  所以装了放在“内容”分区的模块，第四个就是它；没装就是自动任务 */
export const MOBILE_TABS = ['today', 'clients', 'biz']

/** 模块开关打开着的菜单项：没写 module 的照常显示（shared/modules.ts 定义模块；网页里用 nav-sections.ts 的 useNav） */
export const navWithModules = (on: (id: string) => boolean, nav: NavItem[] = NAV): NavItem[] => nav.filter((n) => !n.module || on(n.module))

/** 模块运行时给的菜单项（server.hooks 的 nav，经 /api/overview 的 nav_extra 传来）：页面有几个要看数据的那种，
 *  比如“我关注的”有几类出几页。icon 是 lucide 图标名，只认 nav-icons.ts 里登记的，不认识的用文件夹图标 */
export type DynamicNav = { key: string; to: string; label: string; icon?: string; section: NavSectionKey; sub?: string; module: string; badge?: number; tone?: 'warn' | 'quiet'
  /** 接管哪个核心入口（菜单项 key）：这一页出现时那一项就不显示（2026-11-24：装了个人助理，项目、客户只从“我关注的”进，A梦 定） */
  replaces?: string
  /** 另外让哪些核心入口不显示（0.11.1）：装了个人助理，驾驶舱下不再出基础版“项目”，哪怕知识库里的类不叫“项目”。只藏，不接管地址 */
  hides?: string[]
  /** 子入口（项目的类别）：有了这一项就变成一组，下面每个子入口一行 */
  children?: NavChildLink[] }

/** 运行时的子入口挂到菜单项上：没有、空的就原样返回（不改原来的对象） */
const withLinks = (n: NavItem, links: NavChildLink[] | undefined): NavItem =>
  (links?.length ? { ...n, childTrail: true, children: links.map((c) => ({ to: c.to, label: c.label, ...(c.end ? { end: true } : {}) })) } : n)

/** 核心菜单项的子入口（/api/overview 的 nav_children，键是菜单项 key）：项目有两个以上类别时是“全部项目 + 各类别” */
export function withChildren(nav: NavItem[], children: Record<string, NavChildLink[]> | undefined): NavItem[] {
  if (!children) return nav
  return nav.map((n) => withLinks(n, children[n.key]))
}

/** 把运行时的菜单项并进菜单：同一个模块的排在它固定菜单项后面；模块没有固定菜单项的排在知识库前面。key 重复的不加 */
export function withDynamicNav(nav: NavItem[], extra: DynamicNav[], icon: (name?: string) => LucideIcon): NavItem[] {
  const taken = new Set(extra.flatMap((d) => [d.replaces, ...(d.hides ?? [])]).filter(Boolean))
  let out = nav.filter((n) => !taken.has(n.key))
  for (const d of extra) {
    if (out.some((n) => n.key === d.key) || !SECTION_META.some((m) => m.key === d.section)) continue
    const item: NavItem = withLinks({ key: d.key, to: d.to, label: d.label, icon: icon(d.icon), section: d.section, module: d.module, ...(d.sub ? { sub: d.sub } : {}), ...(d.badge ? { badge: () => d.badge, tone: d.tone ?? 'quiet' } : {}) }, d.children)
    const last = out.findLastIndex((n) => n.module === d.module)
    const at = last >= 0 ? last + 1 : Math.max(out.findIndex((n) => n.key === 'kb'), 0)
    out = [...out.slice(0, at), item, ...out.slice(at)]
  }
  return out
}

/** 模块运行时给的角标（server.hooks 的 badges）：键是菜单项的 key，只给没写过 badge 的项加 */
export function withBadges(nav: NavItem[], badges: Record<string, number> | undefined): NavItem[] {
  if (!badges) return nav
  return nav.map((n) => (!n.badge && badges[n.key] ? { ...n, badge: () => badges[n.key], tone: n.tone ?? 'warn' } : n))
}

// ───────────────────────────── 分区、二级分组、页面

/** 分区的顺序、图标；hidden = 不占顶栏（系统） */
const SECTION_META: { key: NavSectionKey; label?: string; icon: LucideIcon; hidden?: boolean }[] = [
  { key: '今日', label: '驾驶舱', icon: LayoutDashboard }, { key: '我关注的', icon: Star }, { key: '客户', icon: Users }, { key: '经营', icon: ChartNoAxesCombined },
  { key: '内容', icon: NotebookPen }, { key: '我的助理', icon: Bot }, { key: '数据', icon: Database }, { key: '资料', icon: BookOpen }, { key: '系统', icon: Settings, hidden: true },
]

/** 一个页面：没有子页面的模块就是它自己；有子页面的模块，每个子页面一个 */
export type NavPage = { id: string; to: string; label: string; icon: LucideIcon; end?: boolean; item: NavItem }
/** 分区里的一个二级分组；label 为 null 的组没有小标题 */
export type NavGroup = { label: string | null; items: NavItem[]; pages: NavPage[] }
export type NavSection = { key: NavSectionKey; label: string; icon: LucideIcon; to: string; items: NavItem[]; groups: NavGroup[]; pages: NavPage[]; hidden?: boolean }

export function pagesOf(item: NavItem): NavPage[] {
  if (!item.children?.length) return [{ id: item.key, to: item.to, label: item.label, icon: item.icon, end: item.to === '/', item }]
  return item.children.map((c) => ({ id: `${item.key}:${c.to}`, to: c.to, label: c.label, icon: c.icon ?? item.icon, end: c.end, item }))
}

const groupLabel = (n: NavItem) => n.sub ?? (n.children?.length ? n.label : null)

/** 按菜单顺序把挨着的同组项并成二级分组 */
function groupsOf(items: NavItem[]): NavGroup[] {
  const out: NavGroup[] = []
  for (const n of items) {
    const label = groupLabel(n)
    const last = out[out.length - 1]
    if (last && last.label === label) { last.items.push(n); last.pages.push(...pagesOf(n)) }
    else out.push({ label, items: [n], pages: pagesOf(n) })
  }
  // 带子入口的模块自成一组（模块名是组名）；紧跟在它后面、没有组名的页面另起一组叫“其他”，
  // 不然它们直接排在子入口下面，看着像那个模块的子页面（“我关注的”里联系人、产品排在项目的类别后面，A梦 2026-12-09 指出）
  return out.map((g, i) => (g.label === null && i > 0 && groupModule(out[i - 1]) ? { ...g, label: OTHER_GROUP } : g))
}
/** 排在一组子入口后面、自己没有组名的页面归这一组 */
export const OTHER_GROUP = '其他'

/** 由菜单表算出分区：没有模块的分区不出现 */
export function sectionsOf(nav: NavItem[]): NavSection[] {
  return SECTION_META.map(({ key, label, icon, hidden }) => {
    const items = nav.filter((n) => n.section === key)
    const groups = groupsOf(items)
    const pages = groups.flatMap((g) => g.pages)
    return { key, label: label ?? key, icon, to: pages[0]?.to ?? '/', items, groups, pages, ...(hidden ? { hidden: true } : {}) }
  }).filter((s) => s.items.length > 0)
}

export const SECTIONS = sectionsOf(NAV)
/** 顶栏、顶部导航、简单导航的分段：不含系统 */
export const TOP_SECTIONS = SECTIONS.filter((s) => !s.hidden)

// ───────────────────────────── 当前位置

export type NavResolution = { section?: NavSection; page?: NavPage }

/** 地址里的中文转没转码都认（/focus/项目 和 /focus/%E9%A1%B9%E7%9B%AE 是同一页） */
const plain = (path: string) => { try { return decodeURI(path) } catch { return path } }

/** 匹配得分：-1 = 不匹配；地址完全相同多 1 分；'/' 只认首页本身；end = 只认自己，不认下一层。
 *  菜单地址带参数的（/projects?g=客户，项目的类别）：路径要相同、它写的每个参数都对得上才算，比不带参数的那一页多半分；别的参数（view、embed）不管 */
function score(pathname: string, to: string, end?: boolean, search = '') {
  const [path, query] = to.split('?')
  if (query !== undefined) {
    if (plain(pathname) !== plain(path)) return -1
    const now = new URLSearchParams(search)
    for (const [k, v] of new URLSearchParams(query)) if (now.get(k) !== v) return -1
    return plain(path).length + 1.5
  }
  if (to === '/') return pathname === '/' ? 1 : -1
  const at = plain(pathname), target = plain(to)
  if (at === target) return target.length + 1
  return !end && at.startsWith(`${target}/`) ? target.length : -1
}

/** 当前地址落在哪个分区、哪一页。全站只选一页（得分最高的，同分取菜单里靠前的）；
 *  详情页、老地址不在任何页面上时，落在所属模块的首页（客户详情 /clients/xxx → 客户列表）；再找不到就按第一段地址归到分区 */
export function resolveNav(pathname: string, sections: NavSection[] = SECTIONS, search = ''): NavResolution {
  const pages = sections.flatMap((s) => s.pages)
  let page: NavPage | undefined
  let best = -1
  for (const p of pages) {
    const s = score(pathname, p.to, p.end, search)
    if (s > best) { best = s; page = p }
  }
  if (!page) {
    let item: NavItem | undefined
    let b = -1
    for (const s of sections) for (const n of s.items) {
      const v = score(pathname, n.to)
      if (v > b) { b = v; item = n }
    }
    const home = item
    page = home && pages.find((p) => p.item === home && p.to === home.to)
  }
  const hit = page
  const first = pathname.split('/').filter(Boolean)[0]
  const section = hit ? sections.find((s) => s.key === hit.item.section)
    : first ? sections.find((s) => s.items.some((n) => n.to.split('/').filter(Boolean)[0] === first)) : undefined
  return { section, page: hit }
}

/** 分区里“要你处理”（warn）的数加起来；已经算在别的项里的（countedIn）不重复加 */
export function sectionCount(items: NavItem[], o?: Overview) {
  if (!o) return 0
  const keys = new Set(items.map((n) => n.key))
  return items.reduce((sum, n) => sum + (n.tone === 'warn' && !(n.countedIn && keys.has(n.countedIn)) ? n.badge?.(o) ?? 0 : 0), 0)
}

/** 组就是一个有子页面的模块（大客户管理）时返回这个模块：它的角标挂在组名上 */
export const groupModule = (g: NavGroup) => (g.items.length === 1 && g.items[0].children?.length ? g.items[0] : undefined)
/** 页面那一行的角标：有子页面的模块，角标挂在组名上（groupModule），子页面不重复 */
export const pageBadge = (p: NavPage, o?: Overview) => (o && !p.item.children?.length ? p.item.badge?.(o) : undefined)

/** 搜索、提示里的位置名：“客户 › 跟进看板”；分区名和页面名相同（今日）只写一次 */
/** 分区显示的名字：编号“今日”显示成“驾驶舱”，别的就是编号本身 */
export const sectionLabel = (key: NavSectionKey) => SECTION_META.find((m) => m.key === key)?.label ?? key

export function pageTrail(p: NavPage) {
  const s = sectionLabel(p.item.section)
  // 项目的类别：带上“项目”，不然“驾驶舱 › 客户”看不出是哪儿的；第一个子入口（“全部项目”）自己就说清了
  if (p.item.childTrail && p.to !== p.item.children?.[0]?.to) return `${s} › ${p.item.label} › ${p.label}`
  return s === p.label ? p.label : `${s} › ${p.label}`
}

/**
 * 手机底栏：MOBILE_TABS 里还在的项；不够 4 个时先给还没有入口的分区（按分区顺序，取分区的第一项），
 * 还不够再按菜单顺序补（系统除外）；最后按分区顺序排。这样拿掉一个模块，空位不会都落到今日分区里。
 */
export function mobileTabs(nav: NavItem[] = NAV, keys: string[] = MOBILE_TABS): NavItem[] {
  const picked = keys.map((k) => nav.find((n) => n.key === k)).filter((n): n is NavItem => !!n).slice(0, 4)
  for (const s of sectionsOf(nav)) {
    if (picked.length >= 4) break
    if (!s.hidden && !picked.some((n) => n.section === s.key)) picked.push(s.items[0])
  }
  for (const n of nav) {
    if (picked.length >= 4) break
    if (n.section !== '系统' && !picked.includes(n)) picked.push(n)
  }
  const order = (n: NavItem) => SECTION_META.findIndex((m) => m.key === n.section) * 1000 + nav.indexOf(n)
  return picked.sort((a, b) => order(a) - order(b))
}

/** 底栏哪个亮：当前页所在的模块在底栏就亮它；不在，就亮同一分区的第一个（在“渠道 · 天猫”时亮“经营”）；都不是返回 undefined（亮“更多”） */
export function activeTab(tabs: NavItem[], r: NavResolution): NavItem | undefined {
  return tabs.find((n) => n === r.page?.item) ?? tabs.find((n) => n.section === r.section?.key)
}
