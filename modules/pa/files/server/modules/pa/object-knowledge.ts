import { readObjectParts } from '../../services/kb-objects.ts'
import type { KnowledgeObject } from '../../../shared/object-detail.ts'
import { kbSourceFile } from '../../../shared/kb-links.ts'
import { front, list } from './text.ts'
import { findObject } from './kb.ts'
import { focusObject } from './focus.ts'

/** 只补充知识库和 AI 那半边；核心详情负责合并业务记录。 */
export function objectKnowledge(path: string): KnowledgeObject | null {
  if (!findObject(path)) return null
  const d = focusObject(path)
  const o = d.object
  const read = readObjectParts(o.path)
  return {
    token_usage: d.token_usage,
    path: o.path, name: o.name, type: d.class.name, status: o.status, updated: o.updated, fields: o.fields,
    sectionNames: read.sectionNames, now: o.now, next: o.next, warnings: [...o.warnings, ...o.missing.map((s) => `文件开头没写${s}`)],
    timeline: d.timeline.map((t, i) => ({ id: `${t.kind}:${i}`, at: t.at, text: t.title, source: t.kind === 'AI' ? `AI · ${t.sub}` : t.sub || '知识库往来', basePath: t.kind === 'AI' ? o.path : o.logPath ?? o.path, pending: t.pending, ...(t.session ? { to: `/progress?s=${encodeURIComponent(t.session)}` } : {}) })),
    files: [
      { path: o.path, name: '知识库原文' },
      ...(o.logPath ? [{ path: o.logPath, name: '往来原文' }] : []),
      ...[...list(front(read.text).meta['来源']), ...(read.parts.来源 ?? '').split('\n')].filter(Boolean).map((s) => kbSourceFile(s, o.path)),
      ...d.files.map((f) => ({ name: f.name, note: `${f.exists ? '' : '文件已不在原位 · '}AI 产出 · ${f.tool_name}`, to: `/outputs?object=${encodeURIComponent(o.path)}` })),
      ...[...d.links, ...d.backlinks].map((l) => ({ name: l.name, ...(l.to ? { to: l.to } : { note: '知识库里没找到' }) })),
      ...(o.fields.工作台?.startsWith('xhs-piece:') ? [{ name: '看图文预览', to: `/content/studio/${encodeURIComponent(o.fields.工作台.slice(10))}` }] : []),
    ],
  }
}
