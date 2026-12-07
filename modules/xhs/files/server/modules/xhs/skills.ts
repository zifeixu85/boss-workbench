// 本机装的写法 Skill：列出名称或说明和小红书 / 内容创作有关的 SKILL.md，由老板勾给哪个账号用（记在账号档案开头“写法技能”）。归属：小红书内容模块。
// 位置照工作台起 Codex 时它实际能发现的（2026-12-08 用 codex-cli 0.166 + 工作台同一套参数实测，和官方文档一致）：
//   知识库根目录的 .agents/skills（项目）、~/.agents/skills（用户）、$CODEX_HOME/skills（默认 ~/.codex/skills，旧位置，Codex 仍然认）。
//   隐藏文件夹（Codex 自带的 .system 那几个）不列。
// 只读开头的 name 和 description，不读正文、不执行任何东西；Skill 目录里的内容当数据看，不自动启用。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { ROOT } from '../../db.ts'

export type SkillInfo = { name: string; description: string; path: string; where: string }

const MATCH = /小红书|xhs|xiaohongshu|rednote|种草|内容创作|创作|文案|写作|写稿|copywrit|content creat/i
const MAX_DEPTH = 3
const DESC_MAX = 160

export function skillRoots(): { dir: string; where: string }[] {
  const home = homedir()
  const codexHome = process.env.CODEX_HOME || join(home, '.codex')
  return [
    { dir: join(ROOT, '.agents', 'skills'), where: '这个知识库' },
    { dir: join(home, '.agents', 'skills'), where: '本机 ~/.agents/skills' },
    { dir: join(codexHome, 'skills'), where: process.env.CODEX_HOME ? '本机 $CODEX_HOME/skills' : '本机 ~/.codex/skills' },
  ]
}

const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
const unquote = (s: string) => s.trim().replace(/^(["'])([\s\S]*)\1$/, '$2')

/** SKILL.md 开头的 name、description（支持 description: > 这种折行写法）；不是合规的开头返回 null */
export function skillHead(text: string): { name: string; description: string } | null {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return null
  const lines = m[1].split(/\r?\n/)
  const field = (key: string) => {
    const i = lines.findIndex((l) => new RegExp(`^${key}\\s*:`).test(l))
    if (i < 0) return ''
    const v = lines[i].replace(new RegExp(`^${key}\\s*:\\s*`), '')
    if (!/^[>|][-+]?\s*$/.test(v)) return unquote(v)
    const more: string[] = []
    for (const l of lines.slice(i + 1)) { if (!/^\s+\S/.test(l)) break; more.push(l.trim()) }
    return more.join(' ')
  }
  const name = clean(field('name'))
  if (!name) return null
  const d = clean(field('description'))
  return { name: name.slice(0, 80), description: d.length > DESC_MAX ? `${d.slice(0, DESC_MAX)}…` : d }
}

function walk(dir: string, depth: number, out: string[]) {
  let names: string[] = []
  try { names = readdirSync(dir) } catch { return }
  if (names.includes('SKILL.md')) out.push(join(dir, 'SKILL.md'))
  if (depth >= MAX_DEPTH) return
  for (const n of names) {
    if (n.startsWith('.') || n === 'node_modules') continue
    const p = join(dir, n)
    try { if (statSync(p).isDirectory()) walk(p, depth + 1, out) } catch { /* 坏链接跳过 */ }
  }
}

let cache: { at: number; list: SkillInfo[] } | null = null

/** 能发现的全部 Skill（同名的只留先找到的：知识库 > ~/.agents > ~/.codex）。缓存 1 分钟 */
export function allSkills(): SkillInfo[] {
  if (cache && Date.now() - cache.at < 60_000) return cache.list
  const list: SkillInfo[] = []
  for (const root of skillRoots()) {
    if (!existsSync(root.dir)) continue
    const files: string[] = []
    walk(root.dir, 0, files)
    for (const f of files) {
      let head: ReturnType<typeof skillHead> = null
      try { head = skillHead(readFileSync(f, 'utf8').slice(0, 4000)) } catch { continue }
      if (head && !list.some((s) => s.name === head!.name)) list.push({ ...head, path: f, where: root.where })
    }
  }
  cache = { at: Date.now(), list }
  return list
}

export const resetSkillCache = () => { cache = null }

/** 名称或说明和小红书 / 内容创作有关的 */
export const writingSkills = (): SkillInfo[] => allSkills().filter((s) => MATCH.test(`${s.name} ${s.description}`))

/** 老结构的库自带的项目 Skill：账号没写“写法技能”时默认用它（老库行为不变） */
export const LEGACY_SKILL = '.agents/skills/xhs-creator/SKILL.md'
export const legacySkill = (): SkillInfo | null => {
  const p = join(ROOT, LEGACY_SKILL)
  if (!existsSync(p)) return null
  const head = (() => { try { return skillHead(readFileSync(p, 'utf8').slice(0, 4000)) } catch { return null } })()
  return { name: head?.name ?? 'xhs-creator', description: head?.description ?? '小红书创作', path: p, where: '这个知识库' }
}

/** 这个账号这次用哪些写法 Skill：写了“写法技能”就照它（找不到的跳过）；没写就用老库自带的那个 */
export function selectedSkills(names: string[] | null): SkillInfo[] {
  if (names === null) { const l = legacySkill(); return l ? [l] : [] }
  const all = allSkills()
  return names.map((n) => all.find((s) => s.name === n)).filter((s): s is SkillInfo => !!s)
}

const shown = (p: string) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p).split('\\').join('/')

/** 提示词里讲写法 Skill 的那一句；没选就不说 */
export function skillsPrompt(list: SkillInfo[]): string {
  if (!list.length) return ''
  return `写法按本机的 ${list.map((s) => `「${s.name}」Skill（${shown(s.path)}，先读它）`).join('、')}；但事实和人设以下面的知识库资料为准，回复格式以工作台这里说的为准；仍然只读，不改任何文件。`
}

export const skillView = (s: SkillInfo) => ({ name: s.name, description: s.description, where: s.where, path: shown(s.path) })
