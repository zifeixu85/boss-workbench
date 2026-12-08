// 写作页右上角的状态按钮：定稿 / 回去改 / 标记已发布（填日期和链接）/ 撤回发布标记 / 放弃（二次确认）/ 恢复。只有老板在网页上点。
// 不接公众号接口：标记已发布只是在工作台里标一下。归属：公众号写作模块。
import { useState } from 'react'
import { Archive, CheckCheck, Send, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { FormField, TextInput, DatePicker } from '@/components/form'
import { FormDialog } from '@/features/forms/FormDialog'
import { api, useWrite } from '@/lib/api'
import { todayStr } from '@/lib/format'
import { BASE, type Status } from './api'

type Out = { status: Status; kb: string | null; note: string | null }

export function StatusActions({ id, status, hasDraft, dirty }: { id: string; status: Status; hasDraft: boolean; dirty: boolean }) {
  const move = useWrite((b: Record<string, unknown>) => api.post<Out>(`${BASE}/articles/${id}/status`, b), (r) => `现在是“${r.status}”${r.kb ? `，知识库里存了一份` : ''}`)
  const [publishing, setPublishing] = useState(false)
  const busy = move.isPending
  const go = (action: string, extra: Record<string, unknown> = {}) => move.mutate({ action, ...extra })
  const wait = dirty ? '先保存左边的改动' : undefined
  return (
    <>
      {status === '写稿中' && hasDraft && <Button variant="outline" disabled={busy || dirty} title={wait} onClick={() => go('finalize')}><CheckCheck />定稿</Button>}
      {status === '定稿' && <Button variant="outline" disabled={busy} onClick={() => setPublishing(true)}><Send />标记已发布</Button>}
      {status === '定稿' && <Button variant="ghost" disabled={busy} onClick={() => go('reopen')}><Undo2 />回去改</Button>}
      {status === '已发布' && <Button variant="ghost" disabled={busy} onClick={() => go('unpublish')}><Undo2 />撤回发布标记</Button>}
      {status === '已放弃' && <Button variant="outline" disabled={busy} onClick={() => go('revive')}><Undo2 />恢复</Button>}
      {(status === '选题' || status === '写稿中' || status === '定稿') && (
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="ghost" disabled={busy} className="text-muted-foreground"><Archive />放弃</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>不写这篇了？</AlertDialogTitle>
              <AlertDialogDescription>文章和每一版稿子都留着，在列表的“看已放弃的”里能恢复。</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={() => go('abandon')}>放弃</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <PublishDialog open={publishing} onClose={() => setPublishing(false)} busy={busy} onSubmit={(on, url) => move.mutate({ action: 'publish', published_on: on, published_url: url }, { onSuccess: () => setPublishing(false) })} />
    </>
  )
}

function PublishDialog({ open, onClose, busy, onSubmit }: { open: boolean; onClose: () => void; busy: boolean; onSubmit: (on: string, url: string) => void }) {
  const [on, setOn] = useState<string | null>(todayStr())
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const submit = () => {
    if (url && !/^https:\/\/mp\.weixin\.qq\.com\//.test(url.trim())) { setError('链接要是 https://mp.weixin.qq.com/ 开头的，没有就空着'); return }
    setError('')
    onSubmit(on ?? todayStr(), url.trim())
  }
  return (
    <FormDialog open={open} onClose={onClose} title="标记已发布" desc="工作台不连公众号，只在这里记下哪天发的、文章链接是什么。" onSubmit={submit} submitting={busy} submitText="标记">
      <FormField label="发布日期"><DatePicker value={on} onChange={setOn} clearable={false} /></FormField>
      <FormField label="文章链接" hint="发出去后在公众号里点“复制链接”（可以不填）" error={error}>
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mp.weixin.qq.com/s/…" inputMode="url" />
      </FormField>
    </FormDialog>
  )
}
