// 配色编号和浅深（2026-12-01）：旧编号换成新的；以前单独一项的深色（夜墨）= 松石 + 深色；默认松石、浅色
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_APPEARANCE, DEFAULT_THEME, THEME_IDS, isThemeId, legacyAppearance, normalizeAppearance, normalizeTheme } from './theme-presets.ts'
import { settingsInput } from './schema.ts'

test('默认松石、浅色；松石、原木排最前', () => {
  assert.equal(DEFAULT_THEME, 'jade')
  assert.equal(DEFAULT_APPEARANCE, 'light')
  assert.deepEqual(THEME_IDS.slice(0, 2), ['jade', 'wood'])
})

test('旧编号：night = 松石 + 深色；navy、0.5.14 的十几套换成相近的一套；认不出的报错，不悄悄换', () => {
  assert.equal(normalizeTheme('night'), 'jade')
  assert.equal(legacyAppearance('night'), 'dark')
  assert.equal(normalizeTheme('wood'), 'wood', '原木还在')
  assert.equal(normalizeTheme('navy'), 'modern-minimal')
  assert.equal(normalizeTheme('cosmic-night'), 'default')
  assert.equal(legacyAppearance('cosmic-night'), 'dark')
  assert.equal(legacyAppearance('jade'), undefined)
  assert.equal(isThemeId('随便'), false)
  assert.equal(normalizeAppearance('奇怪'), 'light')
  assert.equal(settingsInput.parse({ theme: 'night' }).theme, 'jade')
  assert.equal(settingsInput.parse({ appearance: 'system' }).appearance, 'system')
  assert.throws(() => settingsInput.parse({ appearance: 'dim' }))
  assert.throws(() => settingsInput.parse({ theme: '随便' }))
})
