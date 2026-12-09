// 菜单（src/app/nav.ts）的测试：分区怎么分、当前在哪一页、模块拿掉 / 关掉以后分区自动不显示、角标合计、手机底栏（按分区补位）、外壳。
// 运行：npm test（或 node --test scripts/nav.test.mjs）。nav.ts 是纯数据和纯函数，Node 直接读 .ts。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { NAV, SECTIONS, TOP_SECTIONS, activeTab, mobileTabs, navWithModules, pageTrail, resolveNav, sectionCount, sectionsOf, withChildren, withDynamicNav } from '../src/app/nav.ts'

const here = (path) => {
  const r = resolveNav(path)
  return [r.section?.key, r.page ? pageTrail(r.page) : undefined]
}

test('分区按顺序排，系统不占顶栏（“内容”分区留给装进来的模块，没装就不显示；“数据”不再单独占顶栏）', () => {
  assert.deepEqual(SECTIONS.map((s) => s.key), ['今日', '客户', '经营', '我的助理', '资料', '系统'])
  assert.deepEqual(TOP_SECTIONS.map((s) => s.key), ['今日', '客户', '经营', '我的助理', '资料'])
  // 数据源与导入并进经营（2026-12-08 A梦 定）：经营下面一组“数据”——数据源、导入文件、导入记录、导入规则
  const biz = SECTIONS.find((s) => s.key === '经营')
  assert.deepEqual(biz.groups.map((g) => g.label), [null, '渠道', '数据'])
  assert.deepEqual(biz.groups.at(-1).pages.map((p) => p.label), ['数据源', '导入文件', '导入记录', '导入规则'])
  assert.deepEqual(SECTIONS.find((s) => s.key === '客户').groups.map((g) => g.label), [null]) // 核心只带“联系人”一页；装了大客户管理才多一组
  // 分区入口 = 第一页
  assert.deepEqual(TOP_SECTIONS.map((s) => s.to), ['/', '/clients', '/biz', '/automations', '/kb'])
})

test('每个地址只亮一页：子页面、详情页、老地址都落对', () => {
  assert.deepEqual(here('/'), ['今日', '驾驶舱'], '分区编号还是今日，显示成驾驶舱')
  assert.deepEqual(here('/todos'), ['今日', '驾驶舱 › 待办'])
  assert.deepEqual(here('/clients'), ['客户', '客户 › 联系人'])
  assert.deepEqual(here('/clients/pipeline'), ['客户', '客户 › 联系人'], '看板在大客户管理模块包里，没装时落在联系人')
  assert.deepEqual(here('/clients/c_lantuo'), ['客户', '客户 › 联系人'])
  assert.deepEqual(here('/clients/key'), ['客户', '客户 › 联系人'])
  assert.deepEqual(here('/channel/tmall'), ['经营', '经营 › 天猫'])
  assert.deepEqual(here('/channel/nope'), ['经营', undefined])
  // 老地址照样能打开，落在经营下面
  assert.deepEqual(here('/sources'), ['经营', '经营 › 数据源'])
  assert.deepEqual(here('/imports'), ['经营', '经营 › 导入文件'])
  assert.deepEqual(here('/imports/rules'), ['经营', '经营 › 导入规则'])
  // 基础版不带小红书内容中心（进阶模块，装了才有 /content）
  assert.deepEqual(here('/content'), [undefined, undefined])
  assert.deepEqual(here('/settings'), ['系统', '系统 › 设置'])
  assert.deepEqual(here('/nope'), [undefined, undefined])
})

test('菜单里的每一页都在 router.tsx 登记过', () => {
  const router = readFileSync(new URL('../src/app/router.tsx', import.meta.url), 'utf8')
  // 'channel/:id' 这样带参数的登记，参数那一段算通配；'*'（找不到页面）不算
  const routes = [...router.matchAll(/path: '([^']+)'/g)].map((m) => m[1]).filter((p) => p !== '*' && p !== '/')
    .map((p) => new RegExp(`^/${p.replace(/:[^/]+/g, '[^/]+')}$`))
  const registered = (to) => to === '/' || routes.some((re) => re.test(to.split('?')[0]))
  const missing = SECTIONS.flatMap((s) => s.pages).map((p) => p.to).filter((to) => !registered(to))
  assert.deepEqual(missing, [])
})

test('模块拿掉以后，空了的分区自动不显示（基础版：只有今日和资料）', () => {
  const basic = NAV.filter((n) => ['今日', '资料'].includes(n.section) || n.key === 'settings')
  const sections = sectionsOf(basic)
  assert.deepEqual(sections.map((s) => s.key), ['今日', '资料', '系统'])
  assert.equal(resolveNav('/channel/tmall', sections).section, undefined)
  // 底栏补满 4 个：先给每个还没有入口的分区一个（资料 → 知识库），再按菜单顺序补；按分区排
  assert.deepEqual(mobileTabs(basic).map((n) => n.key), ['today', 'projects', 'inbox', 'kb'])
})

test('手机底栏补位按分区：拿掉联系人，空出的位置给还没有入口的分区（按分区顺序，这里是助理、资料），每个分区最多先占一个', () => {
  const noClients = NAV.filter((n) => n.key !== 'clients')
  const tabs = mobileTabs(noClients)
  assert.deepEqual(tabs.map((n) => n.key), ['today', 'biz', 'automations', 'kb'])
  assert.deepEqual(tabs.map((n) => n.section), ['今日', '经营', '我的助理', '资料'])
  // 只开今日：今日分区的页面按菜单顺序补满
  assert.deepEqual(mobileTabs(NAV.filter((n) => n.section === '今日')).map((n) => n.key), ['today', 'projects', 'inbox', 'todos'])
})

test('手机底栏的名字：今日 / 客户 / 经营，第四个按分区顺序补（基础版是自动任务；装了放在“内容”分区的模块就是它）', () => {
  assert.deepEqual(mobileTabs().map((n) => n.short ?? n.label), ['驾驶舱', '联系人', '经营', '自动任务'])
  const withContent = [...NAV.slice(0, NAV.findIndex((n) => n.key === 'sources')), { key: 'content', to: '/content', label: '小红书', short: '内容', icon: NAV[0].icon, section: '内容', module: 'xhs' }, ...NAV.slice(NAV.findIndex((n) => n.key === 'sources'))]
  assert.deepEqual(mobileTabs(withContent).map((n) => n.short ?? n.label), ['驾驶舱', '联系人', '经营', '内容'])
})

test('模块开关：关掉的模块从菜单里收起，分区空了就不显示（菜单项的 module 指向模块 id）', () => {
  // 每一项都写了 module（今日、设置一定开着）
  assert.deepEqual(NAV.filter((n) => !n.module).map((n) => n.key), [])
  const off = new Set(['biz', 'data'])
  const nav = navWithModules((id) => !off.has(id))
  // 只开数据源与导入、没开经营：数据源和导入也不出现（跟着经营走，2026-12-08）
  assert.deepEqual(navWithModules((id) => id !== 'biz').filter((n) => ['sources', 'imports'].includes(n.key)), [])
  const sections = sectionsOf(nav)
  assert.deepEqual(sections.map((s) => s.key), ['今日', '客户', '我的助理', '资料', '系统'])
  assert.equal(resolveNav('/channel/tmall', sections).section, undefined)
  assert.deepEqual(mobileTabs(nav).map((n) => n.key), ['today', 'clients', 'automations', 'kb'])
  // 全开 = 原样
  assert.equal(navWithModules(() => true).length, NAV.length)
})

test('菜单项的 module 都是模块开关里登记过的 id（有 shared/modules.ts 时）', async () => {
  const file = new URL('../shared/modules.ts', import.meta.url)
  if (!existsSync(file)) return
  const { MODULE_IDS } = await import(file.href)
  assert.deepEqual(NAV.filter((n) => !MODULE_IDS.includes(n.module)).map((n) => n.key), [])
})

test('分区角标：渠道的异常已算进经营汇总，数据源的异常也挂在经营入口上，都不重复加', () => {
  const o = {
    events: [], todos: { today: [] }, risks: [{}, {}], follow: { dueCount: 10 }, reminders_unread: 3,
    alerts: [{ module: 'biz', channel_id: 'douyin' }, { module: 'biz', channel_id: 'tmall' }, { module: 'biz', channel_id: null }, { module: 'data', channel_id: null }],
  }
  const count = (key) => sectionCount(SECTIONS.find((s) => s.key === key).items, o)
  assert.equal(count('经营'), 4)
  assert.equal(NAV.find((n) => n.key === 'biz').badge(o), 4)
  assert.equal(count('客户'), 10)
  assert.equal(count('今日'), 2) // 只有项目风险是 warn；待办、提醒、日程是安静的数
})

test('手机底栏按分区亮：在分区里任何一页都亮这个分区的入口', () => {
  const tabs = mobileTabs()
  assert.deepEqual(tabs.map((n) => n.key), ['today', 'clients', 'biz', 'automations'])
  assert.equal(activeTab(tabs, resolveNav('/todos'))?.key, 'today')
  assert.equal(activeTab(tabs, resolveNav('/channel/tmall'))?.key, 'biz')
  // 基础版第四个入口是自动任务；资料没有入口，亮「更多」
  assert.equal(activeTab(tabs, resolveNav('/automations'))?.key, 'automations'); assert.equal(activeTab(tabs, resolveNav('/sources'))?.key, 'biz')
  assert.equal(activeTab(tabs, resolveNav('/clients/follow'))?.key, 'clients')
  assert.equal(activeTab(tabs, resolveNav('/kb')), undefined)
})

test('外壳：菜单都从 useNav 取（关掉的模块不出现）；复杂导航收起后只放一级菜单，分组悬停弹出子页面；双层导航的图标栏每页一个图标', () => {
  const read = (name) => readFileSync(new URL(`../src/app/${name}`, import.meta.url), 'utf8')
  for (const name of ['ComplexShell.tsx', 'DualShell.tsx', 'TopShell.tsx', 'SimpleShell.tsx', 'shell-parts.tsx']) {
    const code = read(name)
    assert.match(code, /useNav\(\)/, name)
    assert.doesNotMatch(code, /\b(TOP_SECTIONS|SECTIONS)\b/, name)
    assert.doesNotMatch(code, /resolveNav\(pathname\)/, name)
  }
  const complex = read('ComplexShell.tsx')
  assert.doesNotMatch(complex, /NavLink/)
  // A梦 2026-10-17：复杂导航收起后只显示一级菜单（不分组的页面、每个分组各一个图标），分组悬停弹出浮层选子页面，点图标进组里第一页
  assert.match(complex, /HoverCard/)
  assert.match(complex, /to=\{g\.pages\[0\]\.to\}/)
  const dual = read('DualShell.tsx')
  assert.doesNotMatch(dual, /HoverCard/)
  assert.match(dual, /g\.pages\.map/)
})

test('模块运行时给的菜单项（我关注的有几类出几页）：并进对应分区、排在同一模块的固定项后面、key 重复不加；角标只加给没写过的', async () => {
  const { withDynamicNav, withBadges } = await import('../src/app/nav.ts')
  const icon = () => 'I'
  const base = [...NAV.filter((n) => n.section !== '经营'), { key: 'pa-progress', to: '/progress', label: '进展', icon: 'I', section: '我的助理', module: 'pa' }]
  const extra = [
    { key: 'focus-项目', to: '/focus/项目', label: '项目', icon: 'FolderKanban', section: '我关注的', module: 'pa' },
    { key: 'focus-客户', to: '/focus/客户', label: '客户', section: '我关注的', module: 'pa' },
    { key: 'focus-客户', to: '/focus/客户2', label: '重复', section: '我关注的', module: 'pa' },
    { key: 'bad', to: '/x', label: '没有这个分区', section: '乱写', module: 'pa' },
  ]
  const nav = withDynamicNav(base, extra, icon)
  const secs = sectionsOf(nav)
  assert.deepEqual(secs.map((s) => s.key).slice(0, 2), ['今日', '我关注的'], '“我关注的”紧跟在今日后面')
  assert.deepEqual(secs.find((s) => s.key === '我关注的').pages.map((p) => p.label), ['项目', '客户'])
  assert.ok(secs.some((s) => s.key === '我的助理'))
  assert.equal(nav.filter((n) => n.key === 'focus-客户').length, 1)
  assert.equal(nav.some((n) => n.key === 'bad'), false)
  const r = resolveNav('/focus/客户', secs)
  assert.deepEqual([r.section?.key, r.page?.label], ['我关注的', '客户'])
  const withB = withBadges(nav, { 'pa-progress': 3, todos: 9 })
  assert.equal(withB.find((n) => n.key === 'pa-progress').badge({}), 3)
  const todos = withB.find((n) => n.key === 'todos')
  assert.equal(todos.badge, NAV.find((n) => n.key === 'todos').badge, '自己有角标的不被盖掉')
})

test('模块运行时的菜单项可以接管核心入口（replaces）：装了个人助理、知识库里有项目和客户，驾驶舱的“项目”、“联系人”就不显示', async () => {
  const { withDynamicNav } = await import('../src/app/nav.ts')
  const icon = () => 'I'
  const extra = [
    { key: 'focus-项目', to: '/focus/项目', label: '项目', section: '我关注的', module: 'pa', replaces: 'projects' },
    { key: 'focus-客户', to: '/focus/客户', label: '客户', section: '我关注的', module: 'pa', replaces: 'clients' },
    { key: 'focus-产品', to: '/focus/产品', label: '产品', section: '我关注的', module: 'pa' },
  ]
  const nav = withDynamicNav(NAV, extra, icon)
  assert.equal(nav.some((n) => n.key === 'projects'), false)
  assert.equal(nav.some((n) => n.key === 'clients'), false)
  const secs = sectionsOf(nav)
  assert.deepEqual(secs.find((s) => s.key === '今日').groups.map((g) => [g.label, g.items.map((n) => n.label)]), [[null, ['驾驶舱', '收件箱']], ['任务与日程', ['待办', '日程', '提醒']]])
  assert.equal(secs.some((s) => s.key === '客户'), false, '客户分区空了就不显示')
  assert.deepEqual(secs.find((s) => s.key === '我关注的').pages.map((p) => p.label), ['项目', '客户', '产品'])
  assert.equal(withDynamicNav(NAV, [], icon).some((n) => n.key === 'projects'), true, '没装个人助理照旧')
})

test('驾驶舱：待办、日程、提醒收进一组“任务与日程”，首页、项目、收件箱平铺', () => {
  const s = SECTIONS.find((x) => x.key === '今日')
  assert.equal(s.label, '驾驶舱')
  assert.deepEqual(s.groups.map((g) => [g.label, g.items.map((n) => n.label)]), [[null, ['驾驶舱', '项目', '收件箱']], ['任务与日程', ['待办', '日程', '提醒']]])
})

// ───── 项目类别的子入口（2026-12-09）：类别从知识库来，跟着 /api/overview 的 nav_children（核心的“项目”）或运行时菜单项的 children（“我关注的 › 项目”）进菜单
const KIDS = [
  { to: '/projects', label: '全部项目', end: true, count: 9 },
  { to: '/projects?g=%E5%AE%A2%E6%88%B7', label: '客户', count: 7 },
  { to: '/projects?g=%E5%86%85%E5%AE%B9', label: '内容', count: 2 },
]

test('项目类别：有子入口时“项目”变成一组，下面是全部项目和各类别；没有子入口时和原来一样', () => {
  const plain = sectionsOf(withChildren(NAV, undefined)).find((s) => s.key === '今日')
  assert.deepEqual(plain.groups[0].pages.map((p) => p.label), ['驾驶舱', '项目', '收件箱'])
  assert.deepEqual(sectionsOf(withChildren(NAV, { projects: [] })).find((s) => s.key === '今日').groups[0].pages.map((p) => p.label), ['驾驶舱', '项目', '收件箱'], '空的不算')
  const today = sectionsOf(withChildren(NAV, { projects: KIDS, 'no-such': KIDS })).find((s) => s.key === '今日')
  assert.deepEqual(today.groups.map((g) => g.label), [null, '项目', '其他', '任务与日程'])
  assert.deepEqual(today.groups[1].pages.map((p) => p.label), ['全部项目', '客户', '内容'])
  assert.deepEqual(today.groups[1].pages.map((p) => p.to), KIDS.map((k) => k.to))
  // 搜索、提示里带上“项目”，不然“驾驶舱 › 客户”看不出是项目的类别
  assert.equal(pageTrail(today.groups[1].pages[1]), '驾驶舱 › 项目 › 客户')
  assert.equal(pageTrail(today.groups[1].pages[0]), '驾驶舱 › 全部项目')
  // 类别名里正好带“项目”两个字的（课程项目），照样带上“项目”这一层
  const named = sectionsOf(withChildren(NAV, { projects: [KIDS[0], { to: '/projects?g=x', label: '课程项目' }, KIDS[2]] })).find((s) => s.key === '今日')
  assert.equal(pageTrail(named.groups[1].pages[1]), '驾驶舱 › 项目 › 课程项目')
  // 原来的菜单项没被改（不可变）
  assert.equal(NAV.find((n) => n.key === 'projects').children, undefined)
})

test('项目类别：当前在哪一类看网址参数 g，全站还是只亮一项；别的参数（view、project、embed）不影响', () => {
  const sections = sectionsOf(withChildren(NAV, { projects: KIDS }))
  const at = (path, search) => resolveNav(path, sections, search).page?.label
  assert.equal(at('/projects', ''), '全部项目')
  assert.equal(at('/projects', '?view=list'), '全部项目')
  assert.equal(at('/projects', '?g=%E5%AE%A2%E6%88%B7'), '客户')
  assert.equal(at('/projects', '?view=list&g=%E5%86%85%E5%AE%B9&embed=1'), '内容')
  assert.equal(at('/projects', '?g=%E6%B2%A1%E8%BF%99%E7%B1%BB'), '全部项目', '菜单里没有的类别落在全部项目')
  assert.equal(at('/projects'), '全部项目', '不传参数和原来一样')
  assert.equal(at('/todos', '?g=%E5%AE%A2%E6%88%B7'), '待办')
  assert.equal(resolveNav('/projects', sections, '?g=%E5%AE%A2%E6%88%B7').section.key, '今日')
  // 手机底栏、简单导航按模块亮：在哪一类都亮“项目”
  assert.equal(resolveNav('/projects', sections, '?g=%E5%AE%A2%E6%88%B7').page.item.key, 'projects')
})

test('项目类别：模块运行时给的菜单项（我关注的 › 项目）也能带子入口，接管核心“项目”后只出它那一组', () => {
  const to = '/focus/%E9%A1%B9%E7%9B%AE'
  const dyn = [{ key: 'focus-项目', to, label: '项目', section: '我关注的', module: 'pa', replaces: 'projects',
    children: [{ to, label: '全部项目', end: true }, { to: `${to}?g=%E8%AF%BE%E7%A8%8B`, label: '课程' }, { to: `${to}?more=1`, label: '更多（3 类）' }] }]
  const nav = withChildren(withDynamicNav(NAV, dyn, () => NAV[0].icon), { projects: KIDS })
  const sections = sectionsOf(nav)
  assert.equal(nav.some((n) => n.key === 'projects'), false)
  const focus = sections.find((s) => s.key === '我关注的')
  assert.deepEqual(focus.groups.map((g) => g.label), ['项目'])
  assert.deepEqual(focus.pages.map((p) => p.label), ['全部项目', '课程', '更多（3 类）'])
  assert.equal(resolveNav('/focus/项目', sections, '?g=%E8%AF%BE%E7%A8%8B&o=x').page.label, '课程', '地址里的中文没转码也认')
  assert.equal(resolveNav(to, sections, '?more=1&g=%E5%86%85%E5%AE%B9').page.label, '更多（3 类）')
  assert.equal(resolveNav(to, sections, '?o=06%2Fa.md').page.label, '全部项目')
  assert.equal(pageTrail(focus.pages[1]), '我关注的 › 项目 › 课程')
})

test('四种导航都把网址参数交给 resolveNav（不然点了类别，亮的还是全部项目）', () => {
  for (const f of ['ComplexShell.tsx', 'DualShell.tsx', 'TopShell.tsx', 'SimpleShell.tsx', 'PanelShell.tsx', 'shell-parts.tsx']) {
    const src = readFileSync(new URL(`../src/app/${f}`, import.meta.url), 'utf8')
    const calls = [...src.matchAll(/resolveNav\(([^)]*)\)/g)].map((m) => m[1])
    assert.ok(calls.length > 0, f)
    for (const c of calls) assert.match(c, /search/, `${f}：resolveNav(${c})`)
  }
})

test('模块的菜单项可以另外藏掉核心入口（hides，0.11.1）：装了个人助理，知识库里的类不叫“项目”，驾驶舱下也不再出基础版“项目”；一类都没认出来时原位置是“还没认出项目”', () => {
  const labels = (nav) => sectionsOf(nav).find((s) => s.key === '今日').pages.map((p) => p.label)
  assert.ok(labels(NAV).includes('项目'))
  const custom = withDynamicNav(NAV, [{ key: 'focus-课程项目', to: '/focus/课程项目', label: '课程项目', section: '我关注的', module: 'pa', hides: ['projects'] }], () => NAV[0].icon)
  assert.ok(!labels(custom).includes('项目'), '基础版“项目”不出')
  assert.ok(custom.some((n) => n.key === 'focus-课程项目'))
  const none = withDynamicNav(NAV, [{ key: 'focus-none', to: '/kb-check', label: '还没认出项目', section: '今日', module: 'pa', replaces: 'projects' }], () => NAV[0].icon)
  assert.ok(!none.some((n) => n.key === 'projects'))
  assert.ok(labels(none).includes('还没认出项目'), '原位置所在的分区里换成检查知识库的入口')
})

test('带子入口的类自成一组，后面的类另起“其他”一组（0.12.2）：联系人、产品不再像项目的子类别；前面的、没有子入口时的照旧不分组', () => {
  const icon = () => NAV[0].icon
  const kids = [{ to: '/focus/项目', label: '全部项目', end: true }, { to: '/focus/项目?g=课程', label: '课程' }, { to: '/focus/项目?g=内容', label: '内容项目' }]
  const dyn = (withKids) => [
    { key: 'focus-项目', to: '/focus/项目', label: '项目', section: '我关注的', module: 'pa', replaces: 'projects', ...(withKids ? { children: kids } : {}) },
    { key: 'focus-客户', to: '/focus/客户', label: '联系人', section: '我关注的', module: 'pa', replaces: 'clients' },
    { key: 'focus-产品', to: '/focus/产品', label: '产品', section: '我关注的', module: 'pa' },
  ]
  const groups = (d) => sectionsOf(withDynamicNav(NAV, d, icon)).find((s) => s.key === '我关注的').groups.map((g) => [g.label, g.pages.map((p) => p.label)])
  assert.deepEqual(groups(dyn(true)), [['项目', ['全部项目', '课程', '内容项目']], ['其他', ['联系人', '产品']]])
  assert.deepEqual(groups(dyn(false)), [[null, ['项目', '联系人', '产品']]])
  // 没有子入口的类排在前面：不另起组
  const [p, ...rest] = dyn(true)
  assert.deepEqual(groups([...rest, p]), [[null, ['联系人', '产品']], ['项目', ['全部项目', '课程', '内容项目']]])
})
