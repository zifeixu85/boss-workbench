// 面板地址（?embed=1）在宽窗口里打开（2026-12-14）：Codex 右边面板里的地址被复制到普通浏览器打开时，原来照旧是面板界面、没有导航。
// 认不出是不是 Codex 的面板，只能看窗口：没被别的页面嵌着、宽度不小于 PANEL_MAX_WIDTH 时，按完整工作台显示；窄窗口和被嵌着的照旧是面板。
// 只在打开页面时判断一次，拖宽拖窄不来回换。

export const PANEL_MAX_WIDTH = 1100

export type WindowView = { width: number; framed: boolean }

/** asked：地址或这个标签页要了面板（embed=1）。返回要不要按面板显示 */
export function showAsPanel(asked: boolean, view: WindowView): boolean {
  if (!asked) return false
  return view.framed || view.width < PANEL_MAX_WIDTH
}

/** 打开页面时的窗口；读不到（跨域嵌入时 window.top 会抛错）就当被嵌着 */
export function bootView(): WindowView {
  try { return { width: window.innerWidth, framed: window.top !== window.self } } catch { return { width: 0, framed: true } }
}
