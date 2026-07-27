import { useState } from 'react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Trash2, Eye, PlayCircle, RotateCcw, CheckCircle2 } from 'lucide-react'
import type { PatchEntry } from '@/types'
import { cn } from '@/lib/utils'

interface SavedPatchesProps {
  patches: PatchEntry[]
  onView: (patch: PatchEntry) => void
  onApply: (patch: PatchEntry, reverse: boolean) => void
  onDelete: (patch: PatchEntry) => void
  applyingId: string | null
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function SavedPatches({ patches, onView, onApply, onDelete, applyingId }: SavedPatchesProps) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  if (!patches.length) {
    return (
      <div className="text-sm text-muted-foreground py-8 text-center">
        No saved patches yet. Generate a diff and save it to build a patch history.
      </div>
    )
  }

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-2 pr-2">
        {patches.map((p) => (
          <div key={p.id} className="rounded-md border p-3 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate flex items-center gap-2">
                  {p.name}
                  {p.appliedAt && (
                    <span title={`Applied ${new Date(p.appliedAt).toLocaleString()}`}>
                      <CheckCircle2 className="h-3 w-3 text-[var(--diff-add-fg)]" />
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {new Date(p.createdAt).toLocaleString()} · {formatBytes(p.sizeBytes)}
                </div>
              </div>
              <Badge variant="outline" className="shrink-0 text-[10px]">
                {p.scope}
              </Badge>
            </div>

            {p.stats && p.stats.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {p.stats.slice(0, 4).map((s) => (
                  <span key={s.file} className="text-[10px] font-mono text-muted-foreground truncate max-w-[140px]">
                    {s.file}
                  </span>
                ))}
                {p.stats.length > 4 && (
                  <span className="text-[10px] text-muted-foreground">+{p.stats.length - 4} more</span>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-1">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onView(p)}>
                <Eye className="h-3 w-3" /> View
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 text-xs"
                disabled={applyingId === p.id}
                onClick={() => onApply(p, false)}
              >
                <PlayCircle className="h-3 w-3" /> Apply
              </Button>
              {p.appliedAt && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  disabled={applyingId === p.id}
                  onClick={() => onApply(p, true)}
                >
                  <RotateCcw className="h-3 w-3" /> Undo
                </Button>
              )}
              <Button
                size="icon"
                variant="ghost"
                className={cn(
                  'h-7 w-7 ml-auto',
                  confirmDelete === p.id && 'bg-destructive/20 text-destructive'
                )}
                onClick={() => {
                  if (confirmDelete === p.id) {
                    onDelete(p)
                    setConfirmDelete(null)
                  } else {
                    setConfirmDelete(p.id)
                    setTimeout(() => setConfirmDelete((c) => (c === p.id ? null : c)), 2500)
                  }
                }}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  )
}
