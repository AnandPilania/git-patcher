import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, Archive, Trash2, ArrowDownToLine, Eye, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import type { StashEntry } from '@/types';
import { DiffViewer } from '@/components/DiffViewer';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

interface StashPanelProps {
  projectId: string;
  onChanged: () => void;
}

export function StashPanel({ projectId, onChanged }: StashPanelProps) {
  const [stashes, setStashes] = useState<StashEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [busyIndex, setBusyIndex] = useState<number | null>(null);
  const [viewing, setViewing] = useState<{ index: number; patchText: string } | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { stashes } = await api.listStashes(projectId);
      setStashes(stashes);
    } catch (err) {
      toast({
        title: 'Failed to load stashes',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate() {
    setCreating(true);
    try {
      const { result } = await api.createStash(projectId, { message: message.trim() || undefined });
      if (result.created) {
        toast({ title: 'Stash created', variant: 'success' });
        setMessage('');
        load();
        onChanged();
      } else {
        toast({ title: 'Nothing to stash', description: result.message });
      }
    } catch (err) {
      toast({
        title: 'Failed to create stash',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleView(index: number) {
    try {
      const { patchText } = await api.diffStash(projectId, index);
      setViewing({ index, patchText });
    } catch (err) {
      toast({
        title: 'Failed to load stash diff',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleApply(index: number, pop: boolean) {
    setBusyIndex(index);
    try {
      const { result } = await api.applyStash(projectId, index, pop);
      if (result.success) {
        toast({ title: pop ? 'Stash popped' : 'Stash applied', variant: 'success' });
        load();
        onChanged();
      } else {
        toast({
          title: 'Failed to apply stash',
          description: result.message,
          variant: 'destructive',
        });
      }
    } catch (err) {
      toast({
        title: 'Failed to apply stash',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setBusyIndex(null);
    }
  }

  async function handleDrop(index: number) {
    setBusyIndex(index);
    try {
      await api.dropStash(projectId, index);
      toast({ title: 'Stash dropped' });
      load();
    } catch (err) {
      toast({
        title: 'Failed to drop stash',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setBusyIndex(null);
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-1.5 px-1 pb-2 shrink-0">
        <Input
          className="h-7 text-xs"
          placeholder="Stash message (optional)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <Button
          size="sm"
          className="h-7 text-xs shrink-0"
          onClick={handleCreate}
          disabled={creating}
        >
          {creating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
          Stash changes
        </Button>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : !stashes.length ? (
        <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
          No stashes
        </div>
      ) : (
        <ScrollArea className="flex-1 min-h-0">
          <div className="flex flex-col gap-1 pr-2">
            {stashes.map((s) => (
              <div key={s.ref} className="rounded-md border px-2.5 py-2 flex items-start gap-2">
                <Archive className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{s.message}</div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono">{s.ref}</span>
                    <span>·</span>
                    <span className="truncate">{s.authorName}</span>
                    <span>·</span>
                    <span className="shrink-0">{new Date(s.date).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 w-6 p-0"
                    title="View diff"
                    onClick={() => handleView(s.index)}
                  >
                    <Eye className="h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-[11px] px-1.5"
                    disabled={busyIndex === s.index}
                    title="Apply and drop"
                    onClick={() => handleApply(s.index, true)}
                  >
                    {busyIndex === s.index ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ArrowDownToLine className="h-3 w-3" />
                    )}
                    Pop
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 w-6 p-0 text-destructive"
                    title="Drop stash"
                    disabled={busyIndex === s.index}
                    onClick={() => handleDrop(s.index)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Stash diff</DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 min-h-0">
            {viewing && <DiffViewer patchText={viewing.patchText} />}
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewing(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
