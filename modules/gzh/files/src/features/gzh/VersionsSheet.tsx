// 版本抽屉：每一版谁存的、怎么来的、什么时候；能看那一版的正文，能“恢复成新的一版”（旧版都留着）。归属：公众号写作模块。
import { useState } from 'react'
import { History } from 'lucide-react'
import { DetailSheet } from '@/components/sheet-shell'
import { Markdown } from '@/components/markdown'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, useApi, useWrite } from '@/lib/api'
import { ago } from '@/lib/format'
import { BASE, type Version } from './api'

export function VersionsSheet({ id, open, onClose, current, dirty }: { id: string; open: boolean; onClose: () => void; current: number | null; dirty: boolean }) {
  const list = useApi<Version[]>(open ? `${BASE}/articles/${id}/versions` : null)
  const [shown, setShown] = useState<number | null>(null)
  const restore = useWrite((v: number) => api.post<{ version: number }>(`${BASE}/articles/${id}/restore`, { version: v }), (r) => `已恢复，存成第 ${r.version} 版`)
  const rows = list.data ?? []
  return (
    <DetailSheet open={open} onClose={onClose} eyebrow="公众号 · 版本" title="版本" meta={<span>{rows.length ? `共 ${rows.length} 版，只增不改` : '还没有存过稿'}</span>}>
      {list.isLoading ? <Skeleton className="h-40 w-full" /> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">存过一次稿，这里就有第 1 版。</p>
      ) : (
        <ol className="grid gap-3">
          {rows.map((v) => (
            <li key={v.version} className="rounded-lg border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="num font-medium">第 {v.version} 版</span>
                {v.version === current && <span className="text-xs text-muted-foreground">（现在这版）</span>}
                <span className="text-muted-foreground">{v.by} · {v.origin} · {ago(v.at)}</span>
              </div>
              <div className="mt-1 text-sm">{v.draft.title}</div>
              {v.note && <div className="mt-0.5 text-xs text-muted-foreground">{v.note}</div>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShown(shown === v.version ? null : v.version)}>{shown === v.version ? '收起' : '看这一版'}</Button>
                {v.version !== current && (
                  <Button size="sm" variant="outline" disabled={restore.isPending || dirty} title={dirty ? '先保存或撤销左边没保存的改动' : undefined}
                    onClick={() => restore.mutate(v.version)}><History />恢复成新的一版</Button>
                )}
              </div>
              {shown === v.version && <Markdown className="mt-3 border-t pt-3" source={v.draft.body} />}
            </li>
          ))}
        </ol>
      )}
    </DetailSheet>
  )
}
