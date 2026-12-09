// 大客户管理模块的整体测试：把模板拷进临时文件夹当一个工作台，先只有联系人，装上 modules/accounts，用一遍
// （标大客户、改负责人、标在等谁、按人看），做类型检查，再拿掉：客户数据都还在。要先在 template/ 装好依赖（npm install）。
// 运行（仓库根目录）：node --test tests/module-accounts.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import os from 'node:os'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = join(REPO, 'template')
const PACK = join(REPO, 'modules', 'accounts')
const ready = existsSync(join(TEMPLATE, 'node_modules', 'hono'))
const PAGES = ['/clients/key', '/clients/pipeline', '/clients/follow', '/clients/care', '/clients/extract', '/clients/receivables']

function workbench(tag) {
  const tmp = mkdtempSync(join(os.tmpdir(), `wb-accounts-${tag}-`))
  const KB = join(tmp, '知识库 测试')
  const APP = join(KB, '工作台', '程序')
  const DB = join(KB, '工作台', '数据', 'workbench.db')
  const env = { ...process.env, WORKBENCH_ROOT: KB, WORKBENCH_DB: DB, DEMO_TODAY: '2030-03-05', NO_COLOR: '1' }
  const sh = (cmd, args) => {
    const r = spawnSync(cmd, args, { cwd: APP, env, encoding: 'utf8' })
    return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
  }
  mkdirSync(APP, { recursive: true })
  cpSync(TEMPLATE, APP, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.vite)([\\/]|$)/.test(src.slice(TEMPLATE.length)) })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(APP, 'node_modules'), 'junction')
  const cli = (...args) => sh(process.execPath, ['server/cli.ts', ...args])
  const json = (...args) => { const r = cli(...args, '--json'); assert.equal(r.code, 0, r.out); return JSON.parse(r.out) }
  assert.equal(cli('modules').code, 0, '建数据库')
  return { APP, DB, sh, cli, json, tool: (...args) => sh(process.execPath, ['scripts/module.mjs', ...args]) }
}

test('模板自己只有联系人：没有大客户的页面和命令', { skip: !ready && '先在 template/ 里 npm install' }, () => {
  const { APP, cli } = workbench('core')
  const caps = JSON.parse(cli('capabilities', '--json').out)
  assert.ok(!caps.pages.some((p) => p.key === 'accounts'), '没装就没有大客户管理')
  assert.notEqual(cli('accounts').code, 0, '没装就没有 accounts 命令')
  assert.ok(!existsSync(join(APP, 'src', 'features', 'accounts')))
  const routes = readFileSync(join(APP, 'src', 'app', 'router.tsx'), 'utf8')
  for (const p of PAGES) assert.ok(!routes.includes(`'${p.slice(1)}'`), `核心路由里不再有 ${p}`)
  assert.match(readFileSync(join(APP, 'shared', 'modules.ts'), 'utf8'), /id: 'clients', name: '联系人'/)
})

test('装上大客户管理：联系人数据接着用，标大客户、负责人、在等谁、按人看都能用；拿掉以后数据还在', { skip: !ready && '先在 template/ 里 npm install' }, () => {
  const { APP, DB, sh, cli, json, tool } = workbench('a')
  // 装之前就有的联系人（虚构）
  assert.equal(cli('client-add', '锦川商贸', '--label', '孙蕾', '--next', '2030-03-06').code, 0)
  assert.equal(cli('client-add', '云栖酒店', '--label', '采购部').code, 0)

  const add = tool('add', 'accounts', '--from', PACK, '--no-build')
  assert.equal(add.code, 0, add.out)
  assert.match(add.out, /装好了：大客户管理 0\.1\.0/)
  assert.match(cli('modules').out, /开着 {2}大客户管理（accounts）/)
  assert.match(cli('modules').out, /开着 {2}联系人（clients）/, '联系人跟着开着')

  assert.match(cli('accounts').out, /还没有标成大客户的联系人/)
  assert.notEqual(cli('accounts-key', '锦川商贸', 'on').code, 0, '不写原因不让改')
  assert.match(cli('accounts-key', '锦川商贸', 'on', '--reason', '春节茶礼的企业单').out, /锦川商贸标成大客户了/)
  assert.match(cli('accounts-key', '锦川商贸', 'yes', '--reason', '写错了').out, /写 on（标成大客户）或 off/, '写错不当成取消')
  assert.equal(json('accounts-who', '锦川商贸').key_account ? 1 : 0, 1)
  assert.match(cli('accounts-owner', '锦川商贸', '小艾', '--reason', '以后小艾对接').out, /负责人改成小艾了/)
  assert.match(cli('accounts-waiting', '锦川商贸', '对方', '--reason', '等孙蕾回样品意见').out, /在等对方/)
  const who = json('accounts-who', '锦川商贸')
  assert.deepEqual([who.owner, who.waiting_on, Boolean(who.key_account)], ['小艾', '对方', true])
  const s = json('accounts-stuck')
  assert.equal(s.total, 1, '只算标了大客户的，云栖酒店不在里面')
  assert.match(cli('accounts-stuck').out, /锦川商贸/)
  assert.match(cli('accounts-waiting', '锦川商贸', 'none', '--reason', '样品意见回来了').out, /不再标“在等”/)

  const db = new DatabaseSync(DB, { readOnly: true })
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM crm_edits").get().n >= 4, '每次改都留了记录')
  db.close()

  const caps = JSON.parse(cli('capabilities', '--json').out)
  assert.ok(caps.pages.some((p) => p.key === 'accounts'))
  assert.deepEqual(caps.write.filter((x) => x.module === 'accounts').map((x) => x.command), ['accounts-owner', 'accounts-waiting', 'accounts-key'])
  assert.equal(JSON.parse(cli('open', 'accounts-by-person', '--no-start', '--json').out).path, '/clients/follow?embed=1&view=people')

  const tsApp = sh(join(APP, 'node_modules', '.bin', 'tsc'), ['-b'])
  assert.equal(tsApp.code, 0, `网页类型检查：${tsApp.out}`)
  const pkg = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8'))
  const tsServer = sh(join(APP, 'node_modules', '.bin', 'tsc'), pkg.scripts['check:server'].replace(/^tsc /, '').split(' '))
  assert.equal(tsServer.code, 0, `服务端类型检查：${tsServer.out}`)
  assert.equal(tool('check').code, 0)

  const rm = tool('remove', 'accounts', '--no-build')
  assert.equal(rm.code, 0, rm.out)
  assert.ok(!existsSync(join(APP, 'server', 'modules', 'accounts')) && !existsSync(join(APP, 'src', 'features', 'accounts')))
  assert.equal(readFileSync(join(APP, 'server', 'modules.gen.ts'), 'utf8'), readFileSync(join(TEMPLATE, 'server', 'modules.gen.ts'), 'utf8'))
  assert.equal(json('clients').length ?? json('clients').clients?.length, 2, '拿掉模块，联系人都还在')
  const again = tool('add', 'accounts', '--from', PACK, '--no-build')
  assert.equal(again.code, 0, again.out)
  assert.equal(json('accounts-who', '锦川商贸').owner, '小艾', '再装回来，负责人还在')
})

test('模块包里的需求文档和 references/ 里的是同一份', () => {
  assert.equal(readFileSync(join(PACK, '需求文档.md'), 'utf8'), readFileSync(join(REPO, 'references', '需求文档-客户跟进.md'), 'utf8'))
})
