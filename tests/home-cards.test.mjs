import { test } from 'node:test'
import { runCards, prelude } from './fixtures/home-cards-harness.mjs'
const run = (t, code) => runCards(t, prelude + code)
test('通用 Panel：等高容器内容可收缩滚动，固定标题/底部；新模块自动继承首页上限',t=>run(t,`
  const html=render(h(Panel,{title:'新模块',action:h('a',{href:'/all'},'看全部')},Array.from({length:100},(_,i)=>h('p',{key:i},long))));
  safe(html);assert.match(html,/max-h-112/);assert.match(html,/data-slot="panel-footer"[^>]*shrink-0/);assert.equal(occurrences(html,'<p>'),100);
  const outside=render(h(Panel,{title:'报告'},long),false);safe(outside);assert.doesNotMatch(outside,/max-h-112/);
`))
test('卡在哪真实组件：60 个项目各 6 条风险整组预览，等待项另计；空态保留',t=>run(t,`
  const {RisksCard}=await import('./src/features/today/DayColumns.tsx');
  const html=render(h(RisksCard,{o:overview}));safe(html);
  assert.equal(occurrences(html,'data-slot="risk-project"'),3);
  for(let i=0;i<3;i++){assert.match(html,new RegExp('项目'+i+'风险0'));assert.match(html,new RegExp('项目'+i+'风险1'));}
  assert.doesNotMatch(html,/风险项目3|项目0风险2|等待3 /);
  assert.match(html,/还有 57 个项目/);assert.match(html,/另有 4 处风险/);assert.match(html,/href=".projects\\?embed=1"/);
  assert.match(html,/还有 57 条等待事项/);assert.match(html,/href=".todos\\?embed=1"/);
  const old=render(h(RisksCard,{o:{...overview,risks_count:undefined}}));assert.doesNotMatch(old,/还有 57 个项目/);
  assert.match(render(h(RisksCard,{o:{...overview,risks:[],follow:{...overview.follow,waitingOn:[]}}})),/没有卡住的事/);
`))
test('首页实际组件：重点卡/总助/AI 摘要/日程/待办/钱/提醒全量压力数据都进入统一卡片布局',t=>run(t,`
  const {default:TodayPage}=await import('./src/features/today/TodayPage.tsx');
  const {MODULE_HOME_CARDS}=await import('./src/app/modules.routes.gen.tsx');
  MODULE_HOME_CARDS['pa-done']=(await import('./src/features/pa/DoneCard.tsx')).default;
  MODULE_HOME_CARDS.xhs=(await import('./src/features/xhs/HomeCard.tsx')).default;
  client.setQueryData(['/overview'],{...overview,home:[...overview.home,'pa-done','xhs'],cards:{'pa-done':cardData,xhs}});client.setQueryData(['/settings'],{owner:'虚构老板'});
  const html=render(h(TodayPage),false);
  for(const title of ['现在最该做的一件事','总助的话','AI 做到哪了','项目推进到哪','今天该跟进的大客户','收件箱等你看的','各平台昨天卖得怎么样','数据异常提醒','今天的日程','今天要做','其他该联系的人','卡在哪','最近改动'])assert.ok(html.includes(title),title);
  const panels=occurrences(html,'data-slot="panel"');assert.ok(panels>=13);
  assert.equal(occurrences(html,'data-slot="panel-body"'),panels);assert.equal(occurrences(html,'data-slot="panel-footer"'),panels);
  assert.doesNotMatch(html,/项目预览4|材料4|渠道6|摘要4 |提醒4|日程6|大客户5|本周3/);
  assert.match(html,/还有 56 个项目/);assert.match(html,/还有 55 位客户/);assert.match(html,/还有 54 个渠道/);
  assert.equal(occurrences(html,'<rect '),60*14);assert.doesNotMatch(html,/absolute top-2.5 right-2.5/);
`))
test('真实模块卡片：PA 三张与 XHS 有预览上限/精确剩余数/固定看全部入口',t=>run(t,`
  for(const file of ['DoneCard','WaitingCard','ConfirmCard']){
    const {default:C}=await import('./src/features/pa/'+file+'.tsx');const html=render(h(C,{data:cardData}));safe(html);
    assert.match(html,/还有 96 条/);assert.doesNotMatch(html,/对话4</);assert.match(html,/data-slot="panel-footer"/);
  }
  const {default:C}=await import('./src/features/xhs/HomeCard.tsx');const html=render(h(C,{data:xhs}));safe(html);
  assert.match(html,/还有 58 篇排期/);assert.match(html,/还有 97 个选题/);assert.doesNotMatch(html,/排期2</);assert.doesNotMatch(html,/选题3</);
`))
test('最近改动：60 条只预览 6 条，有完整本次记录入口；空态与独立滚动保留',t=>run(t,`
  const {RecentChangesCard}=await import('./src/components/recent-changes.tsx');
  const html=render(h(RecentChangesCard,{changes}));assert.equal(occurrences(html,'<li '),6);assert.match(html,/还有 54 条/);
  assert.match(html,/data-slot="changes-list"[^>]*min-h-0[^>]*overflow-y-auto/);assert.match(html,/<footer class="shrink-0/);
  const all=render(h(RecentChangesCard,{changes,previewLimit:null}));assert.equal(occurrences(all,'<li '),60);assert.match(all,/改动59/);
  assert.match(render(h(RecentChangesCard,{changes:[]})),/还没有改动/);
`))
test('关了经营、只开着数据模块（装小红书带开的）：没有提醒时今日页不放空的“数据异常提醒”，有数据源提醒时照样放',t=>run(t,`
  const {default:TodayPage}=await import('./src/features/today/TodayPage.tsx');
  client.setQueryData(['/settings'],{owner:'哆啦'});
  const mods=['today','tasks','projects','inbox','reminders','clients','accounts','data','kb','settings']; // “今天该跟进的大客户”只在装了大客户管理时出
  client.setQueryData(['/overview'],{...overview,modules:mods,alerts:[]});
  assert.doesNotMatch(render(h(TodayPage),false),/数据异常提醒/);
  client.setQueryData(['/overview'],{...overview,modules:mods,alerts:[{id:'s1',module:'data',title:'小红书数据没按时更新',detail:'停在 12/8',kind:'更新超时',level:'中',link:'/sources'}]});
  assert.match(render(h(TodayPage),false),/数据异常提醒/);
  client.setQueryData(['/overview'],{...overview,modules:[...mods,'biz'],alerts:[]});
  assert.match(render(h(TodayPage),false),/数据异常提醒/);
`))

test('没装大客户管理时驾驶舱不出“今天该跟进的大客户”（2026-12-09 实测发现装了 0.12.0 的实例出了一张空卡）',t=>run(t,`
  const {default:TodayPage}=await import('./src/features/today/TodayPage.tsx');
  client.setQueryData(['/overview'],{...overview,modules:overview.modules.filter((m)=>m!=='accounts')});client.setQueryData(['/settings'],{owner:'虚构老板'});
  assert.doesNotMatch(render(h(TodayPage),false),/今天该跟进的大客户/);
`));
