import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Loader2, Search, FolderGit2, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import type { GlobalSearchResult } from '@/types';

interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectProject: (projectId: string) => void;
}

export function GlobalSearchDialog({
  open,
  onOpenChange,
  onSelectProject,
}: GlobalSearchDialogProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const { toast } = useToast();

  async function runSearch(q: string) {
    if (!q.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    try {
      const { results } = await api.searchAllPatches(q.trim());
      setResults(results);
      setSearched(true);
    } catch (err) {
      toast({
        title: 'Search failed',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    window.clearTimeout((handleQueryChange as unknown as { _t?: number })._t);
    (handleQueryChange as unknown as { _t?: number })._t = window.setTimeout(
      () => runSearch(value),
      250
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setQuery('');
          setResults([]);
          setSearched(false);
        }
      }}
    >
      <DialogContent className="max-w-lg max-h-[70vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Search all saved patches</DialogTitle>
        </DialogHeader>
        <div className="relative shrink-0">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            className="pl-8 h-8 text-sm"
            placeholder="Search by name, description, tag, or file path..."
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
          />
        </div>

        <ScrollArea className="flex-1 min-h-0">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          ) : searched && !results.length ? (
            <div className="text-sm text-muted-foreground text-center py-8">
              No patches match "{query}" across any registered project.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 pr-2">
              {results.map((r) => (
                <button
                  key={`${r.projectId}-${r.entry.id}`}
                  onClick={() => {
                    onSelectProject(r.projectId);
                    onOpenChange(false);
                  }}
                  className="text-left rounded-md border px-3 py-2 hover:bg-accent"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium truncate flex-1">{r.entry.name}</span>
                    <Badge variant="outline" className="text-[10px] shrink-0 gap-1">
                      <FolderGit2 className="h-2.5 w-2.5" /> {r.projectName}
                    </Badge>
                  </div>
                  {r.entry.description && (
                    <div className="text-xs text-muted-foreground mt-0.5 truncate">
                      {r.entry.description}
                    </div>
                  )}
                  {r.entry.tags && r.entry.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {r.entry.tags.map((t) => (
                        <Badge key={t} variant="secondary" className="text-[10px] gap-1">
                          <Tag className="h-2.5 w-2.5" />
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
