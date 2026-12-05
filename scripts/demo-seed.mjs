#!/usr/bin/env node
// 课堂演示灌入（哆啦夹具，见 demo-seed-dora.mjs 和 references/哆啦演示数据.md）。
// 必须显式 --instance <演示知识库根> --demo；无参数不做任何写入。保护规则在 demo-guard.mjs。
import { parseArgs } from 'node:util'
import { usage } from './demo-guard.mjs'

const { values: args } = parseArgs({ options: { instance: { type: 'string' }, app: { type: 'string' }, demo: { type: 'boolean' }, fixture: { type: 'string' } } })
const fixtureName = args.fixture ?? 'dora'
if (fixtureName !== 'dora') { console.error(`未知夹具：${fixtureName}；只支持 dora（默认）`); process.exit(1) }
if (!args.instance || !args.demo) { console.log(usage); process.exit(0) }
const { seedDora } = await import('./demo-seed-dora.mjs')
await seedDora(args)
