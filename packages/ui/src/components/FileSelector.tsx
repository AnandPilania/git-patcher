import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { StatusFile } from '@/types';

interface FileSelectorProps {
  files: StatusFile[];
  selected: Set<string>;
  onToggle: (path: string) => void;
  onToggleAll: (checked: boolean) => void;
}

function fileLabel(f: StatusFile) {
  if (f.isNew) return { text: 'new', variant: 'success' as const };
  if (f.isDeleted) return { text: 'del', variant: 'danger' as const };
  if (f.isRenamed) return { text: 'ren', variant: 'outline' as const };
  return { text: 'mod', variant: 'outline' as const };
}

export function FileSelector({ files, selected, onToggle, onToggleAll }: FileSelectorProps) {
  const allChecked = files.length > 0 && files.every((f) => selected.has(f.path));

  if (!files.length) {
    return (
      <div className="text-sm text-muted-foreground py-8 text-center">
        Working tree is clean — no changes detected.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-1 pb-2 border-b mb-2">
        <Checkbox checked={allChecked} onCheckedChange={(c) => onToggleAll(!!c)} id="select-all" />
        <label
          htmlFor="select-all"
          className="text-xs text-muted-foreground cursor-pointer select-none"
        >
          {selected.size} / {files.length} selected
        </label>
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-0.5 pr-2">
          {files.map((f) => {
            const label = fileLabel(f);
            return (
              <label
                key={f.path}
                className={cn(
                  'flex items-center gap-2 px-2 py-1.5 rounded-md text-sm cursor-pointer hover:bg-accent',
                  f.isConflicted && 'ring-1 ring-destructive/50'
                )}
              >
                <Checkbox checked={selected.has(f.path)} onCheckedChange={() => onToggle(f.path)} />
                <Badge
                  variant={label.variant}
                  className="shrink-0 font-mono text-[10px] px-1.5 py-0"
                >
                  {label.text}
                </Badge>
                <span className="truncate font-mono text-xs flex-1">{f.path}</span>
              </label>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
