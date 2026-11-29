#!/usr/bin/env node
// 两边各带一份规则，照原样同步。来源：boss-kb c6fafca；不改那边、不装依赖。
// node scripts/sync-kb-rules.mjs --check ../boss-kb（去掉 --check 才更新副本）
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
const { values, positionals } = parseArgs({ options: { check: { type: 'boolean' }, ref: { type: 'string', default: 'c6fafca' } }, allowPositionals: true })
const check = values.check
const from = positionals[0]
if (!from) throw new Error('用法：node scripts/sync-kb-rules.mjs [--check] [--ref <提交>] <boss-kb 文件夹>')
const root = fileURLToPath(new URL('../', import.meta.url))
for (const [source, dest] of [['mapping.mjs', 'kb-mapping.mjs'], ['object-log.mjs', 'object-log.mjs']]) {
  // 读指定提交，不把另一个对话尚未完成的工作区修改带进来。
  const text = execFileSync('git', ['-C', resolve(from), 'show', `${values.ref}:scripts/${source}`], { encoding: 'utf8' })
  const target = resolve(root, 'template/scripts', dest)
  if (check) {
    if (readFileSync(target, 'utf8') !== text) throw new Error(`${dest} 和 boss-kb 不一致；先核对规则再同步、跑测试`)
  } else writeFileSync(target, text)
  console.log(`${dest}：${check ? '一致' : '已同步'}`)
}
