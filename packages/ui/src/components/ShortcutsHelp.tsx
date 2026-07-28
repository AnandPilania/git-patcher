import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const SHORTCUTS: Array<[string, string]> = [
  ['g', 'Generate patch from selected files'],
  ['a', 'Apply the current patch'],
  ['s', 'Save the current patch'],
  ['?', 'Show this help'],
];

interface ShortcutsHelpProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShortcutsHelp({ open, onOpenChange }: ShortcutsHelpProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          {SHORTCUTS.map(([key, desc]) => (
            <div key={key} className="flex items-center gap-3 text-sm">
              <kbd className="min-w-[1.75rem] text-center rounded border bg-muted px-1.5 py-0.5 text-xs font-mono">
                {key}
              </kbd>
              <span className="text-muted-foreground">{desc}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground pt-1">
          Shortcuts are disabled while typing in a text field.
        </p>
      </DialogContent>
    </Dialog>
  );
}
