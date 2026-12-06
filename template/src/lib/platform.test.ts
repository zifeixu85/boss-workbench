// 快捷键按平台显示（platform.ts）：Mac 显示 ⌘K，Windows / Linux 显示 Ctrl K；Ctrl+K、⌘K 都能打开搜索。
import test from 'node:test'
import assert from 'node:assert/strict'
import { isApplePlatform, isModLetter, modKeyLabel, shortcutLabel } from './platform.ts'

test('新浏览器看 userAgentData.platform：macOS 是 Mac，Windows、Linux 不是', () => {
  assert.equal(isApplePlatform({ userAgentData: { platform: 'macOS' } }), true)
  assert.equal(isApplePlatform({ userAgentData: { platform: 'Windows' } }), false)
  assert.equal(isApplePlatform({ userAgentData: { platform: 'Linux' } }), false)
})

test('没有 userAgentData 时看 navigator.platform', () => {
  assert.equal(isApplePlatform({ platform: 'MacIntel' }), true)
  assert.equal(isApplePlatform({ platform: 'iPad' }), true)
  assert.equal(isApplePlatform({ platform: 'Win32' }), false)
  assert.equal(isApplePlatform({ platform: 'Linux x86_64' }), false)
  // userAgentData 有但 platform 是空串（部分浏览器）：退回 navigator.platform
  assert.equal(isApplePlatform({ userAgentData: { platform: '' }, platform: 'MacIntel' }), true)
})

test('拿不到平台信息按非 Mac，显示 Ctrl', () => {
  assert.equal(isApplePlatform(undefined), false)
  assert.equal(isApplePlatform(null), false)
  assert.equal(isApplePlatform({}), false)
  assert.equal(modKeyLabel(undefined), 'Ctrl')
})

test('搜索框的提示：Mac 是 ⌘K，Windows / Linux 是 Ctrl K', () => {
  assert.equal(shortcutLabel('K', { userAgentData: { platform: 'macOS' } }), '⌘K')
  assert.equal(shortcutLabel('K', { platform: 'Win32' }), 'Ctrl K')
  assert.equal(shortcutLabel('K', { userAgentData: { platform: 'Linux' } }), 'Ctrl K')
  assert.equal(modKeyLabel({ platform: 'MacIntel' }), '⌘')
  assert.equal(modKeyLabel({ platform: 'Win32' }), 'Ctrl')
})

test('Ctrl+K（Windows）和 ⌘K（Mac）都算，大小写都认', () => {
  assert.equal(isModLetter({ key: 'k', ctrlKey: true }, 'k'), true)
  assert.equal(isModLetter({ key: 'K', ctrlKey: true }, 'k'), true)
  assert.equal(isModLetter({ key: 'k', metaKey: true }, 'k'), true)
})

test('输入法或键盘布局让 e.key 不是字母时，看物理键位 KeyK', () => {
  assert.equal(isModLetter({ key: 'Process', code: 'KeyK', ctrlKey: true }, 'k'), true)
})

test('没按 ⌘ / Ctrl、按着 Alt、正在用输入法拼字、别的字母都不算', () => {
  assert.equal(isModLetter({ key: 'k' }, 'k'), false)
  assert.equal(isModLetter({ key: 'k', ctrlKey: true, altKey: true }, 'k'), false)
  assert.equal(isModLetter({ key: 'k', ctrlKey: true, isComposing: true }, 'k'), false)
  assert.equal(isModLetter({ key: 'j', ctrlKey: true, code: 'KeyJ' }, 'k'), false)
})
