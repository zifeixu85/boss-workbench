import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../template/', import.meta.url))
const prelude = `
import React from 'react';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ObjectBody } from './src/features/objects/ObjectDetail.tsx';
import { ObjectDetailTabs } from './src/components/object-detail-tabs.tsx';
import { agendaItems, countedTabs, sectionCount } from './src/features/objects/detail-counts.ts';
import { DEFAULT_TABS } from './shared/object-layout.ts';
const d = {name:'虚构学员',type:'学员',core:null,knowledge:null,warnings:[],todos:[],events:[],milestones:[],promises:[],receivables:[],timeline:[],layout:{type:'学员',base:'object',tabs:DEFAULT_TABS,cards:[],warnings:[]},sections:{},risks:[]};
const row=(id,status,date='')=>({id,title:id,status,date});
const render=(tab)=>renderToStaticMarkup(React.createElement(QueryClientProvider,{client:new QueryClient()},React.createElement(MemoryRouter,{initialEntries:['/?embed=1&tab='+encodeURIComponent(tab)]},React.createElement(ObjectBody,{d}))));
const label=(html,name,n)=>assert.match(html,new RegExp('aria-label="'+name+'，'+n+' 条"'));
`
function run(code) {
  const r = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', prelude + code], {cwd,encoding:'utf8',env:{...process.env,TSX_TSCONFIG_PATH:'tsconfig.app.json'}})
  assert.equal(r.status,0,r.stdout+r.stderr)
}
test('有数：实际详情正文与时间线/文件/未完成事项数量一致，已完成进入历史',()=>run(`
  d.todos=[row('待办甲','待办'),row('待办乙','进行中'),row('待办丙','等别人'),row('历史待办','完成'),row('取消待办','取消')];
  d.events=[row('将来日程','', '2099-12-09T12:00:00'),row('过去日程','', '2000-01-01T10:00:00')];
  d.milestones=[row('延期节点','延期'),row('历史节点','完成')];
  d.promises=[row('尚未兑现','待兑现'),row('已经兑现','已兑现'),row('取消承诺','取消')];
  d.timeline=[{id:'a',at:'2026-11-30',source:'知识库',text:'往来甲'},{id:'b',at:'2026-11-30',source:'AI · 助理',text:'AI对话乙'}];
  d.knowledge={path:'学员/虚构.md',fields:{},next:[],timeline:[],files:[{name:'原文',path:'学员/虚构.md'},{name:'练习',path:'练习.md'}],warnings:[]};
  let html=render('agenda');label(html,'待办与日程',6);label(html,'时间线',2);label(html,'文件',2);
  assert.equal((html.match(/<details/g)||[]).length,4);assert.match(html,/2 条，不计入页签/);
  assert.match(html,/待办甲/);assert.match(html,/延期节点/);assert.match(html,/尚未兑现/);
  html=render('timeline');assert.equal((html.match(/<li[ >]/g)||[]).length,2);assert.match(html,/AI对话乙/);
  html=render('files');assert.equal((html.match(/<li[ >]/g)||[]).length,2);assert.match(html,/embed=1/);
`))
test('为 0：四个页签保留，概览永不显示数字，空态存在且无 0 角标',()=>run(`
  const html=render('agenda');assert.equal((html.match(/role="tab"/g)||[]).length,4);
  assert.doesNotMatch(html,/，0 条|aria-hidden="true"[^>]*>0</);assert.match(html,/还没有这方面的记录/);
  d.layout.tabs=DEFAULT_TABS.map(t=>({...t,count:0}));d.layout.tabs[0].count=99;
  assert.doesNotMatch(render('overview'),/概览，|>99<|>0</);
`))
test('自定义小节：GFM 列表、表格按正文条目计数，代码/子列表/字段/纯文字不误算',()=>run(`
  d.sections={'课程安排':'- 第一节\\n  - 第一节说明\\n- 第二节\\n\\n| 练习 | 日期 |\\n|---|---|\\n| 练习甲 | 周三 |\\n| 练习乙 | 周四 |','说明':'只是一段说明','字段:摘要':'- 这是字段值'};
  d.layout.tabs=[...DEFAULT_TABS,{id:'section-课程安排',label:'课程安排',sections:['课程安排','课程安排']},{id:'text',label:'说明',sections:['说明']},{id:'field',label:'摘要',sections:['字段:摘要']},{id:'module',label:'模块内容',sections:['课程安排'],count:4}];
  const html=render('section-课程安排');label(html,'课程安排',4);label(html,'模块内容',4);
  assert.equal((html.match(/<li[ >]/g)||[]).length,3);assert.equal((html.match(/<td[ >]/g)||[]).length,4);
  assert.doesNotMatch(html,/说明，|摘要，/);assert.equal((html.match(/第一节说明/g)||[]).length,1);
  assert.equal(sectionCount('正文\\n\\n~~~md\\n- 代码示例\\n~~~'),undefined);
  assert.equal(sectionCount('1. 一\\n2. 二\\n\\nA | B\\n--- | ---\\nx | y'),3);
  assert.equal(sectionCount('|空表|\\n|---|'),0);
`))
test('日期边界：今天全天算、已开始的定时日程不算，取消日程不计数',()=>run(`
 const now=new Date(2026,10,30,12,0);
 d.events=[row('今早','','2026-11-30T09:00:00'),row('准点','','2026-11-30T12:00:00'),{...row('全天','','2026-11-30T00:00:00'),allDay:true},row('无日期','',''),row('仅日期','','2026-11-30'),row('已取消','取消','2099-01-01')];
 const a=agendaItems(d,now);assert.deepEqual(a.events.active.map(e=>e.id),['准点','全天','仅日期']);assert.equal(a.events.history.length,3);
`))
test('最近改动真实渲染：40 条长内容和空态，标题/列表/底部分离，embed 链接保留',()=>run(`
 const {RecentChangesCard}=await import('./src/components/recent-changes.tsx');
 const changes=Array.from({length:40},(_,i)=>({id:i,actor:'Codex',at:'2026-11-30T12:00:00',summary:'第'+i+'条三行长正文\\n第二行\\n第三行'}));
 const card=(xs)=>renderToStaticMarkup(React.createElement(MemoryRouter,{initialEntries:['/?embed=1']},React.createElement(RecentChangesCard,{changes:xs,previewLimit:null})));
 const html=card(changes); assert.equal((html.match(/<li[ >]/g)||[]).length,40);
 assert.match(html,/<header class="shrink-0/);assert.match(html,/<footer class="shrink-0/);
 assert.match(html,/data-slot="changes-list"[^>]*min-h-0[^>]*overflow-y-auto/);
 assert.match(html,/<time[^>]*shrink-0 whitespace-nowrap/);assert.match(html,/overflow-wrap:anywhere/);
 assert.match(html,/href=".settings\\?embed=1"/);assert.match(html,/第39条/);assert.match(card([]),/还没有改动/);
`))

test('对象详情里的网页包和单页从原生链接打开新标签页', () => run(`
  const paths = ['展览/index.html','样张.html'];
  d.knowledge = {path:'项目/展览/README.md', fields:{}, next:[], timeline:[], files:[], warnings:[],
    artifacts:paths.map(path => ({name:path, href:'/api/m/pa/artifacts/key/' + path, related:0, draft:false}))};
  const html = render('files');
  for (const path of paths) {
    const link = html.match(/<a [^>]+>/g).find(a => a.includes('href="/api/m/pa/artifacts/key/' + path + '"'));
    assert.ok(link); assert.match(link,/target="_blank"/); assert.match(link,/rel="noopener noreferrer"/);
  }
  assert.doesNotMatch(html,/<iframe/i);
`))
