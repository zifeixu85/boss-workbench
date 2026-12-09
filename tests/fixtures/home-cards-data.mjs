const many = (make) => Array.from({ length: 60 }, (_, i) => make(i))
export const long = '很长的说明'.repeat(80) + 'X'.repeat(300)
export const changes = many(i => ({ id: i, actor: 'Codex', at: '2026-11-30T12:00:00', summary: `改动${i} ${long}` }))
export const overview = {
  date: '2026-11-30', modules: ['tasks', 'projects', 'clients', 'accounts', 'biz', 'data', 'pa'],
  module_errors: [], module_today: [], home: ['projects', 'clients', 'inbox', 'sales'],
  module_notes: ['总助的话', 'AI 做到哪了（状态是推断的）'].map(title => ({ module: title, title, to: '/progress', lines: many(i => `摘要${i} ${long}`), foot: long })),
  headline: { id: 'top', title: long, due: '2026-11-30' },
  home_stats: many(i => ({ module: 'pa', label: `数字${i}`, value: 999, display: long, hint: long, to: '/progress', spark: Array(60).fill(3), ranges: [{ key: 'today', label: '今日', value: 1 }, { key: 'week', label: '近 7 日', value: 2 }] })),
  risks_count: 60,
  risks: many(i => ({ id: `p${i}`, name: `风险项目${i}`, risks: Array.from({length:6},(_,j)=>({level:'高',text:`项目${i}风险${j} ${long}`})) })),
  follow: { otherDueCount: 60, waitingCount: 60, due: many(i => ({ id:`f${i}`,name:`联系人${i}`,label:long,last_summary:long,overdue:2 })), waitingOn: many(i => ({ kind:'todo',id:`w${i}`,title:`等待${i} ${long}`,who:long })) },
  cash: { attentionCount: 60, outstanding: 100, overdue:{amount:100}, overdueList: many(i=>({id:`r${i}`,client_name:`客户${i}`,milestone:long,outstanding:1,status:'逾期',overdue_days:1})), dueSoon: [] },
  events: many(i=>({id:`e${i}`,title:`日程${i}`,kind:'内部',start:'2026-11-30T12:00:00',end:'2026-11-30T13:00:00'})), upcoming: [],
  todos: {today:many(i=>({id:`t${i}`,title:`待办${i}`,status:'待办',priority:'普通'})),week:many(i=>({id:`tw${i}`,title:`本周${i}`,status:'待办',priority:'普通'}))},
  key_clients_count: 60,
  key_clients: many(i=>({id:`c${i}`,name:`大客户${i}`,reasons:[long],total_spent:10,next_follow:null})),
  projects_active: 60, projects_brief: many(i=>({id:`p${i}`,name:`项目预览${i}`,stage:'进行中',risks:2,next_step:long})),
  inbox_open: 60, inbox_brief: many(i=>({id:`n${i}`,kind:'随手记',text:`材料${i}`,judgement:long})),
  changes, alerts: many(i=>({id:`a${i}`,module:'biz',title:`提醒${i}`,detail:long,kind:'退款',level:'高',link:'/biz'})),
  sales: {date:'2026-11-30',total:{gmv:60,orders:10,refund_rate:0,roi:1,vs_prev:0,vs_last_week:0,coverage:{}},channels:many(i=>({id:`ch${i}`,name:`渠道${i}`,gmv:1,orders:1,refund_rate:0,roi:1,vs_prev:0}))},
}
export const cardData = {count:100,items:many(i=>({id:`s${i}`,title:`对话${i}`,sub:long,to:'/progress'}))}
export const xhs = {date:'2026-11-30',account:{followers:10,followers_7d:1,stats_through:'2026-11-30'},topics_total:100,upcoming:[],posts:many(i=>({id:`post${i}`,title:`排期${i}`,status:'待发',memo:long})),topics:many(i=>({id:`topic${i}`,title:`选题${i}`,source:'手动'}))}
