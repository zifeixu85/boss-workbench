// “AI 手上有什么”：这一轮 Codex 会读的知识库资料，按用途分组（每份都能点开）；某个用途还没有就写清楚，给一句可以对 Codex 说的话。
// 右上角两个入口：“写法”勾本机装的写法 Skill（记在账号档案开头），“添加资料”选一份知识库文件——这一轮先带上，
// 再把一句话交给 Codex 由老板知识库登记（工作台不改登记表）。归属：小红书内容模块。
import { useMemo, useState } from 'react'
import { BookOpen, ChartNoAxesCombined, Copy, FileText, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api, useApi, useWrite } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DocChip } from '../KbDoc'
import { kbName } from '../lib'
import type { Kit, SkillView } from '../types'

const USES = ['人设与定位', '风格与口吻', '写法', '样本', '不能碰的', '产品事实']

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toast.success('复制好了，发给 Codex 就行') } catch { toast.error('浏览器没让复制，手动选中这句话复制') }
}

function SayLine({ say }: { say: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-muted-foreground">
      还没有 · 可以对 Codex 说“{say}”
      <button type="button" onClick={() => copy(say)} aria-label={`复制：${say}`} className="rounded p-0.5 hover:text-primary"><Copy className="size-3" /></button>
    </span>
  )
}

interface KitPanelProps { kit?: Kit; onPin?: (path: string) => void }

export function KitPanel({ kit, onPin }: KitPanelProps) {
  const auto = kit?.groups.some((g) => g.files.some((f) => f.source === '自动找到' || f.source === '旧位置'))
  return (
    <div className="mt-3 rounded-lg border border-dashed border-border bg-muted/45 px-3 py-2.5">
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-medium">
        <span>AI 手上有什么{kit?.account ? <span className="font-normal text-muted-foreground"> · {kit.account.name}</span> : null}</span>
        {kit && <span className="ml-auto flex gap-1"><SkillPicker kit={kit} /><AddMaterial kit={kit} onPin={onPin} /></span>}
      </div>
      {kit ? (
        <dl className="grid gap-2.5 text-[12px]">
          {kit.groups.map((g) => {
            const files = g.files.filter((f) => !f.path.endsWith('README.md') || g.files.length === 1)
            return (
              <div key={g.use} className="grid grid-cols-[92px_minmax(0,1fr)] items-start gap-2">
                <dt className="flex items-center gap-1.5 pt-0.5 text-muted-foreground" title={g.note}><BookOpen className="size-3.5 shrink-0" />{g.use}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-1">
                  {files.length ? files.map((f) => <DocChip key={f.path} path={f.path} label={f.confirm && f.confirm !== '已确认' ? `${kbName(f.path)}（${f.confirm}）` : undefined} />) : <SayLine say={g.say} />}
                </dd>
              </div>
            )
          })}
          <div className="grid grid-cols-[92px_minmax(0,1fr)] items-start gap-2">
            <dt className="flex items-center gap-1.5 pt-0.5 text-muted-foreground"><Sparkles className="size-3.5 shrink-0" />写法 Skill</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1">
              {kit.skills.length
                ? kit.skills.map((s) => kit.legacy_skill ? <DocChip key={s.name} path={kit.legacy_skill} label="小红书写法" /> : <span key={s.name} title={`${s.description}\n${s.path}`} className="rounded-md border bg-background px-1.5 py-0.5 text-muted-foreground">{s.name}</span>)
                : <span className="text-muted-foreground">没勾，按上面的资料写</span>}
            </dd>
          </div>
          <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-2"><dt className="flex items-center gap-1.5 text-muted-foreground"><ChartNoAxesCombined className="size-3.5 shrink-0" />账号数据</dt><dd>{kit.data_note}</dd></div>
          {kit.last_review && <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-2"><dt className="flex items-center gap-1.5 text-muted-foreground"><FileText className="size-3.5 shrink-0" />最近复盘</dt><dd>{kit.last_review}</dd></div>}
          {!kit.registered && auto && <p className="text-[11.5px] text-muted-foreground">知识库登记里还没有“创作资料”表，这些是按文件开头和文件名自动找到的。想固定哪几份，用右上角“添加资料”。</p>}
        </dl>
      ) : <p className="text-xs text-muted-foreground">读取中…</p>}
    </div>
  )
}

/** 勾这个账号用哪些本机写法 Skill：只列名称和说明，勾了才写进提示词 */
function SkillPicker({ kit }: { kit: Kit }) {
  const [open, setOpen] = useState(false)
  const { data } = useApi<{ roots: string[]; list: SkillView[] }>(open ? '/m/xhs/skills' : null)
  const account = kit.account
  const current = account?.skills ?? []
  const [picked, setPicked] = useState<string[] | null>(null)
  const chosen = picked ?? current
  const save = useWrite((skills: string[]) => api.put(`/m/xhs/accounts/${encodeURIComponent(account!.name)}/skills`, { skills }), '写法记到账号档案里了，下一轮写稿就用')
  const toggle = (n: string) => setPicked(chosen.includes(n) ? chosen.filter((x) => x !== n) : [...chosen, n])
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setPicked(null) }}>
      <PopoverTrigger asChild><Button size="xs" variant="ghost"><Sparkles />写法</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-2 p-3 text-[12.5px]">
        <p className="font-medium">给{account ? `「${account.name}」` : '这个账号'}用哪个写法 Skill</p>
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">本机装的、和小红书或内容创作有关的 Skill。勾了才写进提示词：写法照 Skill，事实和人设仍以知识库为准，输出格式以工作台为准。这里只列名称和说明，不会自动安装或启用。</p>
        {!account ? <p className="text-warn">先登记一个小红书账号才能选（对 Codex 说“帮我登记一个小红书账号”）。</p>
          : !data ? <p className="text-muted-foreground">正在找…</p>
          : !data.list.length ? <p className="text-muted-foreground">在 {data.roots.join('、')} 里没找到和小红书、内容创作有关的 Skill。</p>
          : (
            <div className="grid max-h-64 gap-1 overflow-y-auto">
              {data.list.map((s) => (
                <label key={s.name} className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 hover:bg-muted">
                  <Checkbox className="mt-0.5" checked={chosen.includes(s.name)} onCheckedChange={() => toggle(s.name)} />
                  <span className="min-w-0"><span className="block font-medium">{s.name}</span><span className="block text-[11.5px] text-muted-foreground">{s.description || '（没写说明）'}</span><span className="block text-[11px] text-muted-foreground/80">{s.where}</span></span>
                </label>
              ))}
            </div>
          )}
        {account && data?.list.length ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" disabled={save.isPending || picked === null} onClick={() => save.mutate(chosen, { onSuccess: () => { setOpen(false); setPicked(null) } })}>存到账号档案</Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

type TreeNode = { name: string; path: string; type: 'file' | 'dir'; children?: TreeNode[] }
const flat = (ns: TreeNode[], out: string[] = []): string[] => { ns.forEach((n) => (n.type === 'file' ? out.push(n.path) : flat(n.children ?? [], out))); return out }

/** 添加资料：选一份知识库文件、用途、用于哪个账号 → 这一轮先带上；登记交给老板知识库（给一句对 Codex 说的话） */
function AddMaterial({ kit, onPin }: { kit: Kit; onPin?: (path: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [path, setPath] = useState<string | null>(null)
  const [use, setUse] = useState('写法')
  const [target, setTarget] = useState(kit.account?.name ?? '小红书')
  const { data: tree } = useApi<TreeNode[]>(open ? '/kb/tree' : null)
  const files = useMemo(() => (tree ? flat(tree).filter((p) => !p.startsWith('工作台/')) : []), [tree])
  const hits = q.trim() ? files.filter((p) => p.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30) : files.slice(0, 0)
  const say = path ? `把「${path}」登记成我小红书的创作资料：用途“${use || '写法'}”，用于“${target === '小红书' ? '小红书全部账号' : target}”` : ''
  return (
    <>
      <Button size="xs" variant="ghost" onClick={() => setOpen(true)}><Plus />添加资料</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">添加写小红书时用的资料</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">知识库以老板知识库为准，工作台不改登记。选好以后：这一轮可以先带上；把下面那句话发给 Codex，由老板知识库登记到“创作资料”，以后每一轮都会读，回复里的“参考了”能看到。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-[13px]">
            <div className="grid gap-1.5">
              <span className="text-xs text-muted-foreground">知识库里的哪一份</span>
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="输入文件名或文件夹，比如：改稿、说话方式" />
              {path && <p className="text-xs">选了：<DocChip path={path} /></p>}
              {hits.length > 0 && (
                <div className="grid max-h-44 overflow-y-auto rounded-md border">
                  {hits.map((p) => <button key={p} type="button" onClick={() => { setPath(p); setQ('') }} className="truncate px-2.5 py-1.5 text-left hover:bg-muted" title={p}>{p}</button>)}
                </div>
              )}
            </div>
            <label className="grid gap-1.5">
              <span className="text-xs text-muted-foreground">用途（可以写自己的叫法）</span>
              <Input value={use} onChange={(e) => setUse(e.target.value)} list="xhs-material-uses" />
              <datalist id="xhs-material-uses">{USES.map((u) => <option key={u} value={u} />)}</datalist>
            </label>
            <label className="grid gap-1.5">
              <span className="text-xs text-muted-foreground">用于</span>
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-[13px]">
                <option value="小红书">小红书全部账号</option>
                {kit.accounts.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
            {say && (
              <div className="rounded-md bg-muted px-3 py-2 text-[12.5px] leading-relaxed">
                对 Codex 说：“{say}”
                <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => copy(say)}><Copy />复制这句话</Button>
                  {onPin && <Button size="xs" onClick={() => { onPin(path!); setOpen(false); toast.success('下一条消息会带上这份') }}>这一轮先带上</Button>}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
