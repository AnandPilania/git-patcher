import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  Layers,
  FolderGit2,
  PlayCircle,
  Trash2,
  FileDiff,
  Save,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import type {
  Project,
  MultiRepoPatchEntry,
  MultiRepoPatchPart,
  MultiRepoApplyResult,
} from '@/types';

interface MultiRepoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: Project[];
}

export function MultiRepoDialog({ open, onOpenChange, projects }: MultiRepoDialogProps) {
  const [tab, setTab] = useState<'create' | 'saved'>('saved');
  const [selectedProjects, setSelectedProjects] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [parts, setParts] = useState<MultiRepoPatchPart[]>([]);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [entries, setEntries] = useState<MultiRepoPatchEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [applyResults, setApplyResults] = useState<Record<string, MultiRepoApplyResult[]>>({});
  const { toast } = useToast();

  async function loadEntries() {
    setLoadingEntries(true);
    try {
      const { entries } = await api.listMultiRepoPatches();
      setEntries(entries);
    } catch (err) {
      toast({
        title: 'Failed to load multi-repo patches',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setLoadingEntries(false);
    }
  }

  useEffect(() => {
    if (open) loadEntries();
    // eslint-disable-next-line exhaustive-deps
  }, [open]);

  function toggleProject(id: string) {
    setSelectedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleGenerate() {
    if (selectedProjects.size < 2) return;
    setGenerating(true);
    setParts([]);
    try {
      const { parts } = await api.generateMultiRepoDiff(
        Array.from(selectedProjects).map((projectId) => ({ projectId, scope: 'all' as const }))
      );
      setParts(parts);
      const emptyProjects = parts.filter((p) => !p.stats || p.stats.length === 0);
      if (emptyProjects.length) {
        toast({
          title: 'Some projects have no changes',
          description: emptyProjects.map((p) => p.projectName).join(', '),
        });
      }
    } catch (err) {
      toast({
        title: 'Failed to generate multi-repo diff',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (!parts.length) return;
    setSaving(true);
    try {
      await api.saveMultiRepoPatch({ name: name.trim() || undefined, parts });
      toast({ title: 'Multi-repo patch saved', variant: 'success' });
      setParts([]);
      setName('');
      setSelectedProjects(new Set());
      setTab('saved');
      loadEntries();
    } catch (err) {
      toast({
        title: 'Failed to save multi-repo patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleApply(entry: MultiRepoPatchEntry) {
    setApplyingId(entry.id);
    try {
      const { results } = await api.applyMultiRepoPatch(entry.id);
      setApplyResults((prev) => ({ ...prev, [entry.id]: results }));
      const failed = results.filter((r) => !r.success);
      if (failed.length) {
        toast({
          title: 'Applied with some failures',
          description: `${failed.length} of ${results.length} project(s) failed to apply.`,
          variant: 'destructive',
        });
      } else {
        toast({ title: 'Applied to all projects', description: entry.name, variant: 'success' });
      }
    } catch (err) {
      toast({
        title: 'Failed to apply multi-repo patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setApplyingId(null);
    }
  }

  async function handleDelete(entry: MultiRepoPatchEntry) {
    try {
      await api.deleteMultiRepoPatch(entry.id);
      toast({ title: 'Deleted', description: entry.name });
      loadEntries();
    } catch (err) {
      toast({
        title: 'Failed to delete',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4" /> Multi-repo patches
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-1.5 shrink-0 border-b pb-2">
          <Button
            size="sm"
            variant={tab === 'saved' ? 'secondary' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab('saved')}
          >
            Saved ({entries.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'create' ? 'secondary' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab('create')}
          >
            Create new
          </Button>
        </div>

        {tab === 'create' ? (
          <div className="flex flex-col gap-3 flex-1 min-h-0">
            <p className="text-xs text-muted-foreground shrink-0">
              Select two or more registered projects to generate one combined diff spanning all of
              them, tracked as a single logical unit.
            </p>
            <div className="flex flex-col gap-1 max-h-40 overflow-auto shrink-0">
              {projects.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 text-sm rounded-md border px-3 py-2 cursor-pointer hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    checked={selectedProjects.has(p.id)}
                    onChange={() => toggleProject(p.id)}
                  />
                  <FolderGit2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{p.name}</span>
                </label>
              ))}
            </div>
            <Button
              size="sm"
              className="w-fit shrink-0"
              disabled={selectedProjects.size < 2 || generating}
              onClick={handleGenerate}
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDiff className="h-3.5 w-3.5" />
              )}
              Generate combined diff
            </Button>

            {parts.length > 0 && (
              <>
                <ScrollArea className="flex-1 min-h-0 border rounded-md">
                  <div className="flex flex-col gap-2 p-2">
                    {parts.map((part) => (
                      <div key={part.projectId} className="rounded-md border px-3 py-2">
                        <div className="flex items-center gap-2">
                          <FolderGit2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium truncate">{part.projectName}</span>
                          <Badge variant="outline" className="text-[10px] shrink-0 ml-auto">
                            {part.stats?.length || 0} file{part.stats?.length === 1 ? '' : 's'}
                          </Badge>
                        </div>
                        {part.stats && part.stats.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {part.stats.slice(0, 5).map((s) => (
                              <span
                                key={s.file}
                                className="text-[10px] font-mono text-muted-foreground truncate max-w-[160px]"
                              >
                                {s.file}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
                <div className="flex items-center gap-2 shrink-0">
                  <Input
                    className="h-8 text-xs"
                    placeholder="Name this multi-repo patch (optional)"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button size="sm" className="shrink-0" onClick={handleSave} disabled={saving}>
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <ScrollArea className="flex-1 min-h-0">
            {loadingEntries ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : !entries.length ? (
              <div className="text-sm text-muted-foreground text-center py-8">
                No multi-repo patches yet. Create one from the "Create new" tab.
              </div>
            ) : (
              <div className="flex flex-col gap-2 pr-2">
                {entries.map((entry) => (
                  <div key={entry.id} className="rounded-md border p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{entry.name}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {new Date(entry.createdAt).toLocaleString()} · {entry.parts.length}{' '}
                          project
                          {entry.parts.length === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {entry.parts.map((p) => {
                        const result = applyResults[entry.id]?.find(
                          (r) => r.projectId === p.projectId
                        );
                        return (
                          <Badge
                            key={p.projectId}
                            variant="outline"
                            className={cn(
                              'text-[10px] gap-1',
                              result?.success === true && 'text-[var(--diff-add-fg)]',
                              result?.success === false && 'text-destructive'
                            )}
                          >
                            {result?.success === true && <CheckCircle2 className="h-2.5 w-2.5" />}
                            {result?.success === false && <XCircle className="h-2.5 w-2.5" />}
                            {p.projectName}
                          </Badge>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 text-xs"
                        disabled={applyingId === entry.id}
                        onClick={() => handleApply(entry)}
                      >
                        {applyingId === entry.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <PlayCircle className="h-3 w-3" />
                        )}
                        Apply to all
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 ml-auto text-destructive"
                        onClick={() => handleDelete(entry)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
