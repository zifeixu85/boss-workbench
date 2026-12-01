import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kbHref, kbSourceFile, kbMarkdown } from './kb-links.ts'
test('Markdown 相对链接、双链和标题锚点使用知识库阅读地址', () => {
  assert.equal(kbHref('../../04-客户/远山科技.md', '06-项目/远山/README.md'), '/kb?path=04-%E5%AE%A2%E6%88%B7%2F%E8%BF%9C%E5%B1%B1%E7%A7%91%E6%8A%80.md')
  assert.equal(kbHref('04-客户/远山科技#报价', '', true), '/kb?path=04-%E5%AE%A2%E6%88%B7%2F%E8%BF%9C%E5%B1%B1%E7%A7%91%E6%8A%80.md#%E6%8A%A5%E4%BB%B7')
  assert.equal(kbHref('https://example.com'), 'https://example.com')
})
test('危险协议、坏转义、目录越界不生成可点击地址', () => {
  for (const href of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//evil.test', '%zz', '../../../秘密.md', 'java\nscript:alert(1)', '..\\秘密.md', '<原对话链接>', '原对话链接']) assert.equal(kbHref(href, '项目/演示.md'), null, href)
  assert.equal(kbMarkdown('[对话](<原对话链接>)'), '对话')
  assert.equal(kbMarkdown('`[[画像]]`\n```md\n[[画像]]\n```'), '`[[画像]]`\n```md\n[[画像]]\n```')
})
test('来源文件列表保留 Markdown 短名，裸相对路径也解析后显示文件名', () => {
  assert.deepEqual(kbSourceFile('- [原文](../原始/记录.md)', '项目/样品.md'), {name:'[原文](../原始/记录.md)'})
  assert.deepEqual(kbSourceFile('../原始/记录.md', '项目/样品.md'), {name:'记录',to:'/kb?path=%E5%8E%9F%E5%A7%8B%2F%E8%AE%B0%E5%BD%95.md'})
  assert.deepEqual(kbSourceFile('原始/记录.md', '项目/样品.md'), {name:'记录',to:'/kb?path=%E5%8E%9F%E5%A7%8B%2F%E8%AE%B0%E5%BD%95.md'})
  assert.equal(kbSourceFile('../../秘密.md', '项目/样品.md').to, undefined)
})
test('报告项目和原对话链接保留准确入口，拒绝任意协议和越界参数', () => {
  assert.equal(kbHref('codex://threads/abc-123'), 'codex://threads/abc-123')
  assert.equal(kbHref('claude://code/continue?session=abc-123'), 'claude://code/continue?session=abc-123')
  assert.equal(kbHref('/progress?s=codex:demo-task-1-1'), '/progress?s=codex%3Ademo-task-1-1')
  assert.equal(kbHref('/focus/-?o=' + encodeURIComponent('项目/样品.md')), '/focus/-?o=' + encodeURIComponent('项目/样品.md'))
  for (const href of ['codex://delete/all', 'claude://code/continue?session=x&exec=sh', '/focus/-?o=../private', '/progress?s=javascript:bad']) assert.equal(kbHref(href), null)
})
