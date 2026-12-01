import assert from 'node:assert/strict'
if (!process.env.WB_TEST_DOM) throw new Error('请设置 WB_TEST_DOM')
const {JSDOM}=await import(process.env.WB_TEST_DOM)
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/',pretendToBeVisual:true})
for(const k of ['window','document','HTMLElement','Element','Node','MutationObserver','Event','MouseEvent'])globalThis[k]=dom.window[k]
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true})
globalThis.IS_REACT_ACT_ENVIRONMENT=true
const React=await import('react');globalThis.React=React
const {createRoot}=await import('react-dom/client')
const {MemoryRouter,Routes,Route,useLocation}=await import('react-router')
const {QueryClient,QueryClientProvider}=await import('@tanstack/react-query')
const {toast}=await import('sonner');const messages=[];toast.info=(s)=>messages.push(s)
const {OpenSession}=await import('./src/features/pa/parts.tsx')
const {SessionRow}=await import('./src/features/pa/ProgressPage.tsx')
const {Table,TableBody}=await import('./src/components/ui/table.tsx')
const FocusPage=(await import('./src/features/pa/FocusPage.tsx')).default
const h=React.createElement, root=createRoot(document.getElementById('root'))
const client=new QueryClient({defaultOptions:{mutations:{gcTime:0},queries:{retry:false,staleTime:Infinity,gcTime:Infinity}}})
let calls=0;globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({ok:true,data:{}})}}
let copied='';navigator.clipboard={writeText:async s=>{copied=s}}
const render=async(node,path='/')=>React.act(async()=>root.render(h(QueryClientProvider,{client},h(MemoryRouter,{key:path,initialEntries:[path]},node))))
try {
 for(const tool_name of ['Codex','Claude Code']){
  await render(h(OpenSession,{s:{id:'demo',demo:true,tool_name,link:null,resume:null},prominent:true}))
  assert.equal(document.querySelector('button').textContent,`在 ${tool_name} 里打开`)
  await React.act(async()=>document.querySelector('button').click());assert.equal(messages.at(-1),'演示数据，没有对应的真实对话');assert.equal(calls,0)
 }
 for(const [tool_name,link] of [['Codex','codex://threads/real'],['Claude Code','claude://code/continue?session=real']]){
  await render(h(OpenSession,{s:{id:'real',tool_name,link,resume:null}}));assert.equal(document.querySelector('a').getAttribute('href'),link);assert.equal(document.querySelector('a').textContent,`在 ${tool_name} 里打开`)
 }
 await render(h(OpenSession,{s:{id:'cli',tool_name:'Claude Code',link:null,resume:'claude --resume real'}}))
 await React.act(async()=>document.querySelector('button').click());assert.equal(copied,'claude --resume real');assert.match(messages.at(-1),/在终端运行/)
 const usage=n=>({sessions:1,note:'测试',sources:[{tool:'claude',name:'Claude Code',total:n,d7:n/2,days:[],fresh:n,cached:0,output:0}]})
 let opened=false
 await render(h(Table,null,h(TableBody,null,h(SessionRow,{s:{id:'a',title:'虚构对话',tool_name:'Claude Code',kind:'对话',status:'做完了',last_at:'2026-12-08',token_usage:usage(120000),assistant:{name:'青禾'},object:{name:'礼盒'}},onOpen:()=>{opened=true}}))))
 assert.equal(document.querySelectorAll('td').length,6);assert.match(document.querySelector('td:last-child').textContent,/累计.*最近 7 天/);assert.doesNotMatch(document.querySelector('td:last-child').textContent,/Codex|累计 0/)
 await React.act(async()=>document.querySelector('td button').click());assert.equal(opened,true)
 const item=(name,n)=>({path:name,name,status:'进行中',stage:'进行中',status_known:true,fields:[],missing:[],warnings:[],token_usage:n?usage(n):undefined})
 client.setQueryData(['/m/pa/focus/'+encodeURIComponent('项目')],{class:{name:'项目',folder:'项目',statuses:[],fields:[],confirmed:true},items:[item('少',10),item('无',0),item('多',100)],counts:{},stages:null,problems:[]})
 function State(){const loc=useLocation();return h('output',null,loc.search)}
 await render(h(React.Fragment,null,h(State),h(Routes,null,h(Route,{path:'/focus/:name',element:h(FocusPage)}))),'/focus/项目?embed=1')
 const names=()=>[...document.querySelectorAll('tbody tr')].map(tr=>tr.cells[0].textContent)
 await React.act(async()=>[...document.querySelectorAll('th button')].find(b=>b.textContent.includes('AI 消耗')).click());assert.deepEqual(names(),['多','少','无']);assert.match(document.querySelector('output').textContent,/embed=1/)
 await React.act(async()=>document.querySelector('th button').click());assert.deepEqual(names(),['少','多','无'])
} finally {await React.act(async()=>root.unmount());client.clear();dom.window.close()}
