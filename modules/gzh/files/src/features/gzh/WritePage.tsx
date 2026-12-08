// 写作页 /gzh/write/<编号>：左边和本机 Codex 对话（ChatPane），中间改字（DraftForm），右边公众号手机预览：顶上固定一条样式样张 + 复制到公众号，“预览 / 全屏”开浮层；保存出新版本、版本抽屉、复制到公众号、改状态。
// 宽屏三栏都在；中屏对话 + 稿件 / 预览二选一；窄屏（手机、Codex 右侧面板）用“预览 / 稿件 / 对话”切换，有稿子先看预览（2026-12-08 A梦 定）。
// 没保存的改动留在本机（sessionStorage），切走再回来还在；别人（助理、对话里的 Codex）存了新版本时提示，不覆盖你手上的字。归属：公众号写作模块。
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ChevronLeft, Copy, Expand, Eye, FileText, History, MessageSquare, Save } from 'lucide-react'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { StatusBadge } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ViewTabs } from '@/components/view-tabs'
import { api, useWrite } from '@/lib/api'
import { cn } from '@/lib/utils'
import { todayStr } from '@/lib/format'
import { renderArticle } from '@shared/gzh/render.ts'
import { draftProblems, draftHints, normalizeDraft, sameDraft, EMPTY_DRAFT, type Draft } from '@shared/gzh/draft.ts'
import { describeStyle } from '@shared/gzh/theme-config.ts'
import type { StyleConfig } from '@shared/gzh/theme-types.ts'
import { BASE, STATUS_TONE, useArticle } from './api'
import { ChatPane } from './ChatPane'
import { DraftForm } from './DraftForm'
import { PhonePreview } from './PhonePreview'
import { StylePanel } from './StylePanel'
import { StyleThumbs } from './StyleThumbs'
import { PreviewOverlay } from './PreviewOverlay'
import { StatusActions } from './StatusActions'
import { VersionsSheet } from './VersionsSheet'
import { copyToWechat } from './copy'

const keyOf = (id: string) => `gzh-unsaved:${id}`
function loadUnsaved(id: string, base: number): Draft | null {
  try {
    const raw = sessionStorage.getItem(keyOf(id))
    const v = raw ? JSON.parse(raw) as { base: number; draft: unknown } : null
    return v && v.base === base ? normalizeDraft(v.draft) : null
  } catch { return null }
}

type View = 'preview' | 'draft' | 'chat'
const VIEWS = [{ value: 'preview', label: '预览', icon: Eye }, { value: 'draft', label: '稿件', icon: FileText }, { value: 'chat', label: '对话', icon: MessageSquare }] as const

export default function WritePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = useArticle(id)
  const d = q.data
  const saved: Draft | null = d ? (d.latest?.draft ?? { ...EMPTY_DRAFT, title: d.article.title, digest: d.article.reason ?? '', author: d.account?.author ?? '' }) : null
  const savedVersion = d?.latest?.version ?? 0
  const [base, setBase] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [style, setStyleState] = useState<StyleConfig | null>(null)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [copying, setCopying] = useState(false)
  const [overlay, setOverlay] = useState(false)

  // 第一次读到、或者存出了新版本（自己存的、助理存的、恢复的）：没有没保存的改动就跟上
  useEffect(() => {
    if (!d || !saved) return
    if (base === null) { setDraft(loadUnsaved(id, savedVersion) ?? saved); setBase(savedVersion); return }
    if (savedVersion !== base) {
      // 手上还有没保存的改动（本机记着）就不覆盖；自己刚存完的，存好时已经清掉了记录
      if (sessionStorage.getItem(keyOf(id))) toast.info(`有了第 ${savedVersion} 版（${d.latest?.by}）。你手上没保存的改动还在，保存会存成再新的一版`)
      else setDraft(saved)
      setBase(savedVersion)
    }
  }, [d, savedVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) setStyleState(d.style) }, [d?.style]) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!saved && base !== null && !sameDraft(normalizeDraft(draft), saved)
  useEffect(() => {
    if (base === null) return
    if (dirty) sessionStorage.setItem(keyOf(id), JSON.stringify({ base, draft }))
    else sessionStorage.removeItem(keyOf(id))
  }, [draft, dirty, base, id])

  const clean = useMemo(() => normalizeDraft(draft), [draft])
  const problems = draftProblems(clean)
  const errors = Object.fromEntries(problems.map((p) => [p.field, p.message])) as Partial<Record<keyof Draft, string>>
  const deferred = useDeferredValue(clean)
  const deferredStyle = useDeferredValue(style)
  const result = useMemo(() => (deferred.body.trim() && deferredStyle
    ? renderArticle(deferred.body, { title: deferred.title, style: deferredStyle, cover: deferred.cover, author: deferred.author || d?.account?.name || '作者' })
    : null), [deferred, deferredStyle, d?.account?.name])

  const save = useWrite((b: { draft: Draft }) => api.post<{ version: number; unchanged: boolean }>(`${BASE}/articles/${id}/versions`, b), (r) => (r.unchanged ? '和上一版一样，没另存' : `存成第 ${r.version} 版`))
  const saveStyle = useWrite((s: StyleConfig) => api.put<StyleConfig>(`${BASE}/articles/${id}/style`, { style: s }))
  const doSave = () => {
    if (!dirty || save.isPending) return
    if (problems.length) { toast.error(problems[0].message); return }
    save.mutate({ draft: clean }, { onSuccess: () => sessionStorage.removeItem(keyOf(id)) })
  }
  // 发给 Codex 之前：手上没保存的改动先存掉，它才看得到
  const beforeSend = async (): Promise<boolean> => {
    if (!dirty) return true
    if (problems.length) { toast.error(`先改好再发：${problems[0].message}`); return false }
    try { await save.mutateAsync({ draft: clean }); sessionStorage.removeItem(keyOf(id)); return true } catch { return false }
  }
  const view: View = (['preview', 'draft', 'chat'] as const).find((v) => v === params.get('view')) ?? (d?.latest ? 'preview' : 'chat')
  const setView = (v: View) => setParams((p) => { const n = new URLSearchParams(p); n.set('view', v); return n }, { replace: true })
  const closeOverlay = useCallback(() => setOverlay(false), [])
  const changeStyle = (s: StyleConfig) => { setStyleState(s); saveStyle.mutate(s) }
  const doCopy = async () => {
    if (!result) return
    setCopying(true)
    try {
      const r = await copyToWechat(result)
      toast.success(`已复制，去公众号后台新建图文、粘贴${r.missing ? `（${r.missing} 张图没带上，粘贴后手动补）` : ''}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '复制没成功')
    } finally { setCopying(false) }
  }

  if (q.error) return <PageBody className="pt-6"><p className="text-sm text-danger">打不开这篇：{q.error.message}</p><Button variant="ghost" className="mt-3" onClick={() => navigate('/gzh')}><ChevronLeft />回到公众号</Button></PageBody>
  if (!d || !style) return <PageBody className="pt-6"><Skeleton className="h-[70vh] w-full rounded-xl" /></PageBody>

  const a = d.article
  const phone = <PhonePreview title={clean.title} author={clean.author} account={a.account ?? d.account?.name ?? ''} date={todayStr()} result={result} />
  const hints = [...draftHints(clean), ...(result?.warnings ?? [])]
  return (
    <>
      <PageHeader eyebrow="内容 · 公众号 · 写作" title={clean.title || a.title}
        desc={<span className="flex flex-wrap items-center gap-2"><StatusBadge value={a.status} tone={STATUS_TONE[a.status]} />
          <span className="num">{savedVersion ? `第 ${savedVersion} 版` : '还没存过稿'}</span>{dirty && <span className="text-warn">· 有没保存的改动</span>}
          {d.running && <span className="text-info">· Codex 在写第 {savedVersion + 1} 版</span>}
          {a.account && <span>· {a.account}</span>}{a.published_on && <span>· {a.published_on} 发布</span>}</span>}
        actions={<>
          <Button variant="ghost" onClick={() => navigate('/gzh')}><ChevronLeft />文章</Button>
          <Button variant="ghost" onClick={() => setVersionsOpen(true)}><History />版本</Button>
          <Button variant="outline" onClick={() => setOverlay(true)} title="全屏看手机预览，底下换样式"><Eye />预览</Button>
          <StatusActions id={id} status={a.status} hasDraft={!!d.latest} dirty={dirty} />
          <Button variant="outline" disabled={!result || copying} onClick={doCopy} title="复制带样式的正文，去公众号后台粘贴"><Copy />{copying ? '复制中…' : '复制到公众号'}</Button>
          <Button disabled={!dirty || save.isPending} onClick={doSave} title="⌘ + 回车"><Save />{save.isPending ? '保存中…' : '保存'}</Button>
        </>} />
      <PageBody>
        <ViewTabs className="mb-4 xl:hidden" label="写作页视图" value={view} onChange={setView} items={[...VIEWS]} />
        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_400px]">
          <ChatPane data={d} beforeSend={beforeSend} onShowDraft={() => setView('preview')}
            className={cn('lg:sticky lg:top-4 lg:h-[calc(100dvh-10rem)]', view === 'chat' ? '' : 'hidden lg:flex')} />
          <div className={cn('min-w-0', view === 'draft' ? '' : 'hidden xl:block')}>
            <Panel title="稿件" desc={a.angle ? `角度：${a.angle}` : '改完点“保存”或按 ⌘ + 回车，存成新的一版'}>
              <DraftForm id={id} draft={draft} onChange={setDraft} errors={dirty || !savedVersion ? errors : {}} generated={d.generated} onSave={doSave} />
              {hints.length > 0 && (
                <ul className="mt-4 grid gap-1 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                  {hints.map((h) => <li key={h}>· {h}</li>)}
                </ul>
              )}
            </Panel>
          </div>
          <div className={cn('content-start gap-4 xl:sticky xl:top-4', view === 'preview' ? 'grid' : view === 'chat' ? 'hidden lg:grid' : 'hidden xl:grid')}>
            {/* 样式样张 + 复制：固定在预览栏顶上，往下滚也在（窄屏 / Codex 右侧也一样） */}
            <div className="sticky top-0 z-10 grid gap-2 rounded-xl border bg-card p-3 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{describeStyle(style)}</span>
                <Button size="sm" variant="ghost" onClick={() => setOverlay(true)} title="全屏预览"><Expand />全屏</Button>
                <Button size="sm" disabled={!result || copying} onClick={doCopy} title="复制带样式的正文，去公众号后台新建图文、粘贴"><Copy />{copying ? '复制中…' : '复制到公众号'}</Button>
              </div>
              <StyleThumbs style={style} onChange={changeStyle} disabled={saveStyle.isPending} />
            </div>
            {phone}
            <StylePanel style={style} onChange={changeStyle} disabled={saveStyle.isPending} />
          </div>
        </div>
      </PageBody>
      {overlay && (
        <PreviewOverlay style={style} onStyle={changeStyle} styleSaving={saveStyle.isPending} canCopy={!!result} copying={copying} onCopy={doCopy} onClose={closeOverlay}>
          {phone}
        </PreviewOverlay>
      )}
      <VersionsSheet id={id} open={versionsOpen} onClose={() => setVersionsOpen(false)} current={savedVersion || null} dirty={dirty} />
    </>
  )
}
