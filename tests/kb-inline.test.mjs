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

test('整篇 Markdown 与身份来源：双链不截断、相对来源保留 embed，占位链接只显示标题', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import React from 'react';
    import assert from 'node:assert/strict';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MemoryRouter } from 'react-router';
    import { Markdown } from './src/components/markdown.tsx';
    const text = '---\\n来源:\\n  - "[[关于我/画像|画像]]"\\n  - "[原件](../../原件/访谈.md)"\\n  - "原件/笔记.md"\\n---\\n[💼 远山年货团购方案](<原对话链接>) [[关于我/画像|画像]] [有效网页](<https://example.com>) [危险](javascript:alert%281%29)';
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, {initialEntries:['/?embed=1']}, React.createElement(Markdown, {source:text,basePath:'助理/总助/IDENTITY.md'})));
    assert.equal((html.match(/>画像<\\/a>/g)||[]).length,2);
    assert.match(html, /embed=1/); assert.match(html, /💼 远山年货团购方案/);
    assert.match(html, /href="https:\\/\\/example.com"/);
    assert.doesNotMatch(html, /原对话链接|画像\\]\\]|\\[💼|javascript:|wbwiki:/);
    console.log('身份来源与派单短链接通过');
  `], { cwd, encoding: 'utf8', env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.app.json' } })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('真实概览渲染：共用小节只显示一次、老板叫法、相同下一步双来源；不同保留两边，方框只给待办', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import React from 'react';
    import assert from 'node:assert/strict';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { MemoryRouter } from 'react-router';
    import { KnowledgeSummary } from './src/features/objects/knowledge-summary.tsx';
    import { comparableStep } from './shared/object-detail.ts';
    import { DEFAULT_TABS } from './shared/object-layout.ts';
    const d={layout:{tabs:DEFAULT_TABS},core:{next:'周三,看样品.'},knowledge:{path:'客户/虚构.md',now:'周三，看样品。',next:[{text:'周三，看样品。',done:false,checkbox:false}],sectionNames:{现在:'当前判断与下一步',下一步:'当前判断与下一步'}}};
    const render=()=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(React.Fragment,null,...['现在','下一步'].map(part=>React.createElement(KnowledgeSummary,{key:part,d,part})))));
    let html=render(); assert.equal((html.match(/周三，看样品。/g)||[]).length,1); assert.match(html,/当前判断与下一步/); assert.match(html,/知识库与工作台一致/); assert.doesNotMatch(html,/□|☑/);
    d.core.next='周四寄出'; html=render(); assert.match(html,/周四寄出/); assert.equal((html.match(/周三，看样品。/g)||[]).length,1); assert.doesNotMatch(html,/两边一致|工作台一致/);
    d.knowledge.sectionNames={现在:'目前情况',下一步:'跟进安排'}; d.knowledge.now='还在谈'; d.knowledge.next=[{text:'提交',done:false,checkbox:true},{text:'已寄出',done:true,checkbox:true},{text:'普通条目',done:false,checkbox:false}]; html=render();
    assert.match(html,/目前情况/); assert.match(html,/跟进安排/); assert.equal((html.match(/□/g)||[]).length,1); assert.equal((html.match(/☑/g)||[]).length,1);
    assert.equal(comparableStep(' A，B。 '),comparableStep('A,B.')); assert.notEqual(comparableStep('1.0'), comparableStep('10'));
    console.log('去重与待办渲染通过');
  `], { cwd, encoding: 'utf8', env: { ...process.env, TSX_TSCONFIG_PATH: 'tsconfig.app.json' } })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
