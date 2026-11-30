import assert from 'node:assert/strict'
if (!process.env.WB_TEST_DOM) throw new Error('请设置 WB_TEST_DOM 为已安装 jsdom 的模块入口；不以 skip 代替事件验收')
const { JSDOM } = await import(process.env.WB_TEST_DOM)
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/?embed=1', pretendToBeVisual: true })
for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  globalThis[k] = ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'].includes(k) ? dom.window[k].bind(dom.window) : dom.window[k]
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const scrolled = []
HTMLElement.prototype.scrollIntoView = function () { scrolled.push(this.getAttribute("aria-label").split("，")[0]) }
// 必须在 DOM 初始化后 import Radix；SSR import 会让它选用另一套 effect。
const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter, useLocation } = await import('react-router')
const { ObjectDetailTabs } = await import('./src/components/object-detail-tabs.tsx')
const { DEFAULT_TABS } = await import('./shared/object-layout.ts')
const root = createRoot(document.getElementById('root'))
const tabs = [...DEFAULT_TABS.map(t=>({...t,count:t.id==='timeline'?3:t.id==='agenda'?7:t.id==='files'?2:undefined})), { id: 'section-课程安排', label: '课程安排', sections: [] }]
function App() {
  const location = useLocation()
  return React.createElement(React.Fragment, null, React.createElement('output', null, location.search), React.createElement(ObjectDetailTabs, { cards: [], tabs, renderSection: k => k }))
}
try {
  await React.act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: ['/?embed=1&client=virtual'] }, React.createElement(App))))
  assert.equal(document.querySelector('[role=tab][aria-label="时间线，3 条"]').querySelector('span').getAttribute('aria-hidden'), 'true')
  const tab = name => [...document.querySelectorAll('[role=tab]')].find(e => e.getAttribute("aria-label").split("，")[0] === name)
  await React.act(async () => { tab('待办与日程').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); tab('待办与日程').click() })
  const check = (label, id) => {
    assert.equal(document.activeElement, tab(label))
    assert.equal(tab(label).getAttribute('aria-selected'), 'true')
    const search = new URLSearchParams(document.querySelector('output').textContent)
    assert.equal(search.get('tab'), id); assert.equal(search.get('embed'), '1'); assert.equal(search.get('client'), 'virtual')
    assert.equal(document.querySelectorAll('[role=tab][aria-selected=true]').length, 1)
    assert.equal(scrolled.at(-1), label)
    assert.equal(document.querySelector('[role=tabpanel]:not([hidden])').id, tab(label).getAttribute('aria-controls'))
  }
  check('待办与日程', 'agenda')
  for (const [key, label, id] of [['ArrowRight', '文件', 'files'], ['ArrowRight', '课程安排', 'section-课程安排'], ['ArrowRight', '概览', 'overview'], ['ArrowLeft', '课程安排', 'section-课程安排'], ['Home', '概览', 'overview'], ['End', '课程安排', 'section-课程安排']]) {
    // 断言在同一事件中就换了焦点，不能等定时器；因此能覆盖后台定时器降速的回归。
    await React.act(async () => {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      assert.equal(document.activeElement, tab(label))
    })
    check(label, id)
  }
  await React.act(async () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', ctrlKey: true, bubbles: true, cancelable: true })))
  check('课程安排', 'section-课程安排')
} finally {
  await React.act(async () => root.unmount())
  dom.window.close()
}
