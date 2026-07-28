import React from 'react'
import { parseUnifiedDiff, diffFileStats, type DiffFile } from '@/lib/diffParser'
import { cn } from '@/lib/utils'
import { FilePlus, FileMinus, FileEdit } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'

interface DiffViewerProps {
  patchText: string
  className?: string
  /**
   * When provided, renders a checkbox per hunk and reports selection
   * changes here instead of just displaying the diff read-only. Hunk ids
   * are `${fileIndex}:${hunkIndexInFile}` (see DiffFile.hunks in diffParser).
   */
  selectedHunkIds?: Set<string>
  onHunkSelectionChange?: (next: Set<string>) => void
}

export function DiffViewer({
  patchText,
  className,
  selectedHunkIds,
  onHunkSelectionChange,
}: DiffViewerProps) {
  const files = parseUnifiedDiff(patchText)
  const selectable = !!onHunkSelectionChange

  if (!files.length) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-muted-foreground py-12">
        No changes to display
      </div>
    )
  }

  function toggleHunk(id: string) {
    if (!onHunkSelectionChange) return
    const next = new Set(selectedHunkIds || [])
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onHunkSelectionChange(next)
  }

  function toggleFileHunks(file: DiffFile, checked: boolean) {
    if (!onHunkSelectionChange) return
    const next = new Set(selectedHunkIds || [])
    for (const h of file.hunks) {
      if (checked) next.add(h.id)
      else next.delete(h.id)
    }
    onHunkSelectionChange(next)
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {files.map((file, idx) => {
        const stats = diffFileStats(file)
        const Icon = file.isNew ? FilePlus : file.isDeleted ? FileMinus : FileEdit
        const fileHunkIds = file.hunks.map((h) => h.id)
        const allFileHunksSelected =
          fileHunkIds.length > 0 && fileHunkIds.every((id) => selectedHunkIds?.has(id))
        const someFileHunksSelected = fileHunkIds.some((id) => selectedHunkIds?.has(id))

        return (
          <div key={idx} className="rounded-md border overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 border-b text-xs font-mono">
              {selectable && !file.isBinary && (
                <Checkbox
                  checked={allFileHunksSelected ? true : someFileHunksSelected ? 'indeterminate' : false}
                  onCheckedChange={(c) => toggleFileHunks(file, !!c)}
                  title="Select/deselect all hunks in this file"
                />
              )}
              <Icon
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  file.isNew && 'text-[var(--diff-add-fg)]',
                  file.isDeleted && 'text-[var(--diff-del-fg)]'
                )}
              />
              <span className="truncate flex-1">
                {file.isRenamed ? `${file.oldPath} → ${file.newPath}` : file.newPath}
              </span>
              <span className="text-[var(--diff-add-fg)] shrink-0">+{stats.added}</span>
              <span className="text-[var(--diff-del-fg)] shrink-0">-{stats.removed}</span>
            </div>
            {file.isBinary ? (
              <div className="px-3 py-4 text-xs text-muted-foreground font-mono">Binary file not shown</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs font-mono">
                  <tbody>
                    {file.hunks.map((hunk) => (
                      <React.Fragment key={hunk.id}>
                        <tr className="bg-[var(--diff-hunk-bg)]">
                          {selectable && (
                            <td className="w-8 px-2 py-1 align-middle">
                              <Checkbox
                                checked={!!selectedHunkIds?.has(hunk.id)}
                                onCheckedChange={() => toggleHunk(hunk.id)}
                              />
                            </td>
                          )}
                          <td
                            colSpan={selectable ? 3 : 4}
                            className="px-3 py-1 text-[var(--diff-hunk-fg)]"
                          >
                            {hunk.header}
                          </td>
                        </tr>
                        {hunk.lines.map((line, lineIdx) => (
                          <tr
                            key={`${hunk.id}-${lineIdx}`}
                            className={cn(
                              line.type === 'add' && 'bg-[var(--diff-add-bg)]',
                              line.type === 'del' && 'bg-[var(--diff-del-bg)]'
                            )}
                          >
                            {selectable && <td className="w-8 border-r" />}
                            {line.type === 'meta' ? (
                              <td colSpan={3} className="px-3 py-1 text-muted-foreground italic">
                                {line.content}
                              </td>
                            ) : (
                              <>
                                <td className="select-none w-10 px-2 text-right text-muted-foreground/50 border-r">
                                  {line.type !== 'add' ? line.oldLineNo : ''}
                                </td>
                                <td className="select-none w-10 px-2 text-right text-muted-foreground/50 border-r">
                                  {line.type !== 'del' ? line.newLineNo : ''}
                                </td>
                                <td className="px-3 whitespace-pre">
                                  <span
                                    className={cn(
                                      'select-none inline-block w-4',
                                      line.type === 'add' && 'text-[var(--diff-add-fg)]',
                                      line.type === 'del' && 'text-[var(--diff-del-fg)]'
                                    )}
                                  >
                                    {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ''}
                                  </span>
                                  {line.content}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
