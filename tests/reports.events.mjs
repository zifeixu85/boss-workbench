// WB_TEST_DOM=/absolute/path/to/jsdom/lib/api.js node --test tests/reports.events.mjs
import { test } from 'node:test'
import { runCards, fixture } from './fixtures/home-cards-harness.mjs'
test('报告真实 DOM：英文别名和未知 kind 改正地址，保留 embed，仍可切期与切类型', t => runCards(t, fixture('./reports-events.mjs')))
