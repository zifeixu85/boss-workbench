import { test } from 'node:test'
import { runCards, prelude } from './fixtures/home-cards-harness.mjs'
test('真实用量组件：空记录为横线、各来源不混合、累计和七天齐全', t => runCards(t, prelude + `
  const {TokenUsageSummary}=await import('./src/components/token-usage.tsx');
  const {sumTokenUsage,usageTotal}=await import('./shared/token-usage.ts');
  const source=(tool,total)=>({tool,name:tool==='codex'?'Codex':'Claude Code',total,d7:total/2,fresh:total,cached:0,output:0,days:[]});
  const a={sessions:1,note:'测试',sources:[source('codex',10000)]};
  const b={sessions:1,note:'测试',sources:[source('claude',20000)]};
  const total=sumTokenUsage([a,b]);assert.equal(total.sources.length,2);assert.equal(usageTotal(total),30000);assert.equal(usageTotal(),-1);
  const html=render(h(TokenUsageSummary,{usage:total}),false);assert.match(html,/Codex/);assert.match(html,/Claude Code/);assert.match(html,/1.0万/);assert.match(html,/2.0万/);assert.match(html,/最近 7 天/);
  assert.equal(render(h(TokenUsageSummary),false).replace(/<[^>]*>/g,''),'—');
`))
