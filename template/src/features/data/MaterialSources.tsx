// 设置 › 资料来源（2026-12-08，课程总控转 A梦 定）：“飞书日历与妙记”“知识库文件夹”不是经营数据的来源，
// 从“经营 › 数据”的数据源表里拿出来，放在设置里看状态和上次同步时间；点进去还是原来那个数据源抽屉（/sources?source=…，旧地址照样能开）。
import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { useApi } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge, KindIcon } from './parts'
import { isMaterialSource, when } from './labels'
import type { Source } from './types'


export function MaterialSources() {
  const { data, error, isLoading } = useApi<Source[]>('/data/sources')
  if (error) return <p className="text-[13px] text-muted-foreground">没读到资料来源（数据源与导入模块关着，或者本地服务没开）。</p>
  if (isLoading || !data) return <Skeleton className="h-24" />
  const list = data.filter(isMaterialSource)
  if (!list.length) return <p className="text-[13px] text-muted-foreground">还没有接飞书日历与妙记，也没有登记知识库文件夹。</p>
  return (
    <ul className="grid gap-2">
      {list.map((s) => (
        <li key={s.id}>
          <Link to={`/sources?source=${encodeURIComponent(s.id)}`} className="group flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-accent/40">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2"><KindIcon of={s} className="size-4 text-muted-foreground" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{s.name}</span>
              <span className="block truncate text-xs text-muted-foreground" title={s.feeds}>
                {s.realtime ? '直接读，不用同步' : `上次同步 ${when(s.last_run_at)}${s.last_ok_at && s.last_ok_at !== s.last_run_at ? `（上次成功 ${when(s.last_ok_at)}）` : ''}`}
                {s.feeds ? ` · ${s.feeds}` : ''}
              </span>
            </span>
            <Badge value={s.display} />
            <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
