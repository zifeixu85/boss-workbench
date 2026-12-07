// 对话栏里“用哪个模型”（2026-12-08，A梦）：默认显示他 Codex 现在的默认模型；换了只影响这个对话，不改他 Codex 的设置（config.toml）。
// 清单由内嵌 Codex 模块问 Codex 要（model/list）；没装那个模块、只有一个模型、读不到清单，都不出这个选择。
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { DOCK_MENU_Z } from './DockPersona'

export type DockModel = { id: string; name: string; isDefault: boolean }
type Models = { list: DockModel[]; current: string | null; note?: string }

// 每个对话选过的模型记在这台浏览器里（刷新、换回这个对话还是它）；没选过的对话不记，发的时候也不带，照他 Codex 的默认
const KEY = 'wb.assistant.models'
const readPicks = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const savePick = (thread: string, id: string) => { try { localStorage.setItem(KEY, JSON.stringify({ ...readPicks(), [thread]: id })) } catch { /* 隐私模式 */ } }

/** 这个对话用哪个模型。新对话里选的，发出第一句拿到对话编号后接着记在这个对话上（不跳回默认）；换到别的对话按那个对话记的来 */
export function useDockModel(thread: string | null) {
  const { data } = useApi<Models>('/assistant/models')
  const [picked, setPicked] = useState<string | null>(() => (thread ? readPicks()[thread] ?? null : null))
  /** 新对话发出第一句、拿到编号时由 adopt 记下：切过去时不重置（别的切换照那个对话记的来） */
  const adopted = useRef<string | null>(null)
  useEffect(() => {
    if (thread && adopted.current === thread) return
    setPicked(thread ? readPicks()[thread] ?? null : null)
  }, [thread])
  const pick = (id: string) => { setPicked(id); if (thread) savePick(thread, id) }
  /** 新对话的第一句发出去了：选过的模型记到这个新对话上 */
  const adopt = (newThread: string) => { adopted.current = newThread; if (picked) savePick(newThread, picked) }
  const list = data?.list ?? []
  const shown = picked ?? data?.current ?? null
  return {
    list, current: data?.current ?? null, id: list.some((m) => m.id === shown) ? shown : null, set: pick, adopt,
    /** 发给工作台的：只有他选过才带（选回默认也带，常驻对话那边才会换回来） */
    send: picked && list.some((m) => m.id === picked) ? picked : null,
  }
}

/** 模型名太长时只留后半截（gpt-6.2-sol → 6.2-sol） */
const short = (m: DockModel) => m.name.replace(/^gpt-/i, '')

interface ModelPickerProps { list: DockModel[]; id: string | null; current: string | null; onPick: (id: string) => void; disabled?: boolean }

export function ModelPicker({ list, id, current, onPick, disabled }: ModelPickerProps) {
  if (list.length < 2) return null
  const chosen = list.find((m) => m.id === id) ?? null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button type="button" aria-label={`模型：${chosen?.name ?? '默认'}，点了换一个`} title="这个对话用哪个模型（只影响这个对话）"
          className={cn('inline-flex h-7 max-w-28 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50', chosen && chosen.id !== current && 'text-primary')}>
          <span className="truncate">{chosen ? short(chosen) : '默认模型'}</span>
          <ChevronDown className="size-3 shrink-0 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className={cn('w-56', DOCK_MENU_Z)}>
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">这个对话用哪个模型</DropdownMenuLabel>
        {list.map((m) => (
          <DropdownMenuItem key={m.id} onSelect={() => onPick(m.id)} className="gap-2 text-[13px]">
            <span className="min-w-0 flex-1 truncate">{m.name}</span>
            {m.id === current && <span className="shrink-0 text-[11px] text-muted-foreground">你的默认</span>}
            {m.id === id && <Check className="size-4 shrink-0 text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <p className="px-2 py-1 text-[11px] leading-relaxed text-muted-foreground">只影响这个对话，不改你 Codex 的设置。</p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
