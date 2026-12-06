// 今日页“数据异常提醒”这一块什么时候占位。不引 React，好测。
// 经营（biz）开着：没提醒也显示，空状态告诉老板退款、推广、库存都查过了。
// 只开着数据（data）模块（比如装小红书时带开的）：空状态讲的退款、推广、库存和他无关，没提醒就不渲染，免得今日页底部空一大块；
// 真有数据源没按时更新、导入失败的提醒时照样显示。

export function showAlertsPanel(mods: { biz: boolean; data: boolean }, alertCount: number): boolean {
  if (mods.biz) return true
  return mods.data && alertCount > 0
}
