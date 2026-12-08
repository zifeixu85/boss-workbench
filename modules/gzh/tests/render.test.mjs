// 公众号排版（shared/gzh/）的单元测试：Markdown → 行内样式的 HTML、图片占位、外链只留文字、原始 HTML 丢掉、稿件字段规则。
// 排版代码用模板装好的 remark：把 shared/gzh/ 复制到临时文件夹、挂上 template/node_modules 再加载。运行（仓库根目录）：node --test modules/gzh/tests/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import os from 'node:os'

const PACK = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = join(PACK, '..', '..', 'template')
const skip = !existsSync(join(TEMPLATE, 'node_modules', 'remark-parse')) && `先在 template/ 里 npm install（${TEMPLATE}）`

async function load() {
  const tmp = mkdtempSync(join(os.tmpdir(), 'wb-gzh-render-'))
  mkdirSync(join(tmp, 'shared'), { recursive: true })
  cpSync(join(PACK, 'files', 'shared', 'gzh'), join(tmp, 'shared', 'gzh'), { recursive: true })
  symlinkSync(join(TEMPLATE, 'node_modules'), join(tmp, 'node_modules'), 'junction')
  const at = (f) => import(pathToFileURL(join(tmp, 'shared', 'gzh', f)).href)
  return { render: await at('render.ts'), config: await at('theme-config.ts'), draft: await at('draft.ts') }
}
const mods = skip ? null : await load()

const MD = `---
标题: 不显示
---
# 小公司接 AI，先别急着买工具

开头一段，==重点== 和 [外链](https://example.com)，还有 [公众号文章](https://mp.weixin.qq.com/s/abc)。

> 金句一句

## 一、先算账

### 小标题

- 甲
- 乙

| 项 | 值 |
|---|---|
| 甲 | 1 |

![配图](asset:a_abcd1234)

<script>alert(1)</script>

\`\`\`mermaid
graph TD
\`\`\`

## 结语

完。[^1]

[^1]: 注释
`

test('排版：默认摸鱼杂志，样式全写在行内、不带 class / script，和标题相同的一级标题去掉', { skip }, () => {
  const r = mods.render.renderArticle(MD, { title: '小公司接 AI，先别急着买工具', author: '哆啦' })
  assert.match(r.html, /^<section style="/)
  assert.doesNotMatch(r.html, /class=|<script|alert\(1\)|不显示/)
  assert.doesNotMatch(r.html, /<h1/, '和标题一样的一级标题不重复')
  assert.match(r.html, /PART/, '摸鱼杂志的章节标题')
  assert.match(r.html, /重点/)
  assert.match(r.html, /<a href="https:\/\/mp\.weixin\.qq\.com\/s\/abc"/, '公众号文章链接保留')
  assert.doesNotMatch(r.html, /example\.com/, '外链只留文字')
  assert.deepEqual(r.images, [{ src: 'asset:a_abcd1234', alt: '配图' }])
  assert.ok(r.warnings.some((w) => /mermaid/.test(w)))
  assert.ok(r.warnings.some((w) => /外部链接/.test(w)))
  assert.ok(r.warnings.some((w) => /HTML/.test(w)))
  assert.match(r.plain, /开头一段，重点 和 外链/)
  assert.equal(r.firstParagraph.startsWith('开头一段'), true)
})

test('排版：16 种样式都能排、互不一样；色板换颜色', { skip }, () => {
  const { THEME_LIST, PALETTE_LIST } = mods.config
  assert.equal(THEME_LIST.length, 16)
  assert.equal(PALETTE_LIST.length, 5)
  const htmls = THEME_LIST.map((t) => mods.render.renderArticle(MD, { title: 'x', style: { theme: t.key } }).html)
  assert.equal(new Set(htmls).size, 16)
  const a = mods.render.renderArticle(MD, { style: { theme: 'moyu-green', palette: 'emerald' } }).html
  const b = mods.render.renderArticle(MD, { style: { theme: 'moyu-green', palette: 'vermilion' } }).html
  assert.notEqual(a, b)
  assert.doesNotMatch(THEME_LIST.map((t) => t.name).join(), /A梦/, '样式名里不带个人名字')
})

test('图片：工作台的图换成模块地址，别的地址不用', { skip }, () => {
  const { renderArticle, withImages, assetUrl, safeImageUrl } = mods.render
  const r = renderArticle('![a](asset:a_abcd1234)\n\n![b](javascript:alert(1))\n\n![c](https://img.example.com/x.png)')
  const html = withImages(r.html, r.images, assetUrl)
  assert.match(html, /src="\/api\/m\/gzh\/assets\/a_abcd1234\/file"/)
  assert.match(html, /src="https:\/\/img\.example\.com\/x\.png"/)
  assert.doesNotMatch(html, /javascript:/)
  assert.match(html, /显示不了/)
  assert.equal(safeImageUrl('data:image/svg+xml;base64,AAAA'), null)
})

test('封面放进正文、顶部卡片：按设置放', { skip }, () => {
  const { renderArticle } = mods.render
  const r = renderArticle('第一段。\n\n第二段。', { title: 't', cover: 'asset:a_cover123', author: '哆啦', style: { theme: 'moyu-green', topCard: 'author', coverPlacement: 'afterFirstParagraph' } })
  assert.equal(r.images[0].role, 'cover')
  assert.match(r.html, /哆啦/)
  assert.ok(r.html.indexOf('第一段') < r.html.indexOf('gzh-image:0') && r.html.indexOf('gzh-image:0') < r.html.indexOf('第二段'))
  assert.equal(renderArticle('x', { cover: 'asset:a_cover123' }).images.length, 0, '默认封面不放进正文')
})

test('排版设置：不认识的值回默认，存取一致', { skip }, () => {
  const { normalizeStyle, parseStyle, serializeStyle, describeStyle } = mods.config
  assert.deepEqual(normalizeStyle({ theme: 'nope', palette: 'x', fontSize: 99, topCard: 'author' }), { theme: 'moyu-green', fontSize: 20, topCard: 'author' })
  assert.deepEqual(normalizeStyle({ theme: 'ink' }), { theme: 'monochrome' }, '老名字认得')
  assert.deepEqual(parseStyle('坏了'), { theme: 'moyu-green' })
  assert.deepEqual(parseStyle(serializeStyle({ theme: 'business-blue' })), { theme: 'business-blue' })
  assert.equal(describeStyle({ theme: 'moyu-green' }), '摸鱼杂志 · 青竹绿 · 作者名片', '默认和 Skill 一样带作者名片')
})

test('稿件字段：沿用上一版、长度上限、封面只认工作台的图和 https', { skip }, () => {
  const { normalizeDraft, draftProblems, draftHints, sameDraft } = mods.draft
  const prev = normalizeDraft({ title: '旧标题', body: '旧正文', author: '哆啦' })
  const next = normalizeDraft({ body: '新正文', sources: ['[[生意/产品.md]]', '../外面.md', '/etc/x'] }, prev)
  assert.equal(next.title, '旧标题')
  assert.equal(next.body, '新正文')
  assert.deepEqual(next.sources, ['生意/产品.md'])
  assert.ok(!sameDraft(prev, next))
  assert.deepEqual(draftProblems(next), [])
  assert.match(draftProblems({ ...next, title: '字'.repeat(65) })[0].message, /64/)
  assert.match(draftProblems({ ...next, author: '九个字的作者名字啊' })[0].message, /8/)
  assert.match(draftProblems({ ...next, cover: 'file:///x.png' })[0].message, /封面/)
  assert.match(draftProblems({ ...next, body: ' ' })[0].message, /空/)
  assert.ok(draftHints({ ...next, title: '字'.repeat(30) }).some((h) => /两行/.test(h)))
})
