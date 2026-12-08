// 知识库目录树：文件夹可以折叠，顶上可以按名字筛选，当前打开的文件高亮。
// 换了一篇（点目录、正文里的链接、地址栏直接打开都算）：它上面的文件夹自动展开，筛选挡住它就清掉筛选，再滚到看得见的位置
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, File, FileText, Folder, FolderOpen, Search, X } from 'lucide-react'
import type { KbNode } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ancestorsOf, countFiles, filterTree, displayName, hasFile, samePath, withoutKeys } from './kb-utils'
import { useIdentity } from '@/lib/identity'

type TreeProps = { tree: KbNode[]; active: string | null; onOpen: (path: string) => void }

export function KbTree({ tree, active, onOpen }: TreeProps) {
  const kb = useIdentity().kb
  const [query, setQuery] = useState('')
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const shown = useMemo(() => filterTree(tree, query), [tree, query])
  const ancestors = useMemo(() => new Set(active ? ancestorsOf(active.normalize('NFC')) : []), [active])
  const filtering = query.trim() !== ''
  const nav = useRef<HTMLElement>(null)

  // 换了一篇：之前手动收起过它的上级文件夹，这次重新展开；正在筛选而它不在筛选结果里，清掉筛选
  const [seen, setSeen] = useState(active)
  if (seen !== active) {
    setSeen(active)
    if (active) {
      setToggled((t) => withoutKeys(t, ancestors))
      if (filtering && !hasFile(shown, active)) setQuery('')
    }
  }

  // 滚到看得见的位置：只动目录自己的滚动条，已经看得见就不动（在目录里点一篇不会跳）
  const loaded = tree.length > 0
  useEffect(() => {
    if (!active || !loaded) return
    const row = nav.current?.querySelector<HTMLElement>('[aria-current="page"]')
    if (row) revealIn(row)
  }, [active, loaded])

  const ctx: NodeCtx = {
    active,
    onOpen,
    isOpen: (n, depth) => filtering || (toggled[n.path] ?? (depth === 0 || ancestors.has(n.path.normalize('NFC')))),
    setOpen: (path, open) => setToggled((t) => ({ ...t, [path]: open })),
  }

  return (
    <div className="min-w-0">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="按文件名筛选" aria-label="按名字筛选文件" className="pr-8 pl-8" />
        {filtering && (
          <Button variant="ghost" size="icon-xs" className="absolute top-1/2 right-1.5 -translate-y-1/2" aria-label="清空筛选" onClick={() => setQuery('')}><X /></Button>
        )}
      </div>
      <nav ref={nav} aria-label={`${kb}目录`} className="mt-3">
        {shown.length ? <NodeList nodes={shown} depth={0} ctx={ctx} /> : <p className="px-2 py-4 text-[13px] text-muted-foreground">没有名字里带“{query.trim()}”的文件</p>}
      </nav>
    </div>
  )
}

/** 把一行滚进它所在的滚动容器里（放到中间偏上）；找不到会滚的容器（比如目录还没显示）就不动 */
function revealIn(row: HTMLElement) {
  let box = row.parentElement
  while (box && !(/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement
  if (!box) return
  const r = row.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  if (r.top >= b.top + 8 && r.bottom <= b.bottom - 8) return
  box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height / 3 })
}

type NodeCtx = {
  active: string | null
  onOpen: (path: string) => void
  isOpen: (n: KbNode, depth: number) => boolean
  setOpen: (path: string, open: boolean) => void
}

function NodeList({ nodes, depth, ctx }: { nodes: KbNode[]; depth: number; ctx: NodeCtx }) {
  return (
    <ul className={cn('grid gap-px', depth > 0 && 'ml-[15px] border-l pl-1.5')}>
      {nodes.map((n) => (
        <li key={n.path}>{n.type === 'dir' ? <DirNode n={n} depth={depth} ctx={ctx} /> : n.type === 'other' && !n.text ? <OtherNode n={n} /> : <FileNode n={n} ctx={ctx} />}</li>
      ))}
    </ul>
  )
}

const ROW = 'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13.5px] outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50'

function DirNode({ n, depth, ctx }: { n: KbNode; depth: number; ctx: NodeCtx }) {
  const open = ctx.isOpen(n, depth)
  const Icon = open ? FolderOpen : Folder
  return (
    <Collapsible open={open} onOpenChange={(o) => ctx.setOpen(n.path, o)}>
      <CollapsibleTrigger asChild>
        <button type="button" className={cn(ROW, depth === 0 && 'font-medium')}>
          <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} aria-hidden />
          <Icon className="size-4 shrink-0 text-primary/80" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{n.name}</span>
          {countFiles(n) > 0 && <span className="num shrink-0 text-[12px] text-muted-foreground">{countFiles(n)}</span>}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <NodeList nodes={n.children ?? []} depth={depth + 1} ctx={ctx} />
      </CollapsibleContent>
    </Collapsible>
  )
}

/** 不是文本的文件（表格、图片、代码……）：列出来让人知道它在，这里不预览 */
function OtherNode({ n }: { n: KbNode }) {
  return (
    <div className={cn(ROW, 'cursor-default pl-7 text-muted-foreground hover:bg-transparent')} title="这类文件在这里不预览，到文件夹里打开">
      <File className="size-3.5 shrink-0 opacity-60" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{n.name}</span>
    </div>
  )
}

function FileNode({ n, ctx }: { n: KbNode; ctx: NodeCtx }) {
  const active = samePath(ctx.active, n.path)
  return (
    <button
      type="button"
      onClick={() => ctx.onOpen(n.path)}
      aria-current={active ? 'page' : undefined}
      className={cn(ROW, 'pl-7', active && 'bg-accent font-medium text-accent-foreground hover:bg-accent')}
    >
      <FileText className={cn('size-3.5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
      <span className="min-w-0 flex-1 truncate" title={displayName(n)}>{displayName(n)}</span>
    </button>
  )
}
