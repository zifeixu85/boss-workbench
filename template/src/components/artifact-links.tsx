import type { ArtifactLink } from '@shared/object-detail'

export function ArtifactLinks({files}: {files:ArtifactLink[]}) {
  return <ul className="grid gap-2 text-sm">{files.map(f => <li key={f.href} className="flex flex-wrap items-baseline gap-x-3">
    <a href={f.href} target="_blank" rel="noopener noreferrer" className="text-primary underline">{f.name}</a>
    {f.draft && <span className="text-warn">草稿 · 待确认</span>}
    {f.related > 0 && <a href={f.folderHref} target="_blank" rel="noopener noreferrer" className="text-muted-foreground underline">另有 {f.related} 个附属文件 · 打开文件夹</a>}
  </li>)}</ul>
}
