import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyArtifacts, objectFolder, allowedPart, type ArtifactInput } from '../files/server/modules/pa/artifact-list.ts'

const file = (path: string, extra = {}): ArtifactInput => ({ path, size: 30000, ...extra })
test('网页包、单页及其资源、两层嵌套和待确认草稿', () => {
  const rows = classifyArtifacts([
    file('展览/index.html'), file('展览/展品.jpg'), file('展览/附件/说明.pdf'),
    file('样张.html'), file('样张_files/photo.png'), file('assets/设计.png'),
    file('资料/文稿/方案.md', { draft: true }),
  ])
  assert.deepEqual(rows.map(r => [r.name, r.related, r.draft]).sort(),
    [['展览', 2, false], ['样张.html', 2, false], ['方案.md', 0, true]].sort())
})
test('文档、媒体、图片和临时文件', () => {
  const keep = 'md pdf docx xlsx pptx csv txt mp3 m4a mp4 mov jpg jpeg png svg gif webp'.split(' ').map(ext => file('成果.' + ext))
  const skip = ['logo.jpg','图标-icon.png','favicon.svg','a.ico','app.js','app.css','a.json','a.map','f.woff','.隐私.md','node_modules/pkg/README.md','~$方案.docx','a.tmp'].map(p => file(p))
  assert.deepEqual(classifyArtifacts([...keep,...skip,file('小图.png',{width:256,height:900}),file('小文件.jpg',{size:1024})]).map(r=>r.path).sort(),keep.map(r=>r.path).sort())
  assert.deepEqual(classifyArtifacts([]), [])
  assert.deepEqual(classifyArtifacts(skip), [])
})

import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { artifactUrl,serveArtifact } from '../files/server/modules/pa/artifact-service.ts'
import { scanArtifacts,outputNames } from '../files/server/modules/pa/artifact-files.ts'

test('受限文件响应、中文空格与 Windows 路径、注册目录及旧别名', async t => {
  const root = mkdtempSync(join(tmpdir(),'然姐 '))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  const base = '助理/内容助理/成果 文件'
  assert.deepEqual(outputNames('## 成果\n| 项目 | 内容 |\n|---|---|\n| 成果文件夹 | 成果 文件 |\n'),['成果 文件','output','产出','草稿'])
  const dir = join(root,base)
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'案例.html'),'<link rel="stylesheet" href="资源.css"><img src="配图.png">')
  writeFileSync(join(dir,'资源.css'),'p { color: black }')
  writeFileSync(join(dir,'配图.png'),Buffer.alloc(40000))
  writeFileSync(join(dir,'报价.md'),'---\n类型: 草稿\n确认: 待确认\n---\n')
  writeFileSync(join(dir,'方案.docx'),'示例')
  writeFileSync(join(dir,'配置.json'),'{}')
  symlinkSync(root,join(dir,'别名'))
  const allowed = (p:string) => p===base
  const origin = 'http://artifacts.localhost:4527'
  const request = (rel:string, owner=base) => serveArtifact(new URL(artifactUrl(owner,rel),origin),root,allowed,()=>true,origin)
  const html = request('案例.html')
  assert.equal(html.status,200)
  assert.equal(html.headers.get('content-security-policy'),null)
  assert.match(await html.text(),/资源.css/)
  assert.equal(await request('资源.css').text(),'p { color: black }')
  assert.match(request('方案.docx').headers.get('content-disposition')!,/attachment/)
  assert.match(await request('').text(),/报价.md/)
  for (const invalid of ['C:\\资料\\草稿.md','..\\草稿.md','别名/AGENTS.md']) assert.equal(request(invalid).status,404)
  assert.equal(request('报价.md','全局').status,404)
  const files = scanArtifacts(root,base,()=>true)
  assert.equal(files.find(f=>f.path==='报价.md')?.draft,true)
  assert.equal(files.find(f=>f.path==='案例.html')?.related,3)
  assert.ok(!files.some(f=>f.path==='配图.png'))
})

test('正向识别 Windows 对象路径与自定入口，平铺档案不能共用成果目录', () => {
  assert.equal(objectFolder('工作\\烘焙 上新\\README.md'), '工作/烘焙 上新')
  assert.equal(objectFolder('工作/烘焙 上新/总览.md',['*/总览.md']), '工作/烘焙 上新')
  assert.equal(objectFolder('客户/山野小铺.md',['*.md']), null)
  assert.equal(allowedPart('..'), false)
})

test('网页包在独立源加载相对资源，成果清单只展示入口', async t => {
  const root = mkdtempSync(join(tmpdir(), 'artifact-web-'))
  t.after(() => rmSync(root, { recursive:true, force:true }))
  const base = '项目/展览/output'
  const dir = join(root,base,'现场 样张')
  mkdirSync(join(dir,'assets'), {recursive:true})
  const markup = '<script type="module" src="./assets/app.mjs"></script>'
  writeFileSync(join(dir,'index.html'), markup)
  const assets = [
    ['app.mjs','text/javascript','import "./render.js"'],
    ['render.js','text/javascript','document.title = "展览"'],
    ['theme.css','text/css','body {color: navy}'],
    ['数据.json','application/json','{"title":"展览"}'],
    ['model.bin','application/octet-stream','binary fixture'],
    ['title.woff2','font/woff2','font fixture'],
    ['view.png','image/png','image fixture'],
  ]
  for (const [name,,data] of assets) writeFileSync(join(dir,'assets',name), data)

  const origin = 'http://artifacts.localhost:4527'
  const read = (url:URL) => serveArtifact(url,root,b => b === base,() => true,origin)
  const rows = scanArtifacts(root,base,() => true)
  assert.deepEqual(rows.map(r => [r.path, r.related]), [['现场 样张/index.html', assets.length]])
  const entry = new URL(artifactUrl(base,rows[0].path) + '?lang=zh','http://127.0.0.1:4527')
  const redirect = read(entry)
  assert.equal(redirect.status,302)
  const page = new URL(redirect.headers.get('location')!)
  assert.equal(page.origin,origin)
  assert.equal(page.pathname + page.search,entry.pathname + entry.search)
  const html = read(page)
  assert.equal(html.headers.get('content-type'),'text/html; charset=utf-8')
  assert.equal(html.headers.get('content-security-policy'),null)
  assert.equal(await html.text(),markup)
  for (const [name,mime,data] of assets) {
    const response = read(new URL('./assets/' + name + '?v=1',page))
    assert.equal(response.status,200,name)
    assert.equal(response.headers.get('content-type')?.split(';')[0],mime,name)
    assert.equal(response.headers.get('content-security-policy'),null,name)
    assert.equal(response.headers.get('x-content-type-options'),'nosniff',name)
    assert.equal(await response.text(),data,name)
  }

  writeFileSync(join(root,'outside.js'),'outside')
  symlinkSync(join(root,'outside.js'),join(dir,'linked.js'))
  symlinkSync(root,join(dir,'alias'))
  for (const rel of ['linked.js','alias/outside.js','../../outside.js','..%2foutside.js','%2e%2e%5coutside.js']) {
    assert.equal(read(new URL(rel,page)).status,404,rel)
  }
  assert.equal(read(new URL(artifactUrl('../项目/展览/output','outside.js'),origin)).status,404)
  assert.equal(read(new URL(artifactUrl('未登记/output','assets/app.mjs'),origin)).status,404)
  assert.equal(serveArtifact(new URL('./assets/app.mjs',page),root,() => true,() => false,origin).status,404)
})
