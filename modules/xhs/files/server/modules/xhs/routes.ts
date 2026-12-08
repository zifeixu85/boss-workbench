// 小红书内容中心的接口：/api/m/xhs/…（模块包的接口都挂在 /api/m/<模块编号>/ 下）。归属：小红书内容模块。 创作页账号读取接口。
// 底座留下的只读接口（account notes topics schedule drafts assets today）保留；内容中心的在下面。
import { moduleApp } from '../../module-kit.ts'
import * as content from './service.ts'
import * as pieces from './pieces.ts'
import * as studio from './studio.ts'
import * as stats from './stats.ts'
import * as reviews from './reviews.ts'
import * as topics from './topics.ts'
import * as center from './center.ts'
import * as notesUpload from './notes-upload.ts'
import { accountDaily } from './account-import.ts'
import { checkRules } from './checks.ts'
import { codexStatus } from './codex.ts'
import { identity } from '../../services/identity.ts'
import { readFileSync } from 'node:fs'
import { putChatImage, assetFile } from './chat-image.ts'
import { listAccounts, setAccountSkills } from './accounts.ts'
import * as covers from './cover-gen.ts'
import { writingSkills } from './skills.ts'
import { BadRequest } from '../../services/common.ts'
import { logChange } from '../../db.ts'

const ok = <T>(data: T) => ({ ok: true as const, data })
const WEB = '网页' as const
const body = async (c: { req: { json: () => Promise<unknown> } }) => (await c.req.json().catch(() => ({}))) as Record<string, unknown>

export const xhsRoutes = moduleApp()
const contentRoutes = xhsRoutes
// 只读账号清单，登记仍由原有命令完成。
contentRoutes.get('/accounts', (c) => c.json(ok(listAccounts())))
// 底座的只读接口
contentRoutes.get('/account', (c) => c.json(ok(content.account())))
contentRoutes.get('/pillars', (c) => c.json(ok(content.pillars())))
contentRoutes.get('/notes', (c) => c.json(ok(content.notes())))
contentRoutes.get('/notes/:id', (c) => c.json(ok(content.note(c.req.param('id')))))
contentRoutes.get('/topics', (c) => c.json(ok(content.topics(c.req.query('date') || undefined))))
contentRoutes.get('/schedule', (c) => c.json(ok(content.schedule(c.req.query('from') || undefined, c.req.query('to') || undefined))))
contentRoutes.get('/drafts', (c) => c.json(ok(content.drafts())))
contentRoutes.get('/drafts/:id', (c) => c.json(ok(content.draft(c.req.param('id')))))
contentRoutes.get('/assets', (c) => c.json(ok(content.assets())))
contentRoutes.get('/today', (c) => c.json(ok(content.todayPlan())))
// 素材图片（对话里放进稿子的图）
contentRoutes.get('/assets/:id/file', (c) => {
  const f = assetFile(c.req.param('id'))
  const ext = f.split('.').pop()!.toLowerCase()
  const type = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/png'
  return new Response(readFileSync(f), { headers: { 'content-type': type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } })
})

// 内容中心：今天页、开写的起点、AI 手上有什么、本机 Codex 状态
contentRoutes.get('/center', (c) => c.json(ok(center.centerToday())))
contentRoutes.get('/starts', (c) => c.json(ok(center.starts())))
contentRoutes.get('/kit', (c) => {
  const piece = c.req.query('piece')
  const account = piece ? pieces.pieceRow(piece).account ?? null : c.req.query('account') || null
  return c.json(ok(center.aiKit(account)))
})
// “发现没登记的”里点“不用”：只记下不再提示，不改登记表
contentRoutes.post('/materials/dismiss', async (c) => {
  const path = (await body(c)).path
  if (typeof path !== 'string' || !path.trim() || path.length > 500) throw new BadRequest('path 要是知识库里的文件路径')
  return c.json(ok(center.dismissMaterial(path.trim())))
})
// 小红书 › 导入数据：拖专业号导出的笔记数据表；导入、对字段、撤销用数据源模块的 /api/data/…
contentRoutes.get('/notes-import', (c) => c.json(ok(notesUpload.importView())))
contentRoutes.post('/notes-import/upload', async (c) => c.json(ok(notesUpload.uploadNotes(await body(c)))))
contentRoutes.get('/account-daily', (c) => c.json(ok(accountDaily(c.req.query('days')))))
contentRoutes.post('/notes-import/files', async (c) => c.json(ok(notesUpload.uploadFiles(await body(c)))))
contentRoutes.post('/notes-import/ignore-unmatched', (c) => c.json(ok(notesUpload.ignoreUnmatched())))
contentRoutes.get('/skills', (c) => c.json(ok(center.skillChoices())))
// 老板在创作页勾“写法”：只改这个账号档案开头的“写法技能”一项（改前备份、留痕）
contentRoutes.put('/accounts/:name/skills', async (c) => {
  const b = await body(c)
  if (!Array.isArray(b.skills) || b.skills.some((x) => typeof x !== 'string')) throw new BadRequest('skills 要是名字列表')
  const name = c.req.param('name')
  const known = new Set(writingSkills().map((s) => s.name))
  const unknown = (b.skills as string[]).filter((s) => !known.has(s))
  if (unknown.length) throw new BadRequest(`本机没找到这些写法 Skill：${unknown.join('、')}`)
  const acc = setAccountSkills(name, b.skills as string[])
  logChange(identity().owner, 'xhs_account', name, '改写法技能', `小红书账号「${name}」的写法技能：${(acc.skills ?? []).join('、') || '不用'}`)
  return c.json(ok(acc))
})
contentRoutes.get('/skill', (c) => c.json(ok(center.skillText())))
contentRoutes.get('/codex', (c) => c.json(ok(codexStatus())))
contentRoutes.get('/feed', (c) => c.json(ok(stats.feed())))

// 一篇内容
contentRoutes.get('/pieces', (c) => c.json(ok(pieces.listPieces())))
contentRoutes.post('/pieces', async (c) => c.json(ok(pieces.createPiece(await body(c), WEB))))
contentRoutes.get('/pieces/:id', (c) => c.json(ok(pieces.pieceDetail(c.req.param('id')))))
contentRoutes.patch('/pieces/:id', async (c) => c.json(ok(pieces.updatePiece(c.req.param('id'), await body(c), WEB))))
contentRoutes.post('/pieces/:id/publish', async (c) => c.json(ok(pieces.markPublished(c.req.param('id'), await body(c) as { published_at?: string; publish_url?: string }, WEB))))
contentRoutes.post('/pieces/:id/versions', async (c) => {
  const b = await body(c)
  return c.json(ok(pieces.saveVersion(c.req.param('id'), b.data, { origin: '手动修改', author: String(b.author || identity().owner), note: b.note ? String(b.note) : null })))
})
contentRoutes.get('/pieces/:id/versions/:v', (c) => c.json(ok(pieces.versions(c.req.param('id')).find((v) => v.version === Number(c.req.param('v'))) ?? null)))
// AI 对话里生成的图放进这篇（做成封面垫图，存新的一版）
contentRoutes.post('/pieces/:id/image', async (c) => c.json(ok(await putChatImage(c.req.param('id'), await body(c)))))
// 内置封面风格（方案 A）：风格清单、上传垫图用的照片、让本机 Codex 照着样张整张出封面（进度在创作对话里）
contentRoutes.get('/cover-styles', (c) => c.json(ok(covers.coverStyles())))
// 照片用 JSON 传（base64）：工作台的写接口只收 JSON（防跨站写入），网页先把照片缩到 1600 像素以内再传
const photoOf = (b: Record<string, unknown>) => {
  const data = typeof b.data === 'string' ? b.data.replace(/^data:image\/[a-z]+;base64,/, '') : ''
  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data)) throw new BadRequest('选一张照片')
  if (data.length > covers.PHOTO_B64_MAX) throw new BadRequest('照片太大了，换一张小一点的')
  return { name: String(b.name ?? 'photo.jpg'), bytes: new Uint8Array(Buffer.from(data, 'base64')) }
}
contentRoutes.post('/pieces/:id/cover-photos', async (c) => c.json(ok(covers.savePhoto(c.req.param('id'), photoOf(await body(c))))))
// 图片页：用户自己上传（只记素材；放进第几页、排序由网页改稿件再保存）
contentRoutes.post('/pieces/:id/page-images', async (c) => c.json(ok(covers.savePageImage(c.req.param('id'), photoOf(await body(c))))))
contentRoutes.post('/pieces/:id/cover', async (c) => c.json(ok(covers.generateCover(c.req.param('id'), await body(c), WEB))))
contentRoutes.post('/pieces/:id/restore', async (c) => c.json(ok(pieces.restoreVersion(c.req.param('id'), Number((await body(c)).version), WEB))))
/** 发布前检查的词表：网页边改边查用（shared/xhs-check.ts 是同一套规则） */
contentRoutes.get('/check-rules', (c) => c.json(ok(checkRules())))
contentRoutes.get('/notes/:id/daily', (c) => c.json(ok(stats.noteDaily(c.req.param('id')))))

// 创作对话（只有创作页用）
contentRoutes.get('/pieces/:id/studio', (c) => {
  const id = c.req.param('id')
  return c.json(ok({ ...pieces.pieceDetail(id), messages: studio.messages(id), running: studio.isRunning(id) }))
})
contentRoutes.post('/pieces/:id/messages', async (c) => c.json(ok(studio.send(c.req.param('id'), await body(c) as { text?: string; pin?: string | null }, WEB))))
contentRoutes.post('/messages/:id/stop', (c) => c.json(ok(studio.stop(c.req.param('id')))))
contentRoutes.post('/messages/:id/retry', (c) => c.json(ok(studio.retry(c.req.param('id'), WEB))))
contentRoutes.post('/messages/:id/adopt', async (c) => c.json(ok(studio.adopt(c.req.param('id'), Number((await body(c)).index), WEB))))

// 数据、选题、复盘
contentRoutes.get('/data', (c) => c.json(ok(stats.dataPage({ days: Number(c.req.query('days')) || 60, traffic: c.req.query('traffic'), format: c.req.query('format'), pillar: c.req.query('pillar'), sort: c.req.query('sort') }))))
contentRoutes.post('/topics/generate', async (c) => c.json(ok(topics.generateTopics(await body(c) as { direction?: string; count?: number }))))
contentRoutes.get('/jobs', (c) => c.json(ok(topics.jobs(c.req.query('kind') || undefined))))
contentRoutes.get('/reviews', (c) => c.json(ok(reviews.weeks())))
contentRoutes.get('/reviews/:week', (c) => c.json(ok(reviews.reviewDetail(c.req.param('week')))))
contentRoutes.post('/reviews/:week/generate', (c) => c.json(ok(reviews.generateReview(c.req.param('week')))))
contentRoutes.patch('/reviews/:week/learnings/:i', async (c) => c.json(ok(reviews.updateLearning(c.req.param('week'), Number(c.req.param('i')), await body(c) as { rule?: string; status?: string }, WEB))))
contentRoutes.get('/reviews/:week/learnings/:i/preview', (c) => c.json(ok(reviews.learningPreview(c.req.param('week'), Number(c.req.param('i'))))))
contentRoutes.post('/reviews/:week/learnings/:i/save', (c) => c.json(ok(reviews.saveLearning(c.req.param('week'), Number(c.req.param('i')), WEB))))
contentRoutes.post('/reviews/:week/ideas/:i/pool', (c) => c.json(ok(reviews.ideaToPool(c.req.param('week'), Number(c.req.param('i')), WEB))))
