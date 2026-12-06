// 知识库里写的演示日期（demo_date）：示例库（比如哆啦的示例库）在入口写着“演示日期：2026-12-09”，
// 工作台打开数据库时读一次（db.ts → clock.ts），不用再手动传 DEMO_TODAY。
// 认的写法和搭建时的扫描（scripts/kb_scan.mjs 的 sampleInfo）一致：先看知识库登记（AGENTS.md 里的登记、知识库档案.md），
// 再看根目录 AGENTS.md、README.md 的开头；“演示日期: 2026-12-9”“演示日期：2026-12-09”“demo_date: 2026-12-09”都认。
// 老板自己的库没写演示日期，返回 null，“今天”照旧按真实日期（或环境变量、示例数据里存的）。
// 只读文件、不碰数据库；读不了（没有文件、权限、指向库外的链接）就当没写，不影响工作台打开。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveRegistration } from '../../scripts/registration.mjs'

const RE = /(?:演示日期|demo_date)\s*[|:：]?\s*["'“]?(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/
const HEAD = 8000

/** 一段文字里写的演示日期，统一成 YYYY-MM-DD；没写或不是真有的日子返回 null */
export function demoDateIn(text: string): string | null {
  const m = String(text || '').match(RE)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(y, mo - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

const headOf = (file: string) => { try { return readFileSync(file, 'utf8').slice(0, HEAD) } catch { return '' } }

/** 知识库根目录里写的演示日期和写在哪个文件；没写返回 null */
export function kbDemoDate(root: string): { date: string; from: string } | null {
  try {
    const reg = resolveRegistration(root)
    const d = reg.path ? demoDateIn(reg.text.slice(0, HEAD)) : null
    if (d && reg.path) return { date: d, from: reg.path }
  } catch { /* 登记读不了就看入口文件 */ }
  for (const name of ['AGENTS.md', 'README.md']) {
    const d = demoDateIn(headOf(join(root, name)))
    if (d) return { date: d, from: name }
  }
  return null
}
