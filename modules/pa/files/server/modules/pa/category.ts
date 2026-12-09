// 项目类别（2026-12-09 A梦 定：“有可能别人会根据文件夹去分类，也有可能根据字段分类”）。两种来源都认：
//   按字段：项目文件开头写的 分组 / 业务线 / 工作 / 领域 / 分类 / 类别（前三个是老板知识库索引脚本 scripts/index.mjs 已经在认的，
//           “领域”是新结构 工作/<领域>/<事项>/ 的叫法，后两个是常见说法）。按这个顺序取第一个写了值的。“类型”是对象类型（项目、客户），不当类别。
//   按文件夹：项目文件在类文件夹下面的哪个分组文件夹里（06-在办的事/客户/甲.md 是“客户”；工作/<领域>/<事项>/README.md 是领域名）。
// 两个都有时字段优先、文件夹兜底；都没有的归“未分类”，不丢项目。类别名照知识库里写的用，不翻译、不合并。
// 纯函数，不读文件：核心的项目页（server/services/project-category.ts）和个人助理的“我关注的”（模块里带同一份副本）共用。

/** 认哪些字段，按顺序取第一个写了值的 */
export const CATEGORY_FIELDS = ['分组', '业务线', '工作', '领域', '分类', '类别'] as const
export const UNCATEGORIZED = '未分类'
/** 导航里最多列几个类别；再多的收进“更多”（页面上的页签照样列全） */
export const NAV_CATEGORY_MAX = 8
/** 筛选状态放在网址参数里：?g=<类别名> */
export const CATEGORY_PARAM = 'g'

export type Category = { name: string; from: '字段' | '文件夹' | '' }
export type CategoryLink = { to: string; label: string; end?: boolean; count?: number }

/** 字段里写的值：去掉引号和双链的壳（[[工作/产品实验|实验]] → 实验），别的原样 */
function clean(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return ''
  const text = raw.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim()
  const link = text.match(/^\[\[([^\]]+)\]\]$/)
  if (!link) return text
  const [target, alias] = link[1].split('|')
  return (alias ?? target.split('/').filter(Boolean).pop() ?? '').replace(/\.md$/i, '').trim()
}

/** 开头的字段里写的类别；没写是空串 */
export function fieldCategory(fields: Record<string, unknown> = {}): string {
  for (const key of CATEGORY_FIELDS) {
    const v = clean(fields[key])
    if (v) return v
  }
  return ''
}

/** 对象在类文件夹下面的哪个分组文件夹里（“项目/课程项目/秋季课/README.md”是“课程项目”）；直接放在类文件夹里的是空串 */
export function folderCategory(path: string, folder: string, patterns: string[] = []): string {
  const base = folder.replace(/\/+$/, '')
  // 文件夹登记成 .（知识库根目录）的：路径前面没有类文件夹这一段
  const root = base === '.' || base === ''
  if (!root && !path.startsWith(`${base}/`)) return ''
  const segs = (root ? path : path.slice(base.length + 1)).split('/')
  const file = (segs.pop() ?? '').toLowerCase()
  // 文件夹式的对象：对象自己的文件夹不算分组。README.md 一定是；“文件怎么认”里写明了文件名的（比如 */*/项目总览.md）也是
  const fixed = patterns.map((p) => p.split('/').pop() ?? '').filter((n) => n && !n.includes('*')).map((n) => n.toLowerCase())
  if (file === 'readme.md' || fixed.includes(file)) segs.pop()
  return segs.join('/')
}

/** 一个项目的类别：字段优先、文件夹兜底，都没有归“未分类” */
export function categoryOf(input: { fields?: Record<string, unknown>; path?: string; folder?: string; patterns?: string[] }): Category {
  const byField = fieldCategory(input.fields)
  if (byField) return { name: byField, from: '字段' }
  const byFolder = input.path && input.folder !== undefined ? folderCategory(input.path, input.folder, input.patterns) : ''
  if (byFolder) return { name: byFolder, from: '文件夹' }
  return { name: UNCATEGORIZED, from: '' }
}

/** 各类别有几个：至少两个类别才分（“未分类”也算一个），否则返回 null——导航不出子入口、页面不出那一排 */
export function categoryCounts(names: string[]): Record<string, number> | null {
  const counts: Record<string, number> = {}
  for (const n of names) counts[n || UNCATEGORIZED] = (counts[n || UNCATEGORIZED] ?? 0) + 1
  return Object.keys(counts).length >= 2 ? counts : null
}

/** 类别的顺序：项目多的在前，一样多按名字；“未分类”排最后 */
export function categoryOrder(counts: Record<string, number>): string[] {
  return Object.keys(counts).sort((a, b) => Number(a === UNCATEGORIZED) - Number(b === UNCATEGORIZED) || counts[b] - counts[a] || a.localeCompare(b, 'zh'))
}

/** 导航“项目”下面的子入口：全部 + 各类别；类别多于上限时只列前几个，其余收进“更多”（去项目页，页面上的页签列全）。不分类时返回空 */
/** 导航分区的名字（src/app/nav.ts 的 SECTION_META，“今日”显示成“驾驶舱”）：类别叫这些名字时在导航上容易被当成分区 */
export const NAV_SECTION_NAMES = ['驾驶舱', '今日', '我关注的', '客户', '经营', '内容', '我的助理', '数据', '资料', '系统']
/** 类别和分区、别的类撞名时导航上怎么写（0.12.2，A梦 2026-12-09 指出“内容、产品看着不像项目的类别”）：后面带上所属的类名，
 *  “内容”写成“内容项目”；已经以类名结尾的（客户项目）和没撞名的不动。只改导航上的字，地址和页面里的类别名不变 */
export const clashLabel = (owner: string, taken: string[]) => (name: string): string =>
  (taken.includes(name) && name !== owner && !name.endsWith(owner) ? `${name}${owner}` : name)

export function categoryNav(base: string, counts: Record<string, number> | null, allLabel: string, max = NAV_CATEGORY_MAX, label: (name: string) => string = (n) => n): CategoryLink[] {
  if (!counts) return []
  const order = categoryOrder(counts)
  const total = order.reduce((sum, k) => sum + counts[k], 0)
  // 只多出一个时直接列出来，不为一个类别单出“更多”
  const shown = order.length > max + 1 ? order.slice(0, max) : order
  const rest = order.slice(shown.length)
  return [
    { to: base, label: allLabel, end: true, count: total },
    ...shown.map((name) => ({ to: `${base}?${CATEGORY_PARAM}=${encodeURIComponent(name)}`, label: label(name), count: counts[name] })),
    ...(rest.length ? [{ to: `${base}?more=1`, label: `更多（${rest.length} 类）`, count: rest.reduce((sum, k) => sum + counts[k], 0) }] : []),
  ]
}
