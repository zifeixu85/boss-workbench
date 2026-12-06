// 按电脑平台显示快捷键（Windows 10 内测反馈：搜索框在 Windows 上也写着 Mac 的 ⌘K）。
// 不引 React、不直接读全局 navigator，好测：页面里传 navigator 进来，测试传假的。

/** 只取判断平台要用的两个字段；新浏览器有 userAgentData.platform，老的只有 navigator.platform */
export type NavLike = { userAgentData?: { platform?: string } | null; platform?: string } | null | undefined

/** 是不是苹果电脑（Mac；iPad / iPhone 接键盘时也用 ⌘）。拿不到平台信息时按非 Mac 处理，显示 Ctrl */
export function isApplePlatform(nav: NavLike): boolean {
  const p = nav?.userAgentData?.platform || nav?.platform || ''
  return /mac|iphone|ipad|ipod/i.test(p)
}

/** 修饰键的显示：Mac 是 ⌘，Windows / Linux 是 Ctrl */
export function modKeyLabel(nav: NavLike): string {
  return isApplePlatform(nav) ? '⌘' : 'Ctrl'
}

/** 组合键的显示：Mac 写成“⌘K”，其他写成“Ctrl K” */
export function shortcutLabel(key: string, nav: NavLike): string {
  return isApplePlatform(nav) ? `⌘${key}` : `Ctrl ${key}`
}

/** 当前浏览器（服务端渲染或测试里没有 navigator 时按非 Mac） */
export function currentNav(): NavLike {
  return typeof navigator === 'undefined' ? undefined : (navigator as unknown as NavLike)
}

/**
 * 是不是“⌘ / Ctrl + 某个字母”：Mac 按 ⌘，Windows / Linux 按 Ctrl，两个都认（Windows 上 Ctrl+K 也要能打开搜索）。
 * 按着 Alt 的不算；键盘布局或输入法让 e.key 不是字母时，退回看物理键位 e.code（KeyK）。
 */
export function isModLetter(e: { key?: string; code?: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; isComposing?: boolean }, letter: string): boolean {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing) return false
  const l = letter.toLowerCase()
  return (e.key ?? '').toLowerCase() === l || e.code === `Key${l.toUpperCase()}`
}
