// 配色预设（2026-12-01）：确认页和工作台模板同一份；生成的副本要一致；每套的正文、次要文字、按钮文字对比度要过 WCAG AA。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const data = JSON.parse(readFileSync(`${root}scripts/confirm_ui/themes.json`, 'utf8'))
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

test('模板里的配色清单、样式和确认页用的那份，都是按 themes.json 生成的、没有手改', () => {
  execFileSync(process.execPath, [`${root}scripts/sync-themes.mjs`, '--check'], { encoding: 'utf8' })
})

test('12—16 套、编号不重复；浅色素净、暖色、冷色、活泼、深色都有；松石是默认；旧编号都换得到新的', () => {
  const ids = data.themes.map((t) => t.id)
  assert.ok(ids.length >= 12 && ids.length <= 16, `现在 ${ids.length} 套`)
  assert.equal(new Set(ids).size, ids.length)
  for (const g of ['浅色·素净', '暖色', '冷色', '活泼', '深色']) assert.ok(data.themes.some((t) => t.group === g), g)
  assert.equal(data.default, 'jade')
  for (const [old, now] of Object.entries(data.legacy)) assert.ok(ids.includes(now), `${old} → ${now}`)
  for (const t of data.themes) {
    assert.ok(t.name && t.fit && t.group, t.id)
    assert.ok(t.source.from === 'boss-workbench' || (t.source.from === 'tweakcn' && t.source.commit), `${t.id} 要写清来源`)
  }
})

test('对比度：正文、次要文字和底色，按钮文字和按钮，侧栏文字和侧栏，都过 WCAG AA（4.5）', () => {
  for (const t of data.themes) {
    const k = t.tokens
    for (const [fg, bg] of [['foreground', 'background'], ['card-foreground', 'card'], ['muted-foreground', 'background'], ['muted-foreground', 'card'], ['primary-foreground', 'primary'], ['sidebar-foreground', 'sidebar'], ['accent-foreground', 'accent']]) {
      const c = contrast(k[fg], k[bg])
      assert.ok(c >= 4.5, `${t.name}（${t.id}）${fg} / ${bg} 只有 ${c.toFixed(2)}`)
    }
  }
})

test('每套配色要的颜色都齐（工作台和确认页预览要用）', () => {
  const need = ['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'border', 'input', 'ring', 'sidebar', 'sidebar-foreground', 'sidebar-primary', 'sidebar-primary-foreground', 'sidebar-accent', 'sidebar-accent-foreground', 'sidebar-border', 'sidebar-ring']
  for (const t of data.themes) for (const k of need) assert.match(t.tokens[k] ?? '', /^#[0-9a-f]{6}$/, `${t.id} 少了 ${k}`)
})
