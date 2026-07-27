import { parseUnifiedDiff, diffFileStats } from '@/lib/diffParser'
import { cn } from '@/lib/utils'
import { FilePlus, FileMinus, FileEdit } from 'lucide-react'

interface DiffViewerProps {
  patchText: string
  className?: string
}

export function DiffViewer({ patchText, className }: DiffViewerProps) {
  const files = parseUnifiedDiff(patchText)

  if (!files.length) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-muted-foreground py-12">
        No changes to display
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {files.map((file, idx) => {
        const stats = diffFileStats(file)
        const Icon = file.isNew ? FilePlus : file.isDeleted ? FileMinus : FileEdit
        return (
          <div key={idx} className="rounded-md border overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 border-b text-xs font-mono">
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
                    {file.lines.map((line, lineIdx) => (
                      <tr
                        key={lineIdx}
                        className={cn(
                          line.type === 'add' && 'bg-[var(--diff-add-bg)]',
                          line.type === 'del' && 'bg-[var(--diff-del-bg)]',
                          line.type === 'hunk' && 'bg-[var(--diff-hunk-bg)]'
                        )}
                      >
                        {line.type === 'hunk' ? (
                          <td colSpan={3} className="px-3 py-1 text-[var(--diff-hunk-fg)]">
                            {line.content}
                          </td>
                        ) : line.type === 'meta' ? (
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
