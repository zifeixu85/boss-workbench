// 数据源页的空状态：一个数据源都没有时，说清这页管什么、能导入什么、第一步怎么做。归属：数据源与导入模块
// 文案不写具体行业、平台和人名（不同老板的工作台都用这一份）
import { Link } from 'react-router'
import { ArrowRight, FileSpreadsheet, FileUp, FolderInput, MessageSquareText } from 'lucide-react'
import { Button } from '@/components/ui/button'

const CAN_IMPORT = [
  '平台后台导出的经营表：店铺或账号的日报、订单、流量来源、售后、推广花费这类',
  '格式是 CSV 表格；Excel 文件先“另存为 CSV”',
  '一行最好是“某一天、某个渠道”的数；别的样子导入时会先问你，不猜',
]

export function SourcesEmpty() {
  return (
    <section aria-labelledby="sources-empty-title" className="relative overflow-hidden rounded-xl border bg-card shadow-paper">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-primary/70" />
      <div className="grid gap-6 p-5 pl-6 md:p-7 md:pl-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">还没有接任何数据</p>
          <h2 id="sources-empty-title" className="mt-1.5 font-heading text-[22px] leading-snug font-semibold text-balance">这一页管平台后台导出的经营数据</h2>
          <p className="mt-2 max-w-[46ch] text-[14.5px] leading-7 text-muted-foreground">
            把各个平台后台导出的表格导进来，今日页、经营页和每天的早报就用这些数。导过之后，这里一行一个来源：数据到哪天了、今天来没来、哪里出了问题。
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Button asChild><Link to="/imports"><FileUp />导入第一份表</Link></Button>
            <Button variant="ghost" asChild><Link to="/imports/rules">看导入规则<ArrowRight /></Link></Button>
          </div>
        </div>

        <div className="grid min-w-0 content-start gap-5">
          <div>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold"><FileSpreadsheet className="size-4 text-primary" aria-hidden />可以导入什么</h3>
            <ul className="mt-2 grid gap-1.5 text-[13px] leading-relaxed text-muted-foreground">
              {CAN_IMPORT.map((t) => <li key={t} className="relative pl-3.5 before:absolute before:top-[0.65em] before:left-0 before:size-1 before:rounded-full before:bg-border">{t}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="text-[14px] font-semibold">第一步怎么做（两种都行）</h3>
            <ul className="mt-2 grid gap-2.5 text-[13px] leading-relaxed">
              <li className="flex gap-2.5">
                <FileUp className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">在平台后台导出一份表，拖到<Link to="/imports" className="text-primary underline underline-offset-2">导入文件</Link>页（在“经营 › 数据”下面）。第一次要对一遍字段，你点头后存成规则。</span>
              </li>
              <li className="flex gap-2.5">
                <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0">或者把文件给 Codex，说：<span className="rounded bg-muted px-1.5 py-0.5 text-foreground">“把这份平台导出的表导进工作台”</span></span>
              </li>
              <li className="flex gap-2.5 text-muted-foreground">
                <FolderInput className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="min-w-0">规则存好以后，同一种表放进 <code className="rounded bg-muted px-1 py-0.5 font-mono text-[12px] text-foreground">工作台/导入/平台名/</code> 就按规则导，不用再对。</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
