import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  GitMerge,
  ArrowLeftCircle,
  ArrowRightCircle,
  Save,
  CheckCircle2,
  History,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import type { ConflictDetails, StatusFile, BlameEntry } from '@/types';
import { cn } from '@/lib/utils';

interface ConflictResolverProps {
  projectId: string;
  conflictedFiles: StatusFile[];
  onResolved: () => void;
}

export function ConflictResolver({
  projectId,
  conflictedFiles,
  onResolved,
}: ConflictResolverProps) {
  const [activePath, setActivePath] = useState<string | null>(conflictedFiles[0]?.path ?? null);
  const [details, setDetails] = useState<ConflictDetails | null>(null);
  const [editedContent, setEditedContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [blame, setBlame] = useState<BlameEntry[] | null>(null);
  const [showBlame, setShowBlame] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!conflictedFiles.some((f) => f.path === activePath)) {
      setActivePath(conflictedFiles[0]?.path ?? null);
    }
  }, [conflictedFiles, activePath]);

  useEffect(() => {
    if (!activePath) {
      setDetails(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .getConflictDetails(projectId, activePath)
      .then(({ details }) => {
        if (cancelled) return;
        setDetails(details);
        setEditedContent(details.current ?? '');
      })
      .catch((err) => {
        if (cancelled) return;
        toast({
          title: 'Failed to load conflict',
          description: err instanceof Error ? err.message : String(err),
          variant: 'destructive',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line exhaustive-deps
  }, [projectId, activePath]);

  useEffect(() => {
    if (!activePath) {
      setBlame(null);
      return;
    }
    let cancelled = false;
    api
      .getBlame(projectId, activePath)
      .then(({ entries }) => {
        if (!cancelled) setBlame(entries);
      })
      .catch(() => {
        if (!cancelled) setBlame(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, activePath]);

  async function handleResolve(opts: { side?: 'ours' | 'theirs'; content?: string }) {
    if (!activePath) return;
    setResolving(true);
    try {
      await api.resolveConflict(projectId, { filePath: activePath, ...opts });
      toast({ title: 'Conflict resolved', description: activePath, variant: 'success' });
      onResolved();
    } catch (err) {
      toast({
        title: 'Failed to resolve conflict',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setResolving(false);
    }
  }

  if (!conflictedFiles.length) return null;

  return (
    <div className="flex h-full min-h-0">
      <div className="w-56 border-r flex flex-col shrink-0">
        <div className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider border-b">
          Conflicted files
        </div>
        <ScrollArea className="flex-1">
          <div className="flex flex-col p-2 gap-0.5">
            {conflictedFiles.map((f) => (
              <button
                key={f.path}
                onClick={() => setActivePath(f.path)}
                className={cn(
                  'text-left text-xs font-mono truncate px-2 py-1.5 rounded-md hover:bg-accent',
                  activePath === f.path && 'bg-accent'
                )}
              >
                {f.path}
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : !details ? (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
            Select a conflicted file
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-2 border-b shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <GitMerge className="h-3.5 w-3.5 text-destructive shrink-0" />
                <span className="text-sm font-mono truncate">{details.filePath}</span>
                <Badge variant="danger" className="text-[10px] shrink-0">
                  conflicted
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant={showBlame ? 'secondary' : 'outline'}
                  className="h-7 text-xs"
                  disabled={!blame}
                  onClick={() => setShowBlame((v) => !v)}
                  title="Show who last touched each line (git blame at HEAD)"
                >
                  <History className="h-3 w-3" /> Blame
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={resolving || details.ours === null}
                  onClick={() => handleResolve({ side: 'ours' })}
                >
                  <ArrowLeftCircle className="h-3 w-3" /> Take ours
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={resolving || details.theirs === null}
                  onClick={() => handleResolve({ side: 'theirs' })}
                >
                  <ArrowRightCircle className="h-3 w-3" /> Take theirs
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  disabled={resolving}
                  onClick={() => handleResolve({ content: editedContent })}
                >
                  {resolving ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  Save edited
                </Button>
              </div>
            </div>

            {showBlame && blame && (
              <div className="border-t shrink-0 flex flex-col" style={{ maxHeight: '22%' }}>
                <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/40 flex items-center gap-1 shrink-0">
                  <History className="h-3 w-3" /> Blame at HEAD (may not map 1:1 to either side
                  above, since this reflects the last committed version, not the in-progress merge)
                </div>
                <ScrollArea className="flex-1">
                  <table className="w-full text-[11px] font-mono">
                    <tbody>
                      {blame.map((b) => (
                        <tr key={b.line} className="border-b border-border/40">
                          <td className="px-2 py-0.5 text-muted-foreground/60 text-right w-10 select-none">
                            {b.line}
                          </td>
                          <td
                            className="px-2 py-0.5 text-muted-foreground w-20 truncate"
                            title={b.summary || ''}
                          >
                            {b.abbrevSha}
                          </td>
                          <td className="px-2 py-0.5 text-muted-foreground w-28 truncate">
                            {b.author}
                          </td>
                          <td className="px-2 py-0.5 whitespace-pre truncate">{b.content}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              </div>
            )}

            <div className="flex-1 min-h-0 grid grid-cols-2 divide-x">
              <div className="min-h-0 flex flex-col">
                <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/40 flex items-center gap-1">
                  <ArrowLeftCircle className="h-3 w-3" /> Ours
                </div>
                <ScrollArea className="flex-1">
                  <pre className="text-xs font-mono p-3 whitespace-pre-wrap">
                    {details.ours ?? '(no version on this side — file added/deleted elsewhere)'}
                  </pre>
                </ScrollArea>
              </div>
              <div className="min-h-0 flex flex-col">
                <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/40 flex items-center gap-1">
                  <ArrowRightCircle className="h-3 w-3" /> Theirs
                </div>
                <ScrollArea className="flex-1">
                  <pre className="text-xs font-mono p-3 whitespace-pre-wrap">
                    {details.theirs ?? '(no version on this side — file added/deleted elsewhere)'}
                  </pre>
                </ScrollArea>
              </div>
            </div>

            <div className="border-t shrink-0 flex flex-col min-h-0" style={{ height: '38%' }}>
              <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground border-b bg-muted/40 flex items-center gap-1 shrink-0">
                <CheckCircle2 className="h-3 w-3" /> Resolved content (edit freely, includes
                conflict markers until you clean them up)
              </div>
              <textarea
                className="flex-1 min-h-0 resize-none text-xs font-mono p-3 bg-background outline-none"
                value={editedContent}
                onChange={(e) => setEditedContent(e.target.value)}
                spellCheck={false}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
