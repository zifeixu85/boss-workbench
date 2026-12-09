// “我关注的”列表页的三个小判断（不读文件，单独放方便测）：按类别分（开头字段优先、子文件夹兜底）、这一页只出本类的提示、整类都没写状态。
// 2026-12-08 实装复杂知识库时定：没有生命周期的类（导航、岗位说明）不报错不刷屏；按子文件夹分了类型的项目能分开看。

// 类别怎么认（字段优先、文件夹兜底、都没有归“未分类”）在 category.ts：和核心 shared/category.ts 是同一份，模块自己带着，能独立安装和测试
export { folderCategory as groupOf, categoryCounts, categoryOf, categoryOrder, categoryNav, UNCATEGORIZED } from './category.ts'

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
