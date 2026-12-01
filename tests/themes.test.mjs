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

test('12—16 套常用配色、编号不重复；松石、原木在最前面，松石是默认、浅色是默认；只写预设原名；旧编号都换得到新的', () => {
  const ids = data.themes.map((t) => t.id)
  assert.ok(ids.length >= 12 && ids.length <= 16, `现在 ${ids.length} 套`)
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(ids.slice(0, 2), ['jade', 'wood'])
  assert.equal(data.default, 'jade')
  assert.equal(data.appearanceDefault, 'light')
  for (const t of data.themes) {
    assert.match(t.name, /^[A-Za-z0-9 ]+$/, `${t.id} 只写英文原名`)
    assert.ok(t.source.from === 'boss-workbench' || (t.source.from === 'tweakcn' && t.source.commit), `${t.id} 要写清来源`)
    assert.doesNotMatch(t.name, /Claude|Vercel|Supabase|Twitter|T3|Doom/, `${t.id} 不用别人的品牌名`)
  }
  for (const [old, now] of Object.entries(data.legacy)) assert.ok(ids.includes(now.theme), `${old} → ${now.theme}`)
  assert.deepEqual(data.legacy.night, { theme: 'jade', appearance: 'dark' }, '以前选了夜墨 = 松石 + 深色')
  assert.ok(!ids.includes('night'), '深色不再单独占一项')
})

test('对比度：浅色、深色两份里，正文、次要文字和底色，按钮文字和按钮，侧栏文字和侧栏，正文写在强调底色上，都过 WCAG AA（4.5）', () => {
  for (const t of data.themes) for (const mode of ['light', 'dark']) {
    const k = t[mode]
    for (const [fg, bg] of [['foreground', 'background'], ['card-foreground', 'card'], ['muted-foreground', 'background'], ['muted-foreground', 'card'], ['primary-foreground', 'primary'], ['sidebar-foreground', 'sidebar'], ['accent-foreground', 'accent'], ['foreground', 'accent']]) {
      const c = contrast(k[fg], k[bg])
      assert.ok(c >= 4.5, `${t.name}（${t.id}，${mode}）${fg} / ${bg} 只有 ${c.toFixed(2)}`)
    }
  }
})

test('每套浅色、深色要的颜色都齐；圆角、阴影、间距、字距都有，不只是颜色', () => {
  const need = ['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'border', 'input', 'ring', 'sidebar', 'sidebar-foreground', 'sidebar-primary', 'sidebar-primary-foreground', 'sidebar-accent', 'sidebar-accent-foreground', 'sidebar-border', 'sidebar-ring']
  for (const t of data.themes) {
    for (const mode of ['light', 'dark']) for (const k of need) assert.match(t[mode][k] ?? '', /^#[0-9a-f]{6}$/, `${t.id} ${mode} 少了 ${k}`)
    assert.match(t.style.radius, /^[\d.]+rem$/, t.id)
    assert.match(t.style.spacing, /^[\d.]+rem$/, t.id)
    assert.ok(t.style.shadow.paper || (t.style.shadow.light && t.style.shadow.dark), `${t.id} 阴影`)
    assert.ok(['sans', 'mono', 'serif'].includes(t.style.font), t.id)
  }
  assert.ok(new Set(data.themes.map((t) => t.style.radius)).size >= 5, '圆角要有明显差别')
  const css = readFileSync(`${root}template/src/styles/themes.css`, 'utf8')
  for (const t of data.themes) {
    assert.ok(css.includes(`:root[data-theme="${t.id}"] {`) && css.includes(`:root[data-theme="${t.id}"].dark {`), `${t.id} 浅色、深色两组`)
  }
  assert.match(css, /--theme-shadow-paper:/)
  assert.match(css, /--radius: 0rem;/, 'Mono 是直角')
})

test('松石、原木不变样：浅色还是原来的颜色和圆角、阴影；松石的深色就是原来的夜墨', () => {
  const jade = data.themes.find((t) => t.id === 'jade'), wood = data.themes.find((t) => t.id === 'wood')
  assert.equal(jade.light.primary, '#2e6b55'); assert.equal(jade.light.background, '#f6f5f0')
  assert.equal(wood.light.primary, '#8a5a2b'); assert.equal(wood.light.background, '#f8f4ec')
  assert.equal(jade.dark.background, '#131a17'); assert.equal(jade.dark.primary, '#5fae8c')
  for (const t of [jade, wood]) { assert.equal(t.style.radius, '0.625rem'); assert.match(t.style.shadow.paper, /0 8px 24px -14px/) }
})
