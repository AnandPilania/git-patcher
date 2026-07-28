import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { FolderGit2, Plus, GitBranch, Settings, Search, Layers } from 'lucide-react';
import type { Project } from '@/types';

interface SidebarProps {
  projects: Project[];
  activeProjectId: string | null;
  onSelect: (id: string) => void;
  onAddProject: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  onOpenMultiRepo: () => void;
  loading: boolean;
}

export function Sidebar({
  projects,
  activeProjectId,
  onSelect,
  onAddProject,
  onOpenSettings,
  onOpenSearch,
  onOpenMultiRepo,
  loading,
}: SidebarProps) {
  return (
    <div className="flex flex-col h-full border-r bg-card/40 w-64 shrink-0">
      <div className="flex items-center gap-2 px-4 h-14 border-b shrink-0">
        <GitBranch className="h-4 w-4 text-primary" />
        <span className="font-semibold text-sm tracking-tight">Git Patcher</span>
      </div>

      <div className="flex flex-col gap-0.5 px-2 pt-2 shrink-0">
        <button
          onClick={onOpenSearch}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <Search className="h-3.5 w-3.5" />
          Search all patches
        </button>
        <button
          onClick={onOpenMultiRepo}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <Layers className="h-3.5 w-3.5" />
          Multi-repo patches
        </button>
      </div>

      <div className="px-3 pt-2 pb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          Projects
        </span>
        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={onAddProject}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      <ScrollArea className="flex-1 px-2">
        <div className="flex flex-col gap-0.5 pb-4">
          {loading && (
            <div className="text-xs text-muted-foreground px-2 py-4 text-center">Loading...</div>
          )}
          {!loading && projects.length === 0 && (
            <div className="text-xs text-muted-foreground px-2 py-4 text-center">
              No projects yet. Click + to register one.
            </div>
          )}
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              className={cn(
                'flex items-center gap-2 px-2 py-2 rounded-md text-sm text-left transition-colors',
                activeProjectId === p.id
                  ? 'bg-primary/15 text-foreground'
                  : 'hover:bg-accent text-muted-foreground hover:text-foreground'
              )}
            >
              <FolderGit2
                className={cn('h-3.5 w-3.5 shrink-0', activeProjectId === p.id && 'text-primary')}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{p.name}</div>
                <div className="truncate text-[10px] text-muted-foreground/70 font-mono">
                  {p.path}
                </div>
              </div>
            </button>
          ))}
        </div>
      </ScrollArea>

      <div className="border-t p-2 shrink-0">
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2 px-2 py-2 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </button>
      </div>
    </div>
  );
}
