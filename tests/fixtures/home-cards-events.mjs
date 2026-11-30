import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
if(!process.env.WB_TEST_DOM)throw new Error('请设置 WB_TEST_DOM；不以 skip 代替 DOM 验收')
const {JSDOM}=await import(process.env.WB_TEST_DOM)
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/?embed=1',pretendToBeVisual:true,runScripts:'outside-only'})
for(const k of ['window','document','HTMLElement','Element','Node','NodeFilter','HTMLInputElement','DocumentFragment','Event','MouseEvent','KeyboardEvent','CustomEvent','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])globalThis[k]=['getComputedStyle','requestAnimationFrame','cancelAnimationFrame'].includes(k)?dom.window[k].bind(dom.window):dom.window[k]
globalThis.IS_REACT_ACT_ENVIRONMENT=true
const React=await import('react'),{createRoot}=await import('react-dom/client')
const {MemoryRouter,useLocation}=await import('react-router')
const {RisksCard}=await import('./src/features/today/DayColumns.tsx')
const {RecentChangesCard}=await import('./src/components/recent-changes.tsx')
const {HomeCards}=await import('./src/components/page.tsx')
const {overview,changes}=await import('./data.mjs')
const h=React.createElement,root=createRoot(document.getElementById('root'))
function App(){const loc=useLocation();return h(React.Fragment,null,h('output',null,loc.search),h(HomeCards,null,h(RisksCard,{o:overview}),h(RecentChangesCard,{changes})))}
try{
  await React.act(async()=>root.render(h(MemoryRouter,{initialEntries:['/?embed=1']},h(App))))
  const panel=document.querySelector('[data-slot=panel]')
  assert.ok(panel.classList.contains('overflow-hidden'))
  const body=panel.querySelector('[data-slot=panel-body]')
  assert.ok(body.classList.contains('min-h-0'));assert.ok(body.classList.contains('overflow-auto'))
  assert.equal(body.tabIndex,0);assert.equal(panel.querySelector('[data-slot=panel-footer]').parentElement,panel)
  await React.act(async()=>document.querySelector('[data-slot=risk-project]').click())
  const params=new URLSearchParams(document.querySelector('output').textContent)
  assert.equal(params.get('project'),'p0');assert.equal(params.get('embed'),'1')
  const more=[...document.querySelectorAll('button')].find(e=>e.textContent.includes('看本次全部记录'))
  more.focus();await React.act(async()=>more.click())
  const dialog=document.querySelector('[role=dialog]');assert.ok(dialog);assert.equal(dialog.querySelectorAll('li').length,60)
  assert.match(dialog.textContent,/不代表全部历史/)
  await React.act(async()=>dialog.querySelector('[data-slot=dialog-close]').click())
  assert.equal(document.querySelector('[role=dialog]'),null);assert.equal(document.activeElement,more)
  // 仅检验检查器算法。以下矩形是模拟值，不作为浏览器布局证据。
  const rect=(top,bottom,left=0,right=300)=>({top,bottom,left,right,width:right-left,height:bottom-top})
  const card=panel,header=card.querySelector('header'),footer=card.querySelector('footer'),item=body.firstElementChild
  card.getBoundingClientRect=()=>rect(0,300)
  header.getBoundingClientRect=()=>rect(0,60)
  body.getBoundingClientRect=()=>rect(60,260);body.style.overflowY='auto'
  footer.getBoundingClientRect=()=>rect(260,300)
  item.getBoundingClientRect=()=>rect(60,900)
  dom.window.eval(readFileSync('./check-home-cards.js','utf8'))
  assert.equal(window.checkHomeCards().overflow.length,0,'被内容区裁切的滚动条目不应误报')
  footer.getBoundingClientRect=()=>rect(300,340)
  const report=window.checkHomeCards();assert.equal(report.overflow.length,1);assert.equal(report.overflow[0].title,'卡在哪');assert.equal(report.overflow[0].bottom,40)
}finally{await React.act(async()=>root.unmount());dom.window.close()}
