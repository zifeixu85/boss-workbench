import { pageInstalled } from '@/app/has-page'
import { Link, useSearchParams } from 'react-router'
import type { ClientProfile } from '@/features/crm/types'
import { FlagChips, SourceLink, yuanToWan } from '@/features/crm/parts'
import { ClientMeta } from '@/features/clients/ClientDetail'
import { KbInline } from '@/components/kb-inline'
import { shortDate, wan } from '@/lib/format'

/** 原客户详情的业务提醒继续留在统一概览，不能因改页签漏掉冲突和新材料。 */
export function ClientContext({ d }: { d: ClientProfile }) {
  const [, setSp] = useSearchParams()
  const c = d.client, s = d.summary
  const conflicts = d.promises.filter((p) => p.status === '待兑现' && p.conflict && !p.decision)
  const text = (s: string) => <KbInline text={s} basePath={d.kb_note.path ?? undefined} />
  return <div className="mb-5 grid gap-3 text-sm">
    <div className="flex flex-wrap items-center gap-2 text-xs"><ClientMeta d={d} /><FlagChips flags={s.flags.filter((x) => x !== '有新材料' || !s.materials.length)} /></div>
    <p className="text-muted-foreground">{c.label && <>{text(c.label)} · </>}{c.contact_title && <>{text(c.contact_title)} · </>}{c.decision_maker && <>决策人：{text(c.decision_maker)} · </>}来源：{text(c.source || '未记录')}{c.source_detail && <>（{text(c.source_detail)}）</>} · 累计消费：{wan(yuanToWan(d.stats.total_spent))}（{d.stats.order_count} 单）</p>
    {s.materials.length > 0 && pageInstalled('/clients/extract') && <Link className="rounded-lg bg-info-soft p-3 text-info" to={`/clients/extract?file=${encodeURIComponent(s.materials[0].path)}`}>收件箱有 {s.materials.length} 份新材料还没整理 · 去提取</Link>}
    {conflicts.length > 0 && <div className="rounded-lg bg-warn-soft p-3 text-warn">答应的“{text(conflicts[0].text)}”和判断规则对不上，等你定 <button type="button" className="underline" onClick={() => setSp((p) => { const n = new URLSearchParams(p); n.set('tab', 'agenda'); return n }, { replace: true })}>去看</button></div>}
    {d.clashes.length > 0 && d.closure && <div className="rounded-lg bg-warn-soft p-3 text-warn">{d.clashes.map((x) => <p key={x.date + x.what}>{shortDate(x.date)}“{text(x.what)}”撞上{text(d.closure!.label)}，{text(x.why)}</p>)}{d.closure.source && <SourceLink path={d.closure.source} label="看停业安排" />}</div>}
  </div>
}
