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

import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { artifactUrl,serveArtifact } from '../files/server/modules/pa/artifact-service.ts'
import { scanArtifacts,outputNames } from '../files/server/modules/pa/artifact-files.ts'

test('受限文件响应、中文空格与 Windows 路径、注册目录及旧别名', async () => {
  const root = mkdtempSync(join(tmpdir(),'然姐 '))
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
  const request = (rel:string, owner=base) => serveArtifact(new URL(artifactUrl(owner,rel),'http://workbench.local'),root,allowed,()=>true)
  const html = request('案例.html')
  assert.equal(html.status,200)
  const csp = html.headers.get('content-security-policy')!
  assert.match(csp,/sandbox;/)
  assert.doesNotMatch(csp,/allow-scripts|allow-same-origin/)
  assert.equal(await request('资源.css').text(),'p { color: black }')
  assert.match(request('方案.docx').headers.get('content-disposition')!,/attachment/)
  assert.match(await request('').text(),/报价.md/)
  for (const invalid of ['配置.json','C:\\资料\\草稿.md','..\\草稿.md','别名/AGENTS.md']) assert.equal(request(invalid).status,404)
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
