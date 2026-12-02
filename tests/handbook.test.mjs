// 在临时安装的工作台中读取相邻 boss-kb 实际新建的库。同一个库同时走三个正常读取入口。
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { checkKb } from '../template/scripts/kb-check.mjs'
import { scanKnowledgeBase } from '../scripts/kb_scan.mjs'

const repo = dirname(dirname(fileURLToPath(import.meta.url)))
const scripts = join(repo, '../boss-kb/scripts')
test('手册库直接接入 kb-check、kb_scan 和已安装的个人助理模块', { skip: !existsSync(join(scripts, 'init.mjs')) }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'workbench-handbook-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const kb = (script, ...args) => execFileSync(process.execPath, [join(scripts, script), root, ...args])
  kb('init.mjs', '--how', '采访', '--focus', '客户')
  const entries = ['工作/产品/冬季试吃/README.md', '客户/山野小铺/README.md']
  kb('new-item.mjs', '--type', '项目', '--domain', '产品', '--name', '冬季试吃', '--source', '虚构采访')
  kb('new-item.mjs', '--type', '客户', '--name', '山野小铺', '--source', '虚构采访')
  writeFileSync(join(root, '工作/产品/冬季试吃/动态.md'), '# 动态\n\n## 2026-12-02\n样品备齐。\n')
  writeFileSync(join(root,'工作/产品/冬季试吃/output/提纲.md'),'---\n类型: 草稿\n确认: 待确认\n---\n虚构提纲。')
  const web = join(root,'工作/产品/冬季试吃/output/试吃展示')
  mkdirSync(join(web,'assets'), {recursive:true})
  writeFileSync(join(web,'index.html'),'<script src="./assets/app.js"></script>')
  writeFileSync(join(web,'assets/app.js'),'document.title = "试吃"')
  const check = checkKb(root)
  assert.equal(check.kbReady, true)
  assert.equal(check.building, '快速版进行中')
  assert.deepEqual(check.pages.find(p => p.id === 'focus').classes.map(c => c.count), [1, 1])
  assert.equal(check.pages.find(p => p.id === 'roles').status, '还没建助理')
  const scan = await scanKnowledgeBase(root)
  assert.equal(scan.format, '老板知识库/4')
  assert.equal(scan.build, '快速版进行中')
  assert.deepEqual(scan.objects.map(o => o.file).sort(), [...entries].sort())
  assert.equal(scan.positions.报告, '全局/报告')
  assert.equal(scan.positions.原件, 'data/原始资料')
  const app = join(root, '工作台/程序')
  mkdirSync(app, { recursive: true })
  cpSync(join(repo, 'template'), app, { recursive: true, filter: p => !/\/(node_modules|dist|\.vite|\.git)(\/|$)/.test(p) })
  symlinkSync(join(repo, 'template/node_modules'), join(app, 'node_modules'))
  const run = args => execFileSync(process.execPath, args, { cwd: app, env: { ...process.env, WORKBENCH_ROOT: root, WORKBENCH_DB: join(root, '工作台/数据/test.db') } })
  run(['scripts/module.mjs', 'add', 'pa', '--from', join(repo, 'modules/pa'), '--no-build'])
  const results = JSON.parse(run(['--input-type=module', '-e', `
    import { open } from './server/db.ts'
    import { allObjects, reportSwitch } from './server/modules/pa/kb.ts'
    import assert from 'node:assert/strict'
    import { objectKnowledge } from './server/modules/pa/object-knowledge.ts'
    import { paRoutes } from './server/modules/pa/routes.ts'
    open()
    const items = objectKnowledge('工作/产品/冬季试吃/README.md').artifacts
    assert.equal(items.length,2)
    const artifact = items.find(f => f.name === '提纲.md')
    assert.ok(artifact.draft)
    // index.ts 的模块分发会移除 /api/m/pa 前缀。
    const res = await paRoutes.request(artifact.href.slice('/api/m/pa'.length))
    assert.equal(res.status,200)
    assert.match(await res.text(),/虚构提纲/)
    const dispatch = url => {
      const moduleUrl = new URL(url)
      moduleUrl.pathname = moduleUrl.pathname.slice('/api/m/pa'.length)
      return paRoutes.request(moduleUrl.href)
    }
    const link = items.find(f => f.name === '试吃展示')
    const redirect = await dispatch(new URL(link.href,'http://localhost'))
    assert.equal(redirect.status,302)
    const page = new URL(redirect.headers.get('location'))
    assert.equal(page.hostname,'artifacts.localhost')
    const html = await dispatch(page)
    assert.equal(html.headers.get('content-security-policy'),null)
    assert.ok((await html.text()).includes('./assets/app.js'))
    const script = await dispatch(new URL('./assets/app.js',page))
    assert.equal(script.headers.get('content-type'),'text/javascript; charset=utf-8')
    assert.equal(await script.text(),'document.title = "试吃"')
    console.log(JSON.stringify({objects: allObjects().map(({object:o}) => [o.path, o.name, o.logPath]), reports: reportSwitch()}))
  `]))
  assert.deepEqual(results.objects.map(row => row[0]).sort(), [...entries].sort())
  assert.deepEqual(results.objects.map(row => row[1]).sort(), ['冬季试吃','山野小铺'].sort())
  for (const [file,,log] of results.objects) assert.equal(log, file.replace('README.md','动态.md'))
  assert.ok(results.reports.周报)
})
