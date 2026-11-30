import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kbHref } from './kb-links.ts'
test('Markdown 相对链接、双链和标题锚点使用知识库阅读地址', () => {
  assert.equal(kbHref('../../04-客户/远山科技.md', '06-项目/远山/README.md'), '/kb?path=04-%E5%AE%A2%E6%88%B7%2F%E8%BF%9C%E5%B1%B1%E7%A7%91%E6%8A%80.md')
  assert.equal(kbHref('04-客户/远山科技#报价', '', true), '/kb?path=04-%E5%AE%A2%E6%88%B7%2F%E8%BF%9C%E5%B1%B1%E7%A7%91%E6%8A%80.md#%E6%8A%A5%E4%BB%B7')
  assert.equal(kbHref('https://example.com'), 'https://example.com')
})
test('危险协议、坏转义、目录越界不生成可点击地址', () => {
  for (const href of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//evil.test', '%zz', '../../../秘密.md', 'java\nscript:alert(1)', '..\\秘密.md']) assert.equal(kbHref(href, '项目/演示.md'), null, href)
})
