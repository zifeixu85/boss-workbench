// 哆啦示例库的“多平台经营”样表（课堂虚构）：一家虚构的小店「山野茶铺」在五个渠道 30 天的数。
// 哆啦自己不开网店：这是她评估“经营日报助手”这类服务时用的教学样表，只用来让示例工作台的经营模块看得出是干什么的。
// 固定种子，重跑结果完全一样；店名、数字全部虚构，量级按一家小店写（全店一天几千元）。
// 用的地方：demo-sample-dora.mjs（--kb 写成五份平台导出表，--instance 把明细写进工作台并按表导入）。
export const SHOP = '山野茶铺'
export const FROM = '2026-11-09'
export const TO = '2026-12-08'
export const FOLDER = 'data/原始资料/经营样表-山野茶铺'

function rng(seed) {
  let a = seed >>> 0
  const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return { next, between: (lo, hi) => lo + (hi - lo) * next() }
}
const days = (() => { const out = []; for (let t = Date.parse(FROM + 'T00:00:00Z'); t <= Date.parse(TO + 'T00:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out })()
const weekday = (d) => new Date(d + 'T00:00:00Z').getUTCDay()
const r2 = (n) => Math.round(n * 100) / 100

export const warehouses = [
  ['wh_dy', '平台云仓', '抖店的两款走平台仓，发货快，入仓要提前约'],
  ['wh_main', '自家小仓', '天猫、小红书店、视频号小店从这里发'],
  ['wh_store', '门店', '店里的货架'],
]
// [编号, 名称, 分类, 规格, 零售价]
export const skus = [
  ['sku_sy_xiaoguan', '山野白茶 · 便携小罐', '白茶', '50g 小罐', 59],
  ['sku_sy_laobai', '老白茶饼', '白茶', '200g 饼', 168],
  ['sku_sy_guihua', '桂花白茶', '花草茶', '80g 罐装', 69],
  ['sku_sy_meigui', '玫瑰红茶包', '花草茶', '20 袋', 49],
  ['sku_sy_yancha', '岩茶品鉴装', '岩茶', '4 泡', 88],
  ['sku_sy_gaiwan', '白瓷盖碗', '茶具', '120ml', 79],
  ['sku_sy_gongdao', '玻璃公道杯', '茶具', '220ml', 45],
]
const price = Object.fromEntries(skus.map((s) => [s[0], s[4]]))

export const channels = [
  { id: 'douyin', name: '抖店', kind: '线上', wh: 'wh_dy', base: 2600, weekend: 1.2, aov: 86, conv: 2.4, refund: 4.0, newShare: 0.7, adShare: 0.16, roi: 2.9,
    traffic: [['直播', 0.42], ['短视频', 0.33], ['商城', 0.15], ['搜索', 0.1]], mix: [['sku_sy_xiaoguan', 0.46], ['sku_sy_guihua', 0.2], ['sku_sy_meigui', 0.18], ['sku_sy_gongdao', 0.08], ['sku_sy_laobai', 0.08]], ads: [['千川 · 小罐爆款', 0.65, 0.9], ['千川 · 直播间引流', 0.35, 1.1]] },
  { id: 'tmall', name: '天猫', kind: '线上', wh: 'wh_main', base: 1900, weekend: 1.1, aov: 142, conv: 3.1, refund: 2.6, newShare: 0.5, adShare: 0.14, roi: 3.2,
    traffic: [['搜索', 0.42], ['推荐', 0.24], ['推广', 0.24], ['会员', 0.1]], mix: [['sku_sy_laobai', 0.34], ['sku_sy_yancha', 0.22], ['sku_sy_xiaoguan', 0.18], ['sku_sy_gaiwan', 0.14], ['sku_sy_guihua', 0.12]], ads: [['秋冬白茶', 0.6, 1.2], ['店铺拉新', 0.4, 0.8]] },
  { id: 'xhs', name: '小红书店', kind: '线上', wh: 'wh_main', base: 1500, weekend: 1.2, aov: 118, conv: 2.2, refund: 3.0, newShare: 0.64, adShare: 0.1, roi: 2.6,
    traffic: [['笔记', 0.56], ['搜索', 0.22], ['店铺', 0.14], ['直播', 0.08]], mix: [['sku_sy_meigui', 0.26], ['sku_sy_guihua', 0.22], ['sku_sy_gongdao', 0.2], ['sku_sy_gaiwan', 0.18], ['sku_sy_xiaoguan', 0.14]], ads: [['聚光 · 笔记加热', 1, 0.7]] },
  { id: 'wechat', name: '视频号小店', kind: '线上', wh: 'wh_main', base: 900, weekend: 1.25, aov: 136, conv: 3.4, refund: 2.0, newShare: 0.35, adShare: 0.08, roi: 2.8,
    traffic: [['直播', 0.4], ['短视频', 0.22], ['私域', 0.38]], mix: [['sku_sy_laobai', 0.36], ['sku_sy_yancha', 0.28], ['sku_sy_xiaoguan', 0.2], ['sku_sy_gaiwan', 0.16]], ads: [['直播加热', 1, 0.6]] },
  { id: 'store', name: '门店', kind: '门店', wh: 'wh_store', base: 1300, weekend: 1.6, aov: 172, conv: 36, refund: 0.5, newShare: 0.24, adShare: 0, roi: 0,
    traffic: [['会员复购', 0.42], ['路过进店', 0.34], ['朋友介绍', 0.14], ['线上引流', 0.1]], mix: [['sku_sy_laobai', 0.3], ['sku_sy_yancha', 0.26], ['sku_sy_gaiwan', 0.16], ['sku_sy_xiaoguan', 0.14], ['sku_sy_gongdao', 0.08], ['sku_sy_guihua', 0.06]], ads: [] },
]

/** 小红书店 12/6 起的那批公道杯用普通纸箱发的，到货磕坏：退款多出来的那一块（演示“哪里不对劲”） */
const BROKEN_FROM = '2026-12-06'

/** 全部明细：每天每渠道一行，加商品、流量来源、退款原因、推广计划 */
export function build() {
  const daily = [], products = [], traffic = [], refunds = [], ads = []
  for (const ch of channels) {
    const R = rng(20261209 + ch.id.length * 97 + ch.base)
    for (const date of days) {
      const wd = weekday(date)
      const weekend = wd === 0 || wd === 6 ? ch.weekend : 1
      const promo = ch.kind === '线上' && date >= '2026-12-05' ? 1.15 : 1 // 双十二预热
      const gmv0 = ch.base * weekend * promo * R.between(0.86, 1.14)
      const orders = Math.max(3, Math.round(gmv0 / (ch.aov * R.between(0.94, 1.06))))
      const visitors = Math.round(orders / (ch.conv / 100) * R.between(0.92, 1.08))
      // 商品：按占比拆成件数，成交额 = 各商品件数 × 零售价（对得上）
      let gmv = 0
      for (const [sku, share] of ch.mix) {
        const units = Math.max(0, Math.round((gmv0 * share * R.between(0.85, 1.15)) / price[sku]))
        if (!units) continue
        products.push({ date, channel_id: ch.id, sku_id: sku, units, gmv: units * price[sku] })
        gmv += units * price[sku]
      }
      const broken = ch.id === 'xhs' && date >= BROKEN_FROM
      let refund_orders = R.next() < ch.refund / 100 * orders ? 1 : 0
      let refund_amount = 0
      if (refund_orders) {
        const sku = ch.mix[Math.floor(R.next() * ch.mix.length)][0]
        const reason = ['不想要了', '口味不喜欢', '物流太慢'][Math.floor(R.next() * 3)]
        refunds.push({ date, channel_id: ch.id, reason, sku_id: sku, orders: 1, amount: price[sku], batch: null })
        refund_amount += price[sku]
      }
      if (broken) {
        const n = 3 + Math.floor(R.next() * 2)
        refunds.push({ date, channel_id: ch.id, reason: '运输破损', sku_id: 'sku_sy_gongdao', orders: n, amount: n * price.sku_sy_gongdao, batch: '12/4 发货' })
        refund_orders += n; refund_amount += n * price.sku_sy_gongdao
      }
      const ad_spend = ch.adShare ? Math.round(ch.base * ch.adShare * R.between(0.9, 1.1)) : 0
      const ad_gmv = ad_spend ? Math.round(ad_spend * ch.roi * R.between(0.88, 1.12)) : 0
      const buyers = orders
      const new_buyers = Math.round(buyers * ch.newShare * R.between(0.9, 1.1))
      daily.push({ date, channel_id: ch.id, gmv, orders, visitors, refund_amount, refund_orders, ad_spend, ad_gmv, new_buyers, old_buyers: Math.max(0, buyers - new_buyers) })
      let left = visitors
      ch.traffic.forEach(([source, share], i) => { const v = i === ch.traffic.length - 1 ? left : Math.round(visitors * share); left -= v; traffic.push({ date, channel_id: ch.id, source, visitors: Math.max(0, v) }) })
      for (const [campaign, share, bid] of ch.ads) {
        const spend = r2(ad_spend * share)
        ads.push({ date, channel_id: ch.id, campaign, spend, clicks: Math.round(spend / (bid * 0.78)), gmv: r2(ad_gmv * share), bid })
      }
    }
  }
  return { daily, products, traffic, refunds, ads }
}

// 库存：[商品, 仓库, 现有, 在路上]。抖店云仓的小罐只够卖两三天（演示“货快断了”）
export const inventory = [
  ['sku_sy_xiaoguan', 'wh_dy', 48, 0], ['sku_sy_guihua', 'wh_dy', 160, 0], ['sku_sy_meigui', 'wh_dy', 210, 0],
  ['sku_sy_xiaoguan', 'wh_main', 260, 0], ['sku_sy_laobai', 'wh_main', 140, 60], ['sku_sy_guihua', 'wh_main', 180, 0], ['sku_sy_meigui', 'wh_main', 240, 0], ['sku_sy_yancha', 'wh_main', 120, 0], ['sku_sy_gaiwan', 'wh_main', 90, 0], ['sku_sy_gongdao', 'wh_main', 70, 0],
  ['sku_sy_laobai', 'wh_store', 36, 0], ['sku_sy_yancha', 'wh_store', 40, 0], ['sku_sy_gaiwan', 'wh_store', 22, 0], ['sku_sy_xiaoguan', 'wh_store', 30, 0], ['sku_sy_gongdao', 'wh_store', 18, 0], ['sku_sy_guihua', 'wh_store', 24, 0],
]
// 运营动作：[编号, 时刻, 渠道, 谁, 类型, 做了什么]
export const ops = [
  ['op_sy_1', '2026-12-02T10:20', 'xhs', '店长', '活动', '小红书店那篇“公道杯怎么选”的笔记开始加热'],
  ['op_sy_2', '2026-12-04T16:40', 'xhs', '店长', '发货', '气泡柱用完了，12/4 这批公道杯改用普通纸箱发'],
  ['op_sy_3', '2026-12-05T09:00', null, '店长', '活动', '双十二预热开始，线上四个渠道同价'],
  ['op_sy_4', '2026-12-07T11:30', 'douyin', '店长', '库存', '抖店云仓的小罐只剩几十罐，下一批还没约入仓'],
]
// 数据源：[编号, 名称, 渠道, 推广叫什么]
export const sources = [
  ['src_douyin', '抖店 · 经营数据导出', 'douyin'], ['src_tmall', '天猫 · 生意参谋导出', 'tmall'], ['src_xhs_shop', '小红书店 · 千帆后台导出', 'xhs'],
  ['src_wechat', '视频号小店 · 微信小店后台导出', 'wechat'], ['src_store', '门店 · 收银系统日汇总', 'store'],
]

const y = (s) => s.slice(0, 4), m = (s) => s.slice(5, 7), d = (s) => s.slice(8, 10)
const money = (n) => n.toFixed(2)
const comma = (n, dp = 2) => n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const csv = (rows) => '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
const span = `${FROM.replaceAll('-', '')}-${TO.replaceAll('-', '')}`

/** 五份平台导出表（各家后台的表头叫法和日期写法都不一样，工作台导入时自己认）：[渠道, 文件名, 内容] */
export function csvFiles(daily = build().daily) {
  const of = (ch) => daily.filter((r) => r.channel_id === ch)
  const note = `（示例数据，数字全部虚构）`
  return [
    ['douyin', `抖店_罗盘经营数据_${span}.csv`, csv([
      ['抖店罗盘 · 经营 · 核心数据（按日）'], [`店铺：${SHOP}官方旗舰店${note}`], [`时间范围：${FROM.replaceAll('-', '/')} - ${TO.replaceAll('-', '/')}`], [],
      ['日期', '成交金额', '成交订单数', '商品访客数', '退款金额', '退款订单数', '千川消耗', '千川成交金额', '新客数', '老客数'],
      ...of('douyin').map((r) => [`${y(r.date)}/${m(r.date)}/${d(r.date)}`, `¥${comma(r.gmv)}`, r.orders, comma(r.visitors, 0), `¥${comma(r.refund_amount)}`, r.refund_orders, comma(r.ad_spend), comma(r.ad_gmv), r.new_buyers, r.old_buyers]),
    ])],
    ['tmall', `天猫_生意参谋取数_店铺日报_${span}.csv`, csv([
      ['生意参谋 · 取数 · 店铺整体日报'], [`店铺名称：${SHOP}旗舰店${note}`], [`统计时间：${FROM} ~ ${TO}`], [],
      ['统计日期', '访客数', '支付金额', '支付子订单数', '成功退款金额', '成功退款子订单数', '万相台无界花费', '万相台无界成交金额', '支付新买家数', '支付老买家数'],
      ...of('tmall').map((r) => [r.date.replaceAll('-', ''), r.visitors, money(r.gmv), r.orders, money(r.refund_amount), r.refund_orders, money(r.ad_spend), money(r.ad_gmv), r.new_buyers, r.old_buyers]),
    ])],
    ['xhs', `小红书店_千帆店铺数据_${span}.csv`, csv([
      ['小红书千帆 · 数据 · 店铺概览'], [`店铺：${SHOP}${note}`], [`日期：${FROM} 至 ${TO}`], [],
      ['日期', '支付金额(元)', '支付订单数', '店铺访客数', '退款金额(元)', '退款订单数', '聚光消耗(元)', '聚光成交金额(元)', '首购人数', '复购客数'],
      ...of('xhs').map((r) => [`${y(r.date)}年${m(r.date)}月${d(r.date)}日`, comma(r.gmv), r.orders, r.visitors, comma(r.refund_amount), r.refund_orders, comma(r.ad_spend), comma(r.ad_gmv), r.new_buyers, r.old_buyers]),
    ])],
    ['wechat', `视频号小店_经营数据_${span}.csv`, csv([
      ['微信小店 · 数据 · 经营数据'], [`小店名称：${SHOP}${note}`], [`时间：${FROM} 至 ${TO}`], [],
      ['日期', '成交金额（元）', '成交订单数', '访问人数', '退款金额（元）', '退款订单数', '加热花费（元）', '加热带来成交（元）', '新客户数', '老客户数'],
      ...of('wechat').map((r) => [r.date, money(r.gmv), r.orders, r.visitors, money(r.refund_amount), r.refund_orders, money(r.ad_spend), money(r.ad_gmv), r.new_buyers, r.old_buyers]),
    ])],
    ['store', `门店_收银日汇总_${span}.csv`, csv([
      ['门店 · 收银系统 · 营业日汇总'], [`门店：${SHOP}${note}`], [`营业日期：${FROM} 至 ${TO}`], [],
      ['日期', '成交金额', '订单数', '进店人数', '退款金额', '退款订单数', '新客数', '老客数'],
      ...of('store').map((r) => [r.date, money(r.gmv), r.orders, r.visitors, money(r.refund_amount), r.refund_orders, r.new_buyers, r.old_buyers]),
    ])],
  ]
}

/** 样表文件夹里的说明 */
export function readme(daily = build().daily) {
  const total = Math.round(daily.reduce((a, r) => a + r.gmv, 0))
  const last = daily.filter((r) => r.date === TO)
  return `# 经营样表 · ${SHOP}（课堂虚构）

哆啦自己不开网店。这五份是她评估“给开网店的小老板做经营日报助手”时用的教学样表：一家虚构的小店「${SHOP}」在抖店、天猫、小红书店、视频号小店、门店五个渠道 ${FROM} 到 ${TO} 的每日数据。店名和数字全部虚构，只用来让工作台的“经营”模块看得出是干什么的。

| 文件 | 是哪家后台的表 | 日期怎么写 |
|---|---|---|
${csvFiles(daily).map(([ch, name]) => `| ${name} | ${channels.find((c) => c.id === ch).name} | ${{ douyin: '2026/11/09', tmall: '20261109', xhs: '2026年11月09日', wechat: '2026-11-09', store: '2026-11-09' }[ch]} |`).join('\n')}

- 量级：五个渠道 30 天合计约 ${Math.round(total / 10000 * 10) / 10} 万元；${TO.slice(5).replace('-', '/')} 当天合计 ${Math.round(last.reduce((a, r) => a + r.gmv, 0)).toLocaleString('en-US')} 元、${last.reduce((a, r) => a + r.orders, 0)} 单。
- 里面埋了两件“不对劲”的事，方便看工作台怎么提醒：小红书店 12/6 起退款变多（12/4 那批玻璃公道杯用普通纸箱发，到货磕坏）；抖店云仓的便携小罐只够卖两三天。
- 在工作台里怎么看：打开“经营”模块以后，把这几份表拖进“数据 › 导入”，认表、对字段、预览都是现成的；或者让 AI 运行示例库补数脚本（见根目录《示例库说明》）。
`
}
