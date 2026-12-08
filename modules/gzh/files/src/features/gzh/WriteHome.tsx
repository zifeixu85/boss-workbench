// 写作 /gzh/write：一句话开写（记成选题、交给本机 Codex 写第一版，跳到写作页），下面是正在写的几篇，点了接着写。归属：公众号写作模块。
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Loader2, Sparkles } from 'lucide-react'
import { PageHeader, PageBody, Panel } from '@/components/page'
import { StatusBadge } from '@/components/status'
import { FormField, TextArea, Choice } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, useApi, useWrite } from '@/lib/api'
import { ago } from '@/lib/format'
import { BASE, STATUS_TONE, type Account, type ArticleBrief, type CodexStatus } from './api'

const IN_PROGRESS = new Set(['选题', '写稿中', '定稿'])

export default function WriteHome() {
  const navigate = useNavigate()
  const list = useApi<ArticleBrief[]>(`${BASE}/articles`)
  const accounts = useApi<Account[]>(`${BASE}/accounts`)
  const { data: codex } = useApi<CodexStatus>(`${BASE}/codex`)
  const [text, setText] = useState('')
  const [account, setAccount] = useState<string | null>(null)
  const [error, setError] = useState('')
  const start = useWrite((b: { text: string; account: string | null }) => api.post<{ id: string }>(`${BASE}/start`, b), '记成选题了，Codex 在写第一版')
  const accs = accounts.data ?? []
  const doing = (list.data ?? []).filter((a) => IN_PROGRESS.has(a.status)).slice(0, 12)
  const off = !!codex && !codex.available

  const submit = () => {
    if (!text.trim()) { setError('说一句想写什么，比如“讲清楚小店为什么先别急着买 AI 工具”'); return }
    if (accs.length > 1 && !account) { setError('有几个公众号，选一下写给哪个'); return }
    start.mutate({ text, account }, { onSuccess: (r) => navigate(`/gzh/write/${r.id}?view=chat`) })
  }
  return (
    <>
      <PageHeader eyebrow="内容 · 公众号" title="写作" desc="一句话开写：本机 Codex 按账号定位和知识库资料写第一版，右边看排好的样子，接着在对话里改。" />
      <PageBody className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="一句话开写" desc="记成一个选题，交给本机 Codex 写第一版（只读知识库，不能改、不能联网）">
          <div className="grid gap-4">
            <FormField label="想写什么" error={error}>
              <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }}
                placeholder="比如：讲清楚小店为什么先别急着买 AI 工具，先算清一笔账" />
            </FormField>
            {accs.length > 1 && (
              <FormField label="写给哪个公众号">
                <Choice value={account} onChange={setAccount} options={accs.map((a) => a.name)} placeholder="选一个公众号" />
              </FormField>
            )}
            {off && <p role="status" className="text-xs text-warn">{codex?.detail}。可以先在“文章”里记个选题，自己写。</p>}
            <div className="flex justify-end">
              <Button onClick={submit} disabled={start.isPending || off}>{start.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}开写</Button>
            </div>
          </div>
        </Panel>
        <Panel title="接着写" desc="选题、写稿中、定稿待发的，最近动过的在前">
          {list.isLoading ? <Skeleton className="h-40 w-full" />
            : doing.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">还没有在写的。左边说一句就能开写，或在 Codex 里说“写一篇公众号：……”。</p>
            : (
              <ul className="-mx-2 divide-y">
                {doing.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => navigate(a.path)} className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted/60">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{a.title}</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{[a.account, a.version ? `第 ${a.version} 版` : '还没稿子', ago(a.updated_at)].filter(Boolean).join(' · ')}</div>
                      </div>
                      <StatusBadge value={a.status} tone={STATUS_TONE[a.status]} />
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </Panel>
      </PageBody>
    </>
  )
}
