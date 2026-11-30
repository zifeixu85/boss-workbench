import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root = new URL('../', import.meta.url)
const config = JSON.parse(readFileSync(new URL('scripts/kb-rules.json', root), 'utf8'))
const peer = fileURLToPath(new URL('../boss-kb/', root))
for (const f of config.files) test(`规则副本一致：${f.source}`, () => {
  const copies = f.targets.map((p) => readFileSync(new URL(p, root), 'utf8'))
  // 独立 checkout 也校验指纹；相邻有 boss-kb 时再逐行比较工作区，规则变了测试直接指出位置。
  const expected = existsSync(peer) ? readFileSync(`${peer}/${f.source}`, 'utf8') : copies[0]
  for (const [i, actual] of copies.entries()) {
    const a = actual.split('\n'), e = expected.split('\n')
    for (let n = 0; n < Math.max(a.length, e.length); n++) assert.equal(a[n], e[n], `${f.source} → ${f.targets[i]} 第 ${n + 1} 行`)
    assert.equal(createHash('sha256').update(actual).digest('hex'), f.sha256, `${f.targets[i]} 和已同步提交 ${config.ref} 的指纹不一致`)
  }
})
test('按固定提交检查全部规则副本（不读未提交改动）', { skip: !existsSync(peer) }, () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('scripts/sync-kb-rules.mjs', root)), '--check', peer], { encoding: 'utf8' })
})
