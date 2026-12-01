import { test } from 'node:test'
import { runCards, fixture } from './fixtures/home-cards-harness.mjs'
test('对话表格与打开入口：演示提示、Codex/Claude 链接、CLI 回退、WorkBuddy 筛选和项目消耗排序', t => runCards(t, fixture('./session-list-events.mjs')))
