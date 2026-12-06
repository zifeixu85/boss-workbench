// 日程类型在界面上怎么列（Windows 10 内测反馈：日程页图例还写着旧茶社示例的“品鉴”“送货”）。
// 数据里的类型（shared/schema.ts 的 EVENT_KINDS）不动：老数据、旧示例库里的“品鉴”“送货”照样能存、能显示颜色；
// 只是新建时不再列出来，图例也只在这段时间真有这类日程时才显示。不引 React，好测。

/** 通用的几种：谁家都用得上（哆啦见远山科技周总是“会面”，和小满定测试范围是“内部”，自己去黑客松是“个人”） */
export const COMMON_EVENT_KINDS = ['会面', '内部', '个人'] as const

/** 图例里一直显示的：通用的几种 + 从你自己的日历同步来的“日历” */
const ALWAYS_IN_LEGEND: readonly string[] = [...COMMON_EVENT_KINDS, '日历']

/** 新建、改类型时可选的：通用的几种；这条日程本来就是别的类型（比如老数据里的“品鉴”）就把它也留着，不让它被悄悄换掉 */
export function eventKindChoices(current?: string | null): string[] {
  const base: string[] = [...COMMON_EVENT_KINDS]
  return current && !base.includes(current) ? [...base, current] : base
}

/** 图例显示哪几种、按什么顺序：按颜色表的顺序，通用的几种和“日历”一直在，其余的只在 kinds（这段时间日程用到的类型）里出现过才列 */
export function legendKinds(colorOrder: readonly string[], kinds: Iterable<string>): string[] {
  const used = new Set(kinds)
  return colorOrder.filter((k) => ALWAYS_IN_LEGEND.includes(k) || used.has(k))
}
