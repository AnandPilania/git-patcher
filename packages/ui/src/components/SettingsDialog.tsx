import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KeyRound, Sun, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Settings } from '@/hooks/useSettings';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
}

export function SettingsDialog({ open, onOpenChange, settings, onUpdate }: SettingsDialogProps) {
  const [tokenDraft, setTokenDraft] = useState(settings.githubToken);

  useEffect(() => {
    if (open) setTokenDraft(settings.githubToken);
  }, [open, settings.githubToken]);

  function save() {
    onUpdate({ githubToken: tokenDraft.trim() });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Appearance
            </Label>
            <div className="flex gap-2">
              <button
                onClick={() => onUpdate({ theme: 'dark' })}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm',
                  settings.theme === 'dark' ? 'border-primary bg-primary/10' : 'hover:bg-accent'
                )}
              >
                <Moon className="h-3.5 w-3.5" /> Dark
              </button>
              <button
                onClick={() => onUpdate({ theme: 'light' })}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm',
                  settings.theme === 'light' ? 'border-primary bg-primary/10' : 'hover:bg-accent'
                )}
              >
                <Sun className="h-3.5 w-3.5" /> Light
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor="gh-token"
              className="text-xs text-muted-foreground uppercase tracking-wider"
            >
              GitHub personal access token
            </Label>
            <div className="relative">
              <KeyRound className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="gh-token"
                type="password"
                placeholder="ghp_..."
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                className="pl-8 font-mono text-xs"
                autoComplete="off"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Used only when you export a patch as a GitHub gist. Needs the <code>gist</code> scope.
              Stored in this browser only — never sent anywhere except directly to GitHub's API when
              you click "Create gist".
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
