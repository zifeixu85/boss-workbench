// 稿件区右上角：保存状态（已保存 · v3 / 有改动没存）、复制整篇、导出文字稿。⌘+回车保存。归属：小红书内容模块。 保存状态和文字导出菜单。
import { useEffect } from 'react'
import { toast } from 'sonner'
import { Check, Copy, Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Draft } from '../types'

import { draftText, exportFilename } from './studio-utils'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'

export function DraftBar({ draft, version, dirty, saving, locked, onSave, onDiscard, compact = false }: {
  draft: Draft; version: number; dirty: boolean; saving: boolean; locked: boolean; onSave: () => void; onDiscard: () => void
  /** 窄屏（Codex 右侧）：和页签挤一行，按钮只留图标 */
  compact?: boolean
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && dirty && !locked) { e.preventDefault(); onSave() } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [dirty, locked, onSave])
  const copy = async () => {
    try { await navigator.clipboard.writeText(draftText(draft)); toast.success('整篇复制好了，贴到小红书 App 里') } catch { toast.error('浏览器没让复制，试试导出文字稿') }
  }
  const download = (ext: 'md' | 'txt') => {
    const url = URL.createObjectURL(new Blob([draftText(draft, ext === 'md')], { type: `${ext === 'md' ? 'text/markdown' : 'text/plain'};charset=utf-8` }))
    const a = Object.assign(document.createElement('a'), { href: url, download: exportFilename(draft.title, ext) })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <div className={compact ? 'xhs-draftbar-compact ml-auto flex shrink-0 items-center gap-0.5 text-xs' : 'ml-auto flex flex-wrap items-center gap-1.5 text-xs'}>
      {dirty ? (
        <>
          <span className="font-medium whitespace-nowrap text-warn">{compact ? '未存' : '有改动没存'}</span>
          <Button size="xs" variant="ghost" onClick={onDiscard} disabled={saving}>不要了</Button>
          <Button size="xs" onClick={onSave} disabled={saving || locked}>{saving ? <Loader2 className="animate-spin" /> : <Check />}{compact ? '保存' : '保存（⌘↵）'}</Button>
        </>
      ) : <span className="inline-flex items-center gap-1 whitespace-nowrap text-muted-foreground" title={version ? `已保存 · 第 ${version} 版` : undefined}><Check className="size-3.5 text-ok" />{version ? (compact ? `v${version}` : `已保存 · v${version}`) : '还没有稿件'}</span>}
      {!compact && <span className="mx-1 h-4 w-px bg-border" />}
      <Button size={compact ? 'icon-xs' : 'xs'} variant="ghost" onClick={copy} disabled={!version && !dirty} aria-label="复制整篇" title="复制整篇"><Copy />{!compact && '复制'}</Button>
      <DropdownMenu><DropdownMenuTrigger asChild><Button size={compact ? 'icon-xs' : 'xs'} variant="ghost" disabled={!version && !dirty} aria-label="导出" title="导出"><Download />{!compact && '导出'}</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onSelect={() => { void copy() }}>复制全文</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => download('md')}>下载 .md</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => download('txt')}>下载 .txt</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
