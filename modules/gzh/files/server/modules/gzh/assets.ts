// 公众号的图：封面（2.35:1）和正文插图。复制一份到数据库旁边的 公众号素材/，原图不动；记来源（生成 / 实拍），生成的页面上标“AI 生成”。
// 网页上传（base64）和助理命令（本机文件）走同一套。归属：公众号写作模块。
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { DB_PATH, all, get, run, uid, nowIso } from '../../db.ts'
import { BadRequest, NotFound, type Actor } from '../../services/common.ts'
import { articleRow, latestVersion, saveVersion } from './articles.ts'

export const ASSET_DIR = () => join(dirname(DB_PATH), '公众号素材')
const IMAGE = /^\.(png|jpe?g|webp|gif)$/i
const MAX = 20 * 1024 * 1024
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
export type Origin = '生成' | '实拍'
export interface AssetRow { id: string; article_id: string | null; file: string; name: string | null; origin: Origin; added_by: string; created_at: string }

const newId = () => `a_${uid('x').slice(-8).toLowerCase().replace(/[^0-9a-z]/g, '0')}`
const checkOrigin = (o: unknown): Origin => {
  if (o === '生成' || o === '实拍') return o
  throw new BadRequest('要写图的来源：生成 或 实拍（生成的图页面上会标“AI 生成”）')
}
function record(articleId: string, file: string, name: string, origin: Origin, by: string): AssetRow {
  const id = basename(file, extname(file))
  run('INSERT INTO gzh_assets (id, article_id, file, name, origin, added_by, created_at) VALUES (:id, :article, :file, :name, :origin, :by, :at)', {
    id, article: articleId, file, name: name.slice(0, 120), origin, by, at: nowIso(),
  })
  return get<AssetRow>('SELECT * FROM gzh_assets WHERE id = :id', { id })!
}

/** 本机文件 → 素材（命令用） */
export function importFile(articleId: string, src: string, origin: unknown, by: string): AssetRow {
  articleRow(articleId)
  const ext = extname(src).toLowerCase()
  if (!IMAGE.test(ext)) throw new BadRequest('只收图片：png、jpg、webp、gif')
  if (!existsSync(src) || !statSync(src).isFile()) throw new NotFound(`找不到这张图：${src}`)
  if (statSync(src).size > MAX) throw new BadRequest('图太大了（最多 20MB）')
  const o = checkOrigin(origin)
  mkdirSync(ASSET_DIR(), { recursive: true })
  const file = join(ASSET_DIR(), `${newId()}${ext === '.jpeg' ? '.jpg' : ext}`)
  copyFileSync(src, file)
  return record(articleId, file, basename(src), o, by)
}

/** 网页上传：{ name, data: dataURL 或 base64, origin } */
export function importUpload(articleId: string, input: Record<string, unknown>, by: string): AssetRow {
  articleRow(articleId)
  const name = String(input.name ?? '图片').slice(0, 120)
  const raw = String(input.data ?? '')
  const m = /^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw)
  const ext = m ? `.${m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase()}` : extname(name).toLowerCase()
  if (!IMAGE.test(ext)) throw new BadRequest('只收图片：png、jpg、webp、gif')
  const buf = Buffer.from(m ? m[2] : raw, 'base64')
  if (!buf.length) throw new BadRequest('图片是空的')
  if (buf.length > MAX) throw new BadRequest('图太大了（最多 20MB）')
  const o = checkOrigin(input.origin ?? '实拍')
  mkdirSync(ASSET_DIR(), { recursive: true })
  const file = join(ASSET_DIR(), `${newId()}${ext}`)
  writeFileSync(file, buf)
  return record(articleId, file, name, o, by)
}

/** 放进文章：封面（cover）或正文末尾一张插图（body），存成新的一版 */
export function placeImage(articleId: string, asset: AssetRow, where: 'cover' | 'body', opts: { by: string; actor: Actor; alt?: string }) {
  const prev = latestVersion(articleId)?.draft
  const ref = `asset:${asset.id}`
  const alt = (opts.alt ?? '').replace(/[[\]\r\n]/g, ' ').trim().slice(0, 60)
  const next = where === 'cover' ? { cover: ref } : { body: `${(prev?.body ?? '').trimEnd()}\n\n![${alt}](${ref})\n` }
  const label = where === 'cover' ? '封面' : '正文插图'
  const saved = saveVersion(articleId, next, { by: opts.by, actor: opts.actor, origin: '放图', note: `${label}放了一张${asset.origin === '生成' ? ' AI 生成的' : '实拍'}图` })
  return { asset: asset.id, ref, where: label, origin: asset.origin, version: saved.version }
}

export function listAssets(articleId: string): AssetRow[] {
  return all<AssetRow>('SELECT * FROM gzh_assets WHERE article_id = :id ORDER BY created_at DESC', { id: articleId })
}

/** 素材的图片文件（只认 公众号素材/ 里的） */
export function assetFile(id: string): { file: string; type: string } {
  const r = get<{ file: string }>('SELECT file FROM gzh_assets WHERE id = :id', { id })
  const f = r?.file
  if (!f || dirname(f) !== ASSET_DIR() || !IMAGE.test(extname(f)) || !existsSync(f)) throw new NotFound('这张图找不到了')
  return { file: f, type: MIME[extname(f).slice(1).toLowerCase()] ?? 'application/octet-stream' }
}

/** 一批 asset 编号里哪些是 AI 生成的（页面上标） */
export function generatedIds(ids: string[]): string[] {
  if (!ids.length) return []
  return all<{ id: string }>(`SELECT id FROM gzh_assets WHERE origin = '生成' AND id IN (${ids.map((_, i) => `:i${i}`).join(',')})`, Object.fromEntries(ids.map((x, i) => [`i${i}`, x]))).map((r) => r.id)
}
