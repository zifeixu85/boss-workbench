// 仅供哆啦课堂演示（航海家个人助理大课 12/9）：给已经灌过哆啦演示数据、装了大客户管理的演示工作台，加几位虚构的大客户。
// 人物、公司、往来、生日、喜好和金额全部虚构，不写电话。原来的三位联系人（远山、青禾、云栖）改回普通联系人，
// 这样“联系人”和“大客户”看得出区别：联系人只有基础信息，大客户多了决策人、喜好、重要日子、商机、应收、关怀。
// 用法：node scripts/demo-accounts-dora.mjs --instance /绝对路径/演示库 --demo [--app /绝对路径/程序]
// 重复跑不会重复加：这几位大客户的编号是固定的，先清掉自己上次写的再写。保护规则沿用 demo-guard.mjs。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { makeSafe, resolveInstance } from './demo-guard.mjs'

const DAY = '2026-12-09'
const NOW = new Date(`${DAY}T08:30:00+08:00`).toISOString()
const OWNER = '哆啦'
export const PLAIN = ['远山科技', '青禾教育', '云栖民宿']

/** 每位大客户：基础资料 + 事实 + 喜好 + 日子 + 往来 + 答应的事 + 商机 + 应收 + 关怀 */
export const accounts = [
  {
    id: 'c_ka_hengchuan', name: '恒川大药房', label: '区域连锁药房 · 86 家门店', stage: '报价中', segment: '连锁零售', city: '杭州',
    contact: '林薇', title: '运营总监', decision: '陈董拍板，只听林薇的汇报；信息部老邵管系统对接', source: '转介绍', source_detail: '远山科技周总介绍', since: '2026-10-21',
    last: '2026-12-05', next: '2026-12-10', step: '12/10 给林薇报价的两档说明，她 12/12 带去给陈董看', owner: OWNER, waiting: null,
    tags: ['大客户', '报价中', '转介绍'], oneLine: '门店店员知识助手：新品、医保政策、用药问答，先在 10 家店试点',
    facts: [
      ['身份与决策', '陈董拍板，但不参加日常沟通；林薇（运营总监）是推动的人，她的意见基本就是结论；信息部老邵负责系统对接，担心增加工作量。', '2026-11-06'],
      ['真实诉求', '店员流动大，新人三个月内答不好用药和医保问题；想让新人上岗第一周就能查到标准说法。', '2026-11-06'],
      ['真实诉求', '陈董要看“试点 10 家店的投诉有没有少”，不看功能清单。', '2026-11-20'],
      ['决策信号', '林薇主动要了两档报价（10 家试点 / 全部门店），说明在往预算走。', '2026-12-05'],
      ['执行条件', '药品说明只能用他们自己审过的资料；涉及处方药的一律提示“请问执业药师”。', '2026-11-20'],
      ['沟通摘要', '12/5 电话：试点范围定 10 家店；报价 12/10 前给，林薇 12/12 向陈董汇报。', '2026-12-05'],
    ],
    traits: [
      ['口味', '只喝手冲咖啡，不喝奶茶；晚上不喝茶', '11/6 面谈'], ['包装', '材料要一页纸能讲清，她要转给陈董', '11/20 电话'],
      ['送礼对象', '林薇本人；女儿上小学二年级，喜欢绘本', '11/6 面谈'], ['禁忌', '不要在周一上午约她（门店周会）；别提她前东家', '11/20 电话'],
      ['习惯', '重要的事先发文字再打电话；晚上 9 点后回消息', '12/5 电话'], ['顾虑', '怕店员不用，上一个系统就是这么黄的', '11/6 面谈'], ['顾虑', '老邵担心对接占他的人手', '11/20 电话'],
    ],
    dates: [['--12-21', '林薇生日', '生日', '林薇', '她自己说的，射手座'], ['2026-12-12', '林薇向陈董汇报试点方案', '公司节点', '林薇、陈董', '报价要在这之前到'], ['--03-18', '恒川店庆', '纪念日', '恒川大药房', '每年这天全员大会']],
    logs: [
      ['2026-10-21', '微信', '周总', '远山周总把林薇的微信推过来，说她们在找人做店员助手。'],
      ['2026-11-06', '面谈', '林薇', '第一次见面：讲了店员流动和新人培训的事；她怕店员不用。答应一周内给一页纸的思路。'],
      ['2026-11-20', '电话', '林薇、老邵', '过了一页纸思路；老邵问对接要他出多少人。定下先试点，不动收银系统。'],
      ['2026-12-05', '电话', '林薇', '试点范围定 10 家店；她要两档报价，12/12 带去给陈董。'],
    ],
    promises: [['12/10 前给两档报价的说明（10 家试点 / 全部门店）', '2026-12-10', '林薇', '2026-12-05'], ['给老邵一页“对接只要他做什么”的清单', '2026-12-11', '老邵', '2026-11-20']],
    deals: [['门店知识助手 · 10 家店试点', '报价中', 12, '2026-12-20'], ['门店知识助手 · 全部门店', '需求确认', 46, '2027-03-31']],
    receivables: [],
    care: [['林薇生日', '2026-12-21', '一小袋手冲咖啡豆 + 手写卡片', '林薇，生日快乐。上次你说晚上不喝茶，这袋豆子是浅烘的，早上喝正好。试点的事不急着回，过完生日再说。', '建议', '她只喝手冲；别送贵的，她会不好意思收']],
  },
  {
    id: 'c_ka_beichen', name: '北辰物流', label: '华东干线物流 · 年框客户', stage: '合作中', segment: '物流', city: '苏州',
    contact: '赵凯', title: '信息部经理', decision: '孙总（副总）签字；赵凯提需求、验收；财务何姐管付款节点', source: '老客户', source_detail: '2025 年黑客松认识', since: '2025-11-03',
    last: '2026-11-28', next: '2026-12-09', step: '今天问何姐二期尾款的付款排期；年框 1/15 到期，12 月底前约孙总聊续约', owner: '小满', waiting: '对方',
    tags: ['大客户', '年框', '续约'], oneLine: '调度问答助手一期、二期已交付；年框 1/15 到期，在谈续约和客服助手',
    facts: [
      ['身份与决策', '孙总（副总）签字，一年见两三次；赵凯是日常对接和验收的人；财务何姐管付款，流程走得慢但不赖账。', '2026-03-12'],
      ['真实诉求', '调度员夜班问得最多的是线路时效和异常处理，想让助手先答、调度长再确认。', '2025-11-20'],
      ['真实诉求', '续约时想把客服也接进来：货主催件的问法太多，客服记不住口径。', '2026-11-28'],
      ['决策信号', '赵凯说“明年预算已经报上去了，按今年的 1.3 倍报的”。', '2026-11-28'],
      ['执行条件', '付款走月结，发票要专票，收到发票后 45 天内付；合同主体是北辰的子公司。', '2026-03-12'],
      ['沟通摘要', '11/28 赵凯微信：二期用得不错，夜班投诉少了；尾款的发票 11/10 已收到，他去催何姐。', '2026-11-28'],
    ],
    traits: [
      ['口味', '赵凯爱喝白茶，不抽烟；孙总喝酒只喝黄酒', '3/12 年框签约饭局'], ['包装', '孙总不看长文档，只看一张表：花了多少、省了多少', '3/12 面谈'],
      ['送礼对象', '赵凯、孙总；过年给信息部全组带点吃的', '去年春节'], ['禁忌', '别越过赵凯直接找孙总；月底最后三天别催款（财务封账）', '6 月那次'],
      ['习惯', '赵凯喜欢周五下午过进度；有事打电话，不爱开视频会', '平时'], ['顾虑', '怕续约涨价太多，他不好跟孙总交代', '11/28 微信'],
    ],
    dates: [['--01-08', '赵凯生日', '生日', '赵凯', '去年他朋友圈发的'], ['2027-01-15', '年框到期', '公司节点', '孙总、赵凯', '续约要在 12 月底前聊'], ['--11-03', '合作纪念日', '纪念日', '北辰物流', '2025 年 11/3 签的第一单'], ['2026-12-25', '二期尾款应到', '公司节点', '何姐', '发票 11/10 已收到，45 天内']],
    logs: [
      ['2025-11-20', '面谈', '赵凯', '一期需求：调度员夜班问线路时效和异常处理。'],
      ['2026-03-12', '面谈', '孙总、赵凯', '签年框；孙总只问了一句“一年下来能省多少夜班的人”。'],
      ['2026-09-18', '微信', '赵凯', '二期交付，调度长验收通过。'],
      ['2026-11-28', '微信', '赵凯', '二期用得不错；续约想把客服接进来；尾款他去催何姐。'],
    ],
    promises: [['12 月底前出一版续约方案（含客服助手），先给赵凯看', '2026-12-26', '赵凯', '2026-11-28'], ['给孙总做一张“这一年省了多少”的表', '2026-12-22', '孙总', '2026-11-28']],
    deals: [['2027 年框续约（含客服助手）', '方案中', 38, '2027-01-15']],
    receivables: [['二期尾款', 9, '2026-12-25', 0, '发票 11/10 已收到，45 天内付'], ['二期首款', 9, '2026-07-15', 9, '7/12 到账']],
    care: [['年框到期前回访', '2026-12-18', '白茶小罐 + 一张“这一年”的小结', '赵凯，这一年辛苦了。我把今年两期的效果整理成了一张表，周五下午过进度的时候带给你。续约的事你先看看方向，价格我们当面聊。', '建议', '他怕涨价不好交代，先给效果再谈价'], ['赵凯生日', '2027-01-08', '白茶', null, '建议', '别在月底送']],
  },
  {
    id: 'c_ka_mingxu', name: '明序律师事务所', label: '商事律所 · 40 位律师', stage: '方案中', segment: '专业服务', city: '上海',
    contact: '许静', title: '管理合伙人', decision: '合伙人会议定（5 位合伙人，许静牵头）；知识管理部小乔执行', source: '公众号', source_detail: '看了哆啦那篇“让 AI 回答带上出处”来的', since: '2026-11-12',
    last: '2026-12-02', next: '2026-12-11', step: '砚舟 12/11 前做出合同审阅的演示；演示好了约许静 12/15 那周来看', owner: '砚舟', waiting: '砚舟',
    tags: ['大客户', '方案中', '要演示'], oneLine: '合同审阅助手试点：先做采购合同的风险条款提示',
    facts: [
      ['身份与决策', '5 位合伙人开会定，许静牵头；有一位合伙人（做诉讼的）不看好 AI，要拿演示说服；小乔是执行的人。', '2026-11-19'],
      ['真实诉求', '年轻律师审采购合同漏看风险条款，合伙人复核花时间；想先让助手标出“要注意的条款和依据”。', '2026-11-19'],
      ['决策信号', '许静说合伙人会议在 12/22，“那之前看到演示就能上会”。', '2026-12-02'],
      ['执行条件', '客户合同不能出律所的网络；每条提示必须带依据，不带依据的宁可不说。', '2026-11-19'],
      ['沟通摘要', '12/2 视频会：范围定采购合同；演示用他们脱敏后的 5 份样本；12/22 合伙人会议前要看到。', '2026-12-02'],
    ],
    traits: [
      ['口味', '喝美式，不加糖；午饭吃得很快', '11/19 面谈'], ['包装', '文件要有页码和版本号，改一处标一处', '12/2 视频会'],
      ['送礼对象', '不收礼；可以给知识管理部带下午茶', '小乔说的'], ['禁忌', '别说“替代律师”；别拿别家律所当例子', '11/19 面谈'],
      ['习惯', '邮件正式，微信只约时间；周三全天开庭不回消息', '小乔说的'], ['顾虑', '数据出不出网络；出错了谁负责', '11/19 面谈'],
    ],
    dates: [['2026-12-22', '合伙人会议', '公司节点', '许静和 4 位合伙人', '演示要在这之前'], ['--05-20', '律所成立日', '纪念日', '明序律师事务所', '小乔说每年办开放日'], ['--09-02', '许静生日', '生日', '许静', '小乔提过一句，没确认']],
    logs: [
      ['2026-11-12', '微信', '小乔', '小乔加微信：许律师看了公众号文章，想聊聊合同审阅。'],
      ['2026-11-19', '面谈', '许静、小乔', '第一次面谈：年轻律师漏看风险条款；数据不能出网络；每条提示要带依据。'],
      ['2026-12-02', '视频', '许静、小乔', '范围定采购合同；用 5 份脱敏样本做演示；12/22 合伙人会议前要看到。'],
    ],
    promises: [['12/15 那周给许静看合同审阅的演示', '2026-12-17', '许静', '2026-12-02'], ['写一页“数据不出网络怎么做到”的说明', '2026-12-15', '许静', '2026-11-19']],
    deals: [['合同审阅助手 · 采购合同试点', '方案中', 18, '2026-12-31']],
    receivables: [],
    care: [],
  },
  {
    id: 'c_ka_songguo', name: '松果母婴', label: '母婴连锁品牌 · 华南 30 多家店', stage: '新线索', segment: '连锁零售', city: '广州',
    contact: '黎然', title: '会员运营负责人', decision: '还不知道谁拍板', source: '课程学员', source_detail: '上一期线下课的学员', since: '2026-12-03',
    last: '2026-12-03', next: '2026-12-12', step: '12/12 前约黎然通个电话，问清是谁在推这件事', owner: OWNER, waiting: null,
    tags: ['大客户', '新线索'], oneLine: '想做会员问答助手，还在了解阶段',
    facts: [['真实诉求', '会员群里问喂养和产品的问题太多，导购回不过来。', '2026-12-03'], ['沟通摘要', '12/3 课后黎然来问：会员问答能不能做，大概什么周期。还没问预算和谁拍板。', '2026-12-03']],
    traits: [['习惯', '白天带娃，晚上 10 点后才回消息', '12/3 课后']],
    dates: [],
    logs: [['2026-12-03', '面谈', '黎然', '课后来问会员问答助手；留了微信。']],
    promises: [],
    deals: [['会员问答助手', '需求确认', null, null]],
    receivables: [],
    care: [],
  },
]

const defaultKbPath = (a) => `04-客户/大客户/${a.name}.md`
const kbPath = defaultKbPath

/** 知识库里的大客户档案：比联系人多“决策链、喜好与忌讳、重要日子、商机与回款、关怀” */
export function accountMd(a) {
  const list = (xs, f) => (xs.length ? xs.map(f).join('\n') : '- 还没有')
  const md = (d) => d.replace(/^--(\d\d)-(\d\d)$/, '每年 $1-$2')
  return `---
类型: 客户
名称: ${a.name}
分组: 大客户
阶段: ${a.stage}
联系人: ${a.contact}（${a.title}）
负责人: ${a.owner}
上次联系: ${a.last}
下次跟进: ${a.next}
更新: ${DAY}
确认: 已确认
隐私: 内部
示例: 是
---
# ${a.name}

> 虚构的演示客户。${a.label}。${a.oneLine}。

## 当前判断与下一步
${a.step}。${a.waiting ? `现在在等：${a.waiting}。` : `该${a.owner}动。`}

## 谁拍板、谁对接
- 日常对接：${a.contact}（${a.title}）
- 决策：${a.decision}
- 从哪来：${a.source}（${a.source_detail}），${a.since} 开始往来

## 他们要什么、担心什么
${list(a.facts.filter((f) => f[0] !== '沟通摘要'), (f) => `- ${f[0]}：${f[1]}`)}

## 喜好与忌讳
${list(a.traits, (t) => `- ${t[0]}：${t[1]}（${t[2]}）`)}

## 重要日子
${list(a.dates, (d) => `- ${md(d[0])}｜${d[1]}${d[4] ? `（${d[4]}）` : ''}`)}

## 商机与回款
${list(a.deals, (d) => `- 商机：${d[0]}｜${d[1]}${d[2] ? `｜约 ${d[2]} 万（虚构）` : '｜金额未谈'}${d[3] ? `｜预计 ${d[3]}` : ''}`)}
${a.receivables.length ? a.receivables.map((r) => `- 回款：${r[0]}｜${r[1]} 万（虚构）｜应到 ${r[2]}｜${r[3] >= r[1] ? '已到账' : '还没到'}${r[4] ? `｜${r[4]}` : ''}`).join('\n') : '- 回款：还没有应收'}

## 答应过的事
${list(a.promises, (p) => `- ${p[0]}｜${p[1]} 前｜答应${p[2]}（${p[3]} 说的）`)}

## 往来记录
${list(a.logs, (l) => `- ${l[0]}｜${l[1]}｜${l[3]}`)}

## 关怀
${list(a.care, (c) => `- ${c[1]}｜${c[0]}｜${c[2] ?? '送什么还没定'}${c[5] ? `（${c[5]}）` : ''}`)}
`
}

function writeKb(safe) {
  const put = (rel, text) => { const p = safe(rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text) }
  for (const a of accounts) put(kbPath(a), accountMd(a))
  put('04-客户/大客户/README.md', `# 大客户｜这一层的说明

- 装什么：单子大、周期长、几个人一起跟的企业客户（全部虚构）。比普通联系人多记：谁拍板、喜好与忌讳、重要日子、商机与回款、关怀。
- 不装什么：普通联系人放上一层 \`04-客户/\`。
- AI 什么时候读：跟进、报价、续约、送礼和回访前。

## 索引
| 名称 | 类型 | 分组 | 一句话 | 文件 |
|---|---|---|---|---|
${accounts.map((a) => `| ${a.name} | 客户 | 大客户 | ${a.label}；${a.oneLine} | [${a.name}](${a.name}.md) |`).join('\n')}
`)
  // 上一层的索引补几行（已经补过就不重复）
  const idx = safe('04-客户/README.md')
  if (existsSync(idx)) {
    let s = readFileSync(idx, 'utf8')
    const rows = accounts.filter((a) => !s.includes(`大客户/${a.name}.md`)).map((a) => `| ${a.name} | 客户 | 大客户 | ${a.label}；${a.oneLine} | [${a.name}](大客户/${a.name}.md) |`)
    if (rows.length) {
      const lines = s.split('\n')
      const last = lines.findLastIndex((l) => /^\|.*\|\s*$/.test(l))
      if (last >= 0) { lines.splice(last + 1, 0, ...rows); s = lines.join('\n'); writeFileSync(idx, s) }
    }
  }
}

/** 把几位大客户写进工作台的库。档案在知识库里的位置默认是旧编号结构的 04-客户/大客户/，哆啦示例库（新结构）传自己的 */
export function writeDb(file, kbPath = defaultKbPath) {
  const db = new DatabaseSync(file)
  const cols = new Set(db.prepare("SELECT name FROM pragma_table_info('clients')").all().map((r) => r.name))
  if (!cols.has('owner') || !cols.has('waiting_on')) { db.close(); throw new Error('这个工作台还没装大客户管理：先在程序文件夹里 node scripts/module.mjs add accounts') }
  const run = (sql, p = {}) => db.prepare(sql).run(p)
  let n = 0
  const id = (prefix, a) => `${prefix}_${a.id.slice(5)}_${String(++n).padStart(2, '0')}`
  db.exec('BEGIN')
  try {
    for (const a of accounts) {
      run('DELETE FROM clients WHERE id = :id', { id: a.id }) // 往来、喜好、日子、答应的事、商机、关怀跟着删（外键）
      run('DELETE FROM receivables WHERE id LIKE :p', { p: `rc_${a.id.slice(5)}_%` }) // 应收不跟着客户删，自己清
      run(`INSERT INTO clients (id, name, label, kind, stage, source, source_detail, city, last_contact, next_follow, next_step, kb_path, tags, segment, key_account,
             contact_name, contact_title, decision_maker, since, salutation, owner, waiting_on, created_at, updated_at)
           VALUES (:id, :name, :label, '客户', :stage, :source, :source_detail, :city, :last, :next, :step, :kb, :tags, :segment, 1,
             :contact, :title, :decision, :since, :contact, :owner, :waiting, :now, :now)`,
        { id: a.id, name: a.name, label: a.label, stage: a.stage, source: a.source, source_detail: a.source_detail, city: a.city, last: a.last, next: a.next, step: a.step, kb: kbPath(a),
          tags: JSON.stringify(a.tags), segment: a.segment, contact: a.contact, title: a.title, decision: a.decision, since: a.since, owner: a.owner === OWNER ? null : a.owner, waiting: a.waiting, now: NOW })
      for (const [kind, text, date] of a.facts) run('INSERT INTO client_facts (id, client_id, kind, text, date, source, author, created_at) VALUES (:id, :c, :kind, :text, :date, :src, :author, :now)', { id: id('fa', a), c: a.id, kind, text, date, src: kbPath(a), author: '知识库客户档案', now: NOW })
      for (const [kind, text, source] of a.traits) run('INSERT INTO client_traits (id, client_id, kind, text, source, created_at) VALUES (:id, :c, :kind, :text, :source, :now)', { id: id('tr', a), c: a.id, kind, text, source, now: NOW })
      for (const [date, label, kind, who, note] of a.dates) run('INSERT INTO client_dates (id, client_id, date, label, kind, who, note) VALUES (:id, :c, :date, :label, :kind, :who, :note)', { id: id('dt', a), c: a.id, date, label, kind, who, note })
      const said = {}
      for (const [date, channel, withWhom, summary] of a.logs) {
        const iid = id('i', a); said[date] = iid
        run('INSERT INTO interactions (id, client_id, date, channel, summary, actor, created_at, with_whom, source_file) VALUES (:id, :c, :date, :channel, :summary, :actor, :now, :w, :src)', { id: iid, c: a.id, date, channel, summary, actor: OWNER, now: NOW, w: withWhom, src: kbPath(a) })
      }
      for (const [text, due, to, saidOn] of a.promises) run("INSERT INTO client_promises (id, client_id, interaction_id, text, due, status, created_at, who, to_whom, source_file, said_date) VALUES (:id, :c, :i, :text, :due, '待兑现', :now, :who, :to, :src, :said)", { id: id('pr', a), c: a.id, i: said[saidOn] ?? null, text, due, now: NOW, who: OWNER, to, src: kbPath(a), said: saidOn })
      for (const [title, stage, wanAmt, close] of a.deals) run('INSERT INTO deals (id, client_id, title, stage, amount, expected_close, created_at, updated_at, estimated) VALUES (:id, :c, :title, :stage, :amount, :close, :now, :now, 0)', { id: id('d', a), c: a.id, title, stage, amount: wanAmt, close, now: NOW })
      for (const [milestone, amount, due, received, note] of a.receivables) run('INSERT INTO receivables (id, client_id, milestone, amount, due, received, received_date, note, created_at, updated_at) VALUES (:id, :c, :m, :amount, :due, :received, :rd, :note, :now, :now)', { id: id('rc', a), c: a.id, m: milestone, amount, due, received, rd: received ? '2026-07-12' : null, note, now: NOW })
      for (const [occasion, date, gift, message, status, note] of a.care) run('INSERT INTO client_care (id, client_id, occasion, date, gift, message, status, note, created_at, author) VALUES (:id, :c, :o, :date, :gift, :msg, :status, :note, :now, :author)', { id: id('cr', a), c: a.id, o: occasion, date, gift, msg: message, status, note, now: NOW, author: '知识库客户档案' })
    }
    // 原来的三位改回普通联系人（只是去掉大客户标记，资料和往来不动），留一条修改记录
    for (const name of PLAIN) {
      const c = db.prepare('SELECT id, key_account FROM clients WHERE name = :name').get({ name })
      if (!c || c.key_account !== 1) continue
      run('UPDATE clients SET key_account = 0, updated_at = :now WHERE id = :id', { id: c.id, now: NOW })
      run("INSERT INTO crm_edits (client_id, entity, entity_id, old_value, new_value, reason, actor, at) VALUES (:c, '大客户', :c, '是', '否', '演示：普通联系人和大客户分开看', 'Codex', :now)", { c: c.id, now: NOW })
    }
    db.exec('COMMIT')
  } catch (err) { db.exec('ROLLBACK'); db.close(); throw err }
  db.close()
}

function main() {
  const { values } = parseArgs({ options: { instance: { type: 'string' }, app: { type: 'string' }, demo: { type: 'boolean' } } })
  if (!values.instance || !values.demo) { console.error('未写入。用法：node scripts/demo-accounts-dora.mjs --instance /绝对路径/演示库 --demo [--app /绝对路径/程序]'); return 1 }
  const { root } = resolveInstance(values)
  const manifest = join(root, '工作台/演示/manifest.json')
  if (!existsSync(manifest) || !/dora/.test(readFileSync(manifest, 'utf8'))) { console.error('未写入：这个知识库没灌过哆啦的演示数据。'); return 1 }
  const db = join(root, '工作台/数据/workbench.db')
  if (!existsSync(db)) { console.error('未写入：没找到工作台的数据库。'); return 1 }
  writeDb(db)
  writeKb(makeSafe(root))
  console.log(`加好了 ${accounts.length} 位虚构的大客户：${accounts.map((a) => a.name).join('、')}。${PLAIN.join('、')}改回普通联系人。知识库档案在 04-客户/大客户/。`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main()
