import { useEffect, useState } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { Workspace } from '@/components/Workspace';
import { AddProjectDialog } from '@/components/AddProjectDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { GlobalSearchDialog } from '@/components/GlobalSearchDialog';
import { MultiRepoDialog } from '@/components/MultiRepoDialog';
import { ToastProvider } from '@/components/ui/toast';
import { useProjects } from '@/hooks/useProjects';
import { useSettings } from '@/hooks/useSettings';
import { GitBranch, FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';

function AppInner() {
  const { projects, loading, refresh } = useProjects();
  const { settings, update: updateSettings } = useSettings();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [multiRepoOpen, setMultiRepoOpen] = useState(false);

  const activeProject = projects.find((p) => p.id === activeId) || null;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  function handleRegistered() {
    refresh();
  }

  function handleProjectRemoved() {
    setActiveId(null);
    refresh();
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <Sidebar
        projects={projects}
        activeProjectId={activeId}
        onSelect={setActiveId}
        onAddProject={() => setAddOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenMultiRepo={() => setMultiRepoOpen(true)}
        loading={loading}
      />

      <div className="flex-1 min-w-0">
        {activeProject ? (
          <Workspace
            project={activeProject}
            projects={projects}
            settings={settings}
            onProjectRemoved={handleProjectRemoved}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-6">
            <div className="rounded-full bg-muted p-4">
              <GitBranch className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">No project selected</h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Register a git repository to start generating and applying isolated diff patches.
              </p>
            </div>
            <Button onClick={() => setAddOpen(true)}>
              <FolderPlus className="h-4 w-4" /> Add project
            </Button>
          </div>
        )}
      </div>

      <AddProjectDialog open={addOpen} onOpenChange={setAddOpen} onRegistered={handleRegistered} />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        onUpdate={updateSettings}
      />
      <GlobalSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelectProject={(id) => setActiveId(id)}
      />
      <MultiRepoDialog open={multiRepoOpen} onOpenChange={setMultiRepoOpen} projects={projects} />
    </div>
  );
}

function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}

export default App;
