import assert from 'node:assert/strict'
if (!process.env.WB_TEST_DOM) throw new Error('请设置 WB_TEST_DOM；不以 skip 代替 DOM 验收')
const { JSDOM } = await import(process.env.WB_TEST_DOM)
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true })
for (const k of ['window','document','HTMLElement','Element','Node','MutationObserver','Event','MouseEvent']) globalThis[k] = dom.window[k]
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const React = await import('react'); globalThis.React = React
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router')
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
const ReportsPage = (await import('./src/features/pa/ReportsPage.tsx')).default
const h = React.createElement
const periods = { 日报:'2026-12-09', 周报:'2026-W49', 月报:'2026-12' }
function data(kind, period = periods[kind]) {
  return { kind, period, range:{from:'2026-12-01',to:'2026-12-09'}, prev:kind==='周报'?'2026-W48':'2026-12-08',next:null,on:['日报','周报','月报'], counts:{日报:7,周报:3,月报:1},periods:[period],
    report:{body:'正文仍可阅读',path:'90-持续生长/'+kind+'/'+period+'.md',problems:[]},template:{sections:[],problems:[],exists:false,path:'90-持续生长/报告模板.md'},data:null,prev_data:null }
}
function App() { const loc=useLocation(); return h(React.Fragment,null,h('output',null,loc.search),h(ReportsPage)) }
for (const [asked,kind] of [['weekly','周报'],['daily','日报'],['monthly','月报'],['nonsense','周报']]) {
  const root=createRoot(document.getElementById('root'))
  const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}})
  const cache=(q,d)=>client.setQueryData(['/m/pa/reports?'+q],d)
  const period=periods[kind], initial=new URLSearchParams({kind:asked,period})
  cache(initial,data(kind));cache(new URLSearchParams({kind,period}),data(kind))
  cache(new URLSearchParams({kind:'日报'}),data('日报'))
  cache(new URLSearchParams({kind:'周报',period:'2026-W48'}),data('周报','2026-W48'))
  try {
    await React.act(async()=>root.render(h(QueryClientProvider,{client},h(MemoryRouter,{initialEntries:['/reports?embed=1&'+initial]},h(App)))))
    let search=new URLSearchParams(document.querySelector('output').textContent)
    assert.equal(search.get('kind'),kind);assert.equal(search.get('embed'),'1');assert.equal(search.get('period'),period)
    assert.equal(document.querySelectorAll('article').length,1);assert.match(document.body.textContent,/正文仍可阅读/);assert.doesNotMatch(document.body.textContent,/数据没取到/)
    if (kind==='周报') {
      await React.act(async()=>document.querySelector('button[aria-label="上一期"]').click())
      search=new URLSearchParams(document.querySelector('output').textContent);assert.equal(search.get('period'),'2026-W48');assert.equal(search.get('embed'),'1')
      const daily=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('日报'))
      assert.ok(daily);await React.act(async()=>{daily.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,ctrlKey:false}));daily.click()})
      search=new URLSearchParams(document.querySelector('output').textContent);assert.equal(search.get('kind'),'日报');assert.equal(search.get('period'),null);assert.equal(search.get('embed'),'1')
      assert.match(document.body.textContent,/2026-12-09/)
    }
  } finally { await React.act(async()=>root.unmount());client.clear() }
}
dom.window.close()
