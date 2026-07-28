import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Loader2, GitCommitHorizontal, ChevronDown, GitCompareArrows } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import type { CommitLogEntry } from '@/types';
import { cn } from '@/lib/utils';

interface CommitLogProps {
  projectId: string;
  onDiffCommits: (shaA: string, shaB: string) => void;
}

const PAGE_SIZE = 25;

export function CommitLog({ projectId, onDiffCommits }: CommitLogProps) {
  const [commits, setCommits] = useState<CommitLogEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const { toast } = useToast();

  const load = useCallback(
    async (skip: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const result = await api.getCommitLog(projectId, { skip, limit: PAGE_SIZE });
        setCommits((prev) => (append ? [...prev, ...result.commits] : result.commits));
        setHasMore(result.hasMore);
      } catch (err) {
        toast({
          title: 'Failed to load commit log',
          description: err instanceof Error ? err.message : String(err),
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    // eslint-disable-next-line exhaustive-deps
    [projectId]
  );

  useEffect(() => {
    setPicked([]);
    load(0, false);
  }, [projectId, load]);

  function handlePick(sha: string) {
    setPicked((prev) => {
      if (prev.includes(sha)) return prev.filter((s) => s !== sha);
      if (prev.length >= 2) return [prev[1], sha];
      return [...prev, sha];
    });
  }

  function handleDiffPicked() {
    if (picked.length !== 2) return;
    const indexOf = (sha: string) => commits.findIndex((c) => c.sha === sha);
    const [a, b] =
      indexOf(picked[0]) > indexOf(picked[1]) ? [picked[0], picked[1]] : [picked[1], picked[0]];
    onDiffCommits(a, b);
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-1 pb-2 shrink-0">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Commit history
        </span>
        {picked.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">{picked.length}/2 selected</span>
            <Button
              size="sm"
              variant="secondary"
              className="h-6 text-[11px] px-2"
              disabled={picked.length !== 2}
              onClick={handleDiffPicked}
            >
              <GitCompareArrows className="h-3 w-3" /> Diff
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : !commits.length ? (
        <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
          No commits yet
        </div>
      ) : (
        <ScrollArea className="flex-1 min-h-0">
          <div className="flex flex-col gap-0.5 pr-2">
            {commits.map((c) => {
              const isPicked = picked.includes(c.sha);
              return (
                <button
                  key={c.sha}
                  onClick={() => handlePick(c.sha)}
                  className={cn(
                    'text-left rounded-md px-2 py-1.5 hover:bg-accent flex items-start gap-2',
                    isPicked && 'bg-accent ring-1 ring-primary/40'
                  )}
                >
                  <GitCommitHorizontal className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium truncate">{c.subject}</span>
                      {c.refs.map((ref) => (
                        <Badge
                          key={ref}
                          variant="secondary"
                          className="text-[9px] shrink-0 px-1 py-0"
                        >
                          {ref}
                        </Badge>
                      ))}
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono">{c.abbrevSha}</span>
                      <span>·</span>
                      <span className="truncate">{c.authorName}</span>
                      <span>·</span>
                      <span className="shrink-0">{new Date(c.date).toLocaleDateString()}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {hasMore && (
            <div className="flex justify-center py-2">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={loadingMore}
                onClick={() => load(commits.length, true)}
              >
                {loadingMore ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                Load more
              </Button>
            </div>
          )}
        </ScrollArea>
      )}
    </div>
  );
}
