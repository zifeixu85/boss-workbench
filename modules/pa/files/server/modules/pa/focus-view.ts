// “我关注的”列表页的三个小判断（不读文件，单独放方便测）：按子文件夹分组、这一页只出本类的提示、整类都没写状态。
// 2026-12-08 实装复杂知识库时定：没有生命周期的类（导航、岗位说明）不报错不刷屏；按子文件夹分了类型的项目能分开看。

/** 对象在类文件夹下面的哪个子文件夹里（“项目/课程项目/秋季课/README.md”是“课程项目”）；直接放在类文件夹里的是空串 */
export function groupOf(path: string, folder: string, patterns: string[] = []): string {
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

/** 分组及各有几个：至少有两个组（直接放的算“没分组”一组）才分，否则返回 null，页面不出这一排 */
export function groupCounts(groups: string[]): Record<string, number> | null {
  const counts: Record<string, number> = {}
  for (const g of groups) counts[g] = (counts[g] ?? 0) + 1
  const names = Object.keys(counts)
  return names.length >= 2 && names.some(Boolean) ? counts : null
}

/** 这一页该出的提示：点了别的类名、没点本类的不出（比如“学员”页不出“关注模块”的状态对照提示）；没点名哪一类的照出 */
export function ownProblems(problems: string[], name: string, others: string[]): string[] {
  const mine = `“${name}”`
  // 名字互相包含时（“项目”和“课程项目”）按带引号的全名认，不会串
  const foreign = others.filter((o) => o !== name).map((o) => `“${o}”`)
  return problems.filter((p) => p.includes(mine) || !foreign.some((f) => p.includes(f)))
}

/** 整类没有一个对象写了状态：当成不分状态的一类（资料导航、岗位说明），页面不出状态列和阶段页签 */
export const statusFree = (statuses: string[]) => statuses.length > 0 && statuses.every((s) => !s)

/** 自定义的一类没写状态对照：只有真有对象写了对不上阶段的状态时才提示，而且只在这一类的页面上 */
export const statusMapHint = (name: string) => `“${name}”是自定义的一类，没有默认叫法：有对象写了状态但对不到阶段。在知识库登记“我关注的”表的“状态对照”里写清每个状态归哪个阶段（比如“报名=未开始；在读=进行中；毕业=已结束”）`
