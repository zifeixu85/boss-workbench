// 滚动（2026-12-01）：老板说“经常无法滚动”。原因是外壳把整页锁成一屏高（h-dvh），只让 main 自己滚，
// 鼠标停在顶栏、左栏上滚轮页面不动；卡片正文又各自是滚动框且 overscroll-contain，滚轮落在卡片上就被吃掉。
// 现在整页（窗口）滚，顶栏、左栏吸顶；卡片正文能滚但滚到头会带动整页。这里守住这几处写法。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')

test('工作台外壳：双层、复杂、Codex 侧栏三种都让整页滚，main 不自己滚，页面吸顶让出顶栏高度', () => {
  for (const [f, top] of [['template/src/app/DualShell.tsx', '56px'], ['template/src/app/ComplexShell.tsx', '48px'], ['template/src/app/PanelShell.tsx', '40px']]) {
    const s = read(f)
    const main = s.match(/<main className="([^"]+)"/)[1]
    assert.doesNotMatch(main, /overflow-y-auto|overflow-auto|h-dvh/, `${f} 的 main 不能自己滚`)
    assert.match(main, new RegExp(`--sticky-top:${top}`), `${f} 页面里吸顶的东西要让出顶栏`)
    assert.doesNotMatch(s, /className="flex h-dvh|grid h-dvh/, `${f} 外层不能锁成一屏高`)
    assert.match(s, /<header className="sticky top-0/, `${f} 顶栏吸顶`)
  }
  assert.match(read('template/src/app/DualShell.tsx'), /sticky top-14 hidden h-\[calc\(100dvh-3\.5rem\)\]/, '双层导航的左栏吸顶、一屏高')
})

test('卡片正文、改动记录：能滚但不 overscroll-contain（滚到头要带动整页，不然鼠标在卡片上就滚不动）', () => {
  assert.doesNotMatch(read('template/src/components/page.tsx').match(/data-slot="panel-body"[^>]+/)[0], /overscroll-contain/)
  assert.doesNotMatch(read('template/src/components/recent-changes.tsx').match(/data-slot="changes-list"[^>]+/)[0], /overscroll-contain/)
})

test('整页滚以后，换页回到顶上、后退回到原来的位置；打开详情抽屉（只改 ?client=）不跳', () => {
  assert.match(read('template/src/app/AppShell.tsx'), /<ScrollRestoration getKey=\{\(loc\) => loc\.pathname\} \/>/)
})

test('确认页：模块列表、配色列表跟着整页滚，不再是吸顶的小滚动框；底部操作条下面留够空', () => {
  const css = read('scripts/confirm_ui/page/style.css')
  for (const sel of ['.mod-list', '.themes']) {
    const rule = css.match(new RegExp(`\\n\\${sel}\\{[^}]*\\}`))[0]
    assert.doesNotMatch(rule, /sticky|overflow:auto|max-height/, `${sel} 不能自己滚`)
  }
  assert.match(css.match(/\.theme-preview\{[^}]*\}/)[0], /overflow:hidden/, '配色预览吸顶但不吃滚轮')
  assert.match(css, /main\{[^}]*padding:32px 24px 140px/, '主内容底部留出底栏的高度')
  assert.doesNotMatch(read('scripts/confirm_ui/page/app.js'), /fitList/)
})
