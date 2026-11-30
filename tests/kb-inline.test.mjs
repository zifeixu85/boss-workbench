import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../template/', import.meta.url))
test('真实 React 渲染：短链接、双链、embed 保留，HTML 和危险链接没有执行入口', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MemoryRouter } from 'react-router';
    import { KbInline } from './src/components/kb-inline.tsx';
    console.log(renderToStaticMarkup(React.createElement(MemoryRouter, {initialEntries:['/?embed=1']}, React.createElement(KbInline, {basePath:'项目/演示.md', text:'[客户档案](../客户/虚构.md) [[客户/虚构|短名]] **加粗** <img src=x onerror=alert(1)> [不安全](javascript:alert%281%29)'}))));
  `], { cwd, encoding: 'utf8', env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.app.json' } })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, />客户档案<\/a>/)
  assert.match(result.stdout, />短名<\/a>/)
  assert.match(result.stdout, /embed=1/)
  assert.match(result.stdout, /<strong>加粗<\/strong>/)
  assert.doesNotMatch(result.stdout, /javascript:|onerror|<img|\[客户档案\]|\.\.\//)
})

test('通用详情页签真实渲染：地址选中、ARIA 关联、可横滑容器和空页签', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MemoryRouter } from 'react-router';
    import { ObjectDetailTabs } from './src/components/object-detail-tabs.tsx';
    import { DEFAULT_TABS } from './shared/object-layout.ts';
    console.log(renderToStaticMarkup(React.createElement(MemoryRouter, {initialEntries:['/?embed=1&tab=section-课程安排']}, React.createElement(ObjectDetailTabs, {cards:[],tabs:[...DEFAULT_TABS,{id:'section-课程安排',label:'课程安排',sections:[]}],renderSection:(key)=>key}))));
  `], { cwd, encoding: 'utf8', env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.app.json' } })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /role="tablist"/)
  assert.match(result.stdout, /role="tab"[^>]*aria-selected="true"[^>]*>课程安排<\/button>/)
  assert.match(result.stdout, /role="tabpanel"/)
  assert.match(result.stdout, /aria-controls=/)
  assert.match(result.stdout, /aria-labelledby=/)
  assert.match(result.stdout, /overflow-x-auto/)
  assert.match(result.stdout, /这一页还没有登记要显示的内容/)
})
