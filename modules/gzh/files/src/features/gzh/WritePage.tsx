// 写作页 /gzh/<编号>：左边改字（DraftForm），右边排版 + 公众号手机预览；保存出新版本、版本抽屉、复制到公众号、改状态。
// 没保存的改动留在本机（sessionStorage），切走再回来还在；别人（助理）存了新版本时提示，不覆盖你手上的字。归属：公众号写作模块。
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ChevronLeft, Copy, History, Save } from 'lucide-react'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { StatusBadge } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, useApi, useWrite } from '@/lib/api'
import { todayStr } from '@/lib/format'
import { renderArticle } from '@shared/gzh/render.ts'
import { draftProblems, draftHints, normalizeDraft, sameDraft, EMPTY_DRAFT, type Draft } from '@shared/gzh/draft.ts'
import { describeStyle } from '@shared/gzh/theme-config.ts'
import type { StyleConfig } from '@shared/gzh/theme-types.ts'
import { BASE, STATUS_TONE, type ArticleDetail } from './api'
import { DraftForm } from './DraftForm'
import { PhonePreview } from './PhonePreview'
import { StylePanel } from './StylePanel'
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

export default function WritePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const q = useApi<ArticleDetail>(`${BASE}/articles/${id}`)
  const d = q.data
  const saved: Draft | null = d ? (d.latest?.draft ?? { ...EMPTY_DRAFT, title: d.article.title, digest: d.article.reason ?? '', author: d.account?.author ?? '' }) : null
  const savedVersion = d?.latest?.version ?? 0
  const [base, setBase] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [style, setStyleState] = useState<StyleConfig | null>(null)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [copying, setCopying] = useState(false)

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
  const hints = [...draftHints(clean), ...(result?.warnings ?? [])]
  return (
    <>
      <PageHeader eyebrow="内容 · 公众号" title={clean.title || a.title}
        desc={<span className="flex flex-wrap items-center gap-2"><StatusBadge value={a.status} tone={STATUS_TONE[a.status]} />
          <span className="num">{savedVersion ? `第 ${savedVersion} 版` : '还没存过稿'}</span>{dirty && <span className="text-warn">· 有没保存的改动</span>}
          {a.account && <span>· {a.account}</span>}{a.published_on && <span>· {a.published_on} 发布</span>}</span>}
        actions={<>
          <Button variant="ghost" onClick={() => navigate('/gzh')}><ChevronLeft />文章</Button>
          <Button variant="ghost" onClick={() => setVersionsOpen(true)}><History />版本</Button>
          <StatusActions id={id} status={a.status} hasDraft={!!d.latest} dirty={dirty} />
          <Button variant="outline" disabled={!result || copying} onClick={doCopy} title="复制带样式的正文，去公众号后台粘贴"><Copy />{copying ? '复制中…' : '复制到公众号'}</Button>
          <Button disabled={!dirty || save.isPending} onClick={doSave} title="⌘ + 回车"><Save />{save.isPending ? '保存中…' : '保存'}</Button>
        </>} />
      <PageBody>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Panel title="稿件" desc={a.angle ? `角度：${a.angle}` : '改完点“保存”或按 ⌘ + 回车，存成新的一版'}>
            <DraftForm id={id} draft={draft} onChange={setDraft} errors={dirty || !savedVersion ? errors : {}} generated={d.generated} onSave={doSave} />
            {hints.length > 0 && (
              <ul className="mt-4 grid gap-1 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                {hints.map((h) => <li key={h}>· {h}</li>)}
              </ul>
            )}
          </Panel>
          <div className="grid content-start gap-4 xl:sticky xl:top-4">
            <StylePanel style={style} onChange={changeStyle} disabled={saveStyle.isPending} />
            <p className="text-center text-xs text-muted-foreground">{describeStyle(style)} · 手机上看起来是这样</p>
            <PhonePreview title={clean.title} author={clean.author} account={a.account ?? d.account?.name ?? ''} date={todayStr()} result={result} />
          </div>
        </div>
      </PageBody>
      <VersionsSheet id={id} open={versionsOpen} onClose={() => setVersionsOpen(false)} current={savedVersion || null} dirty={dirty} />
    </>
  )
}
