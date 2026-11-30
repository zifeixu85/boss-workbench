// WB_TEST_DOM=/absolute/path/to/jsdom/lib/api.js node --test tests/home-cards.events.mjs
import {test} from 'node:test'
import {runCards, fixture} from './fixtures/home-cards-harness.mjs'
test('真实 DOM 事件：风险分组打开项目、最近改动看全/关闭恢复焦点，脚本区分滚动与破页',t=>runCards(t,fixture('./home-cards-events.mjs')))
