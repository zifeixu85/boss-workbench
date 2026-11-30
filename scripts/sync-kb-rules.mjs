#!/usr/bin/env node
// 原样同步老板知识库的规则和一致性用例；来源提交、目标和指纹在 kb-rules.json。
// node scripts/sync-kb-rules.mjs [--check] [--ref <提交>] ../boss-kb
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
const { values, positionals } = parseArgs({ options: { check: { type: 'boolean' }, ref: { type: 'string' } }, allowPositionals: true })
const from = positionals[0]
if (!from) throw new Error('用法：node scripts/sync-kb-rules.mjs [--check] [--ref <提交>] <boss-kb 文件夹>')
const root = fileURLToPath(new URL('../', import.meta.url))
const configPath = resolve(root, 'scripts/kb-rules.json')
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const ref = execFileSync('git', ['-C', resolve(from), 'rev-parse', values.ref || config.ref], { encoding: 'utf8' }).trim()
// 先把指定提交读全并核对，再写；不把另一个对话的未提交改动带进来。
const sources = config.files.map((file) => ({ ...file, text: execFileSync('git', ['-C', resolve(from), 'show', `${ref}:${file.source}`], { encoding: 'utf8' }) }))
for (const file of sources) {
  for (const dest of file.targets) {
    if (values.check) {
      const actual = readFileSync(resolve(root, dest), 'utf8')
      if (actual !== file.text) {
        const expectedLines = file.text.split('\n'), actualLines = actual.split('\n')
        const line = Array.from({ length: Math.max(expectedLines.length, actualLines.length) }, (_, i) => i).find((i) => expectedLines[i] !== actualLines[i])
        throw new Error(`${file.source} → ${dest} 第 ${line + 1} 行不一致；老板知识库：${expectedLines[line] ?? '<文件结束>'}；工作台：${actualLines[line] ?? '<文件结束>'}`)
      }
    }
  }
}
for (const file of sources) {
  const sha256 = createHash('sha256').update(file.text).digest('hex')
  if (values.check && config.files.find((f) => f.source === file.source).sha256 !== sha256) throw new Error(`${file.source} 的来源指纹不一致；核对提交后重新同步`)
  if (!values.check) for (const dest of file.targets) writeFileSync(resolve(root, dest), file.text)
  console.log(`${file.source}：${values.check ? '一致' : '已同步'}（${file.targets.length} 份）`)
  config.files.find((f) => f.source === file.source).sha256 = sha256
}
if (!values.check) { config.ref = ref; writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n') }
