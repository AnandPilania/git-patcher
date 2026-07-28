import { useCallback, useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FileSelector } from '@/components/FileSelector';
import { DiffViewer } from '@/components/DiffViewer';
import { SavedPatches } from '@/components/SavedPatches';
import { ConflictResolver } from '@/components/ConflictResolver';
import { StatsDashboard } from '@/components/StatsDashboard';
import { ShortcutsHelp } from '@/components/ShortcutsHelp';
import { CommitLog } from '@/components/CommitLog';
import { StashPanel } from '@/components/StashPanel';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Loader2,
  RefreshCw,
  FileDown,
  Save,
  PlayCircle,
  ShieldCheck,
  Trash2,
  MoreVertical,
  GitMerge,
  GitCommitHorizontal,
  Scissors,
  BarChart3,
  AlertTriangle,
  Keyboard,
  History,
  Archive,
  PinOff,
  Webhook,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import type { Settings } from '@/hooks/useSettings';
import type { Project, ProjectStatus, PatchEntry, DiffScope, PreflightResult } from '@/types';
import { parseUnifiedDiff, buildPatchFromSelection } from '@/lib/diffParser';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface WorkspaceProps {
  project: Project;
  projects: Project[];
  settings: Settings;
  onProjectRemoved: () => void;
}

export function Workspace({ project, projects, settings, onProjectRemoved }: WorkspaceProps) {
  const [status, setStatus] = useState<ProjectStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [patchText, setPatchText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [savedPatches, setSavedPatches] = useState<PatchEntry[]>([]);
  const [applyingSavedId, setApplyingSavedId] = useState<string | null>(null);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [patchName, setPatchName] = useState('');
  const [patchDescription, setPatchDescription] = useState('');
  const [patchTags, setPatchTags] = useState('');
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [baseRef, setBaseRef] = useState('');
  const [hunkMode, setHunkMode] = useState(false);
  const [selectedHunkIds, setSelectedHunkIds] = useState<Set<string>>(new Set());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [preflightResults, setPreflightResults] = useState<PreflightResult[] | null>(null);
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightConfirmOpen, setPreflightConfirmOpen] = useState(false);
  const [staging, setStaging] = useState(false);
  const [amendDialogOpen, setAmendDialogOpen] = useState(false);
  const [amendMessage, setAmendMessage] = useState('');
  const [amending, setAmending] = useState(false);
  const [commitDiff, setCommitDiff] = useState<{
    shaA: string;
    shaB: string;
    patchText: string;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<string>('preview');
  const [webhookDialogOpen, setWebhookDialogOpen] = useState(false);
  const [webhookDraft, setWebhookDraft] = useState('');
  const [webhookSaving, setWebhookSaving] = useState(false);
  const { toast } = useToast();

  const conflictedFiles = useMemo(
    () => (status?.files || []).filter((f) => f.isConflicted),
    [status]
  );

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const { status } = await api.getProjectStatus(project.id);
      setStatus(status);
      setSelected(new Set(status.files.map((f) => f.path)));

      const hasInitialConflicts = status.files.some((f) => f.isConflicted);
      if (hasInitialConflicts) {
        setActiveTab('conflicts');
      }
    } catch (err) {
      toast({
        title: 'Failed to load status',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setStatusLoading(false);
    }
    // eslint-disable-next-line exhaustive-deps
  }, [project.id]);

  const loadSavedPatches = useCallback(async () => {
    try {
      const { patches } = await api.listSavedPatches(project.id);
      setSavedPatches(patches);
    } catch {
      // non-fatal
    }
  }, [project.id]);

  useEffect(() => {
    setPatchText('');
    setBaseRef('');
    setHunkMode(false);
    setSelectedHunkIds(new Set());
    loadStatus();
    loadSavedPatches();
  }, [project.id, loadStatus, loadSavedPatches]);

  useKeyboardShortcuts({
    onGenerate: () => {
      if (!generating && selected.size) handleGenerate();
    },
    onApply: () => {
      if (effectivePatchText.trim() && !applying) handleApplyGenerated(false);
    },
    onSave: () => {
      if (effectivePatchText.trim() && !(hunkMode && !selectedHunkIds.size))
        setSaveDialogOpen(true);
    },
    onShowHelp: () => setShortcutsOpen(true),
  });

  function toggleFile(path: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(status?.files.map((f) => f.path)) : new Set());
  }

  const effectivePatchText = useMemo(() => {
    if (!hunkMode || !patchText.trim()) return patchText;
    const files = parseUnifiedDiff(patchText);
    return buildPatchFromSelection(files, selectedHunkIds);
  }, [hunkMode, patchText, selectedHunkIds]);

  async function handleGenerate() {
    if (!status?.files.length) return;
    setGenerating(true);
    try {
      const allSelected = selected.size === status.files.length;
      const scope: DiffScope = allSelected ? 'all' : 'files';
      const filePaths = allSelected ? [] : Array.from(selected);

      const { patchText } = await api.generateDiff(project.id, {
        scope,
        filePaths,
        base: baseRef.trim() || undefined,
      });
      setPatchText(patchText);
      setSelectedHunkIds(new Set());
      setActiveTab('preview');

      if (!patchText.trim()) {
        toast({ title: 'No differences', description: 'Selected files have no changes.' });
      } else {
        checkLineEndingsAdvisory(patchText);
      }
    } catch (err) {
      toast({
        title: 'Failed to generate diff',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function checkLineEndingsAdvisory(text: string) {
    try {
      const { warnings } = await api.checkLineEndings(project.id, text);
      if (!warnings.length) return;
      const files = [...new Set(warnings.map((w) => w.filePath))].slice(0, 3).join(', ');
      toast({
        title: 'Possible line-ending churn',
        description: `${warnings.length === 1 ? '1 file' : `${warnings.length} files`} may introduce CRLF/LF churn: ${files}${warnings.length > 3 ? '…' : ''}`,
      });
    } catch {
      // Advisory only -- silently skip if the check itself fails.
    }
  }

  async function handleSavePatch() {
    if (!effectivePatchText.trim()) return;
    try {
      const allSelected = status && selected.size === status.files.length && !hunkMode;
      const scope: DiffScope = allSelected ? 'all' : 'files';
      const filePaths = allSelected ? [] : Array.from(selected);
      const tags = patchTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const { saved } = hunkMode
        ? await api.saveRawPatch(project.id, {
            scope,
            filePaths,
            patchText: effectivePatchText,
            name: patchName.trim() || undefined,
            description: patchDescription.trim() || undefined,
            tags,
          })
        : await api.generateDiff(project.id, {
            scope,
            filePaths,
            base: baseRef.trim() || undefined,
            save: true,
            name: patchName.trim() || undefined,
            description: patchDescription.trim() || undefined,
            tags,
          });

      toast({ title: 'Patch saved', description: saved?.name, variant: 'success' });
      setSaveDialogOpen(false);
      setPatchName('');
      setPatchDescription('');
      setPatchTags('');
      loadSavedPatches();
    } catch (err) {
      toast({
        title: 'Failed to save patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  function handleDownload() {
    const blob = new Blob([effectivePatchText], { type: 'text/x-diff' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '-')}-${Date.now()}.patch`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleApplyGenerated(check: boolean) {
    if (!effectivePatchText.trim()) return;

    if (!check) {
      const proceed = await runPreflightGate(effectivePatchText);
      if (!proceed) return;
    }

    setApplying(true);
    try {
      const { result } = await api.applyPatch(project.id, { patchText: effectivePatchText, check });
      if (result.success) {
        toast({
          title: check ? 'Patch applies cleanly' : 'Patch applied',
          description: result.message,
          variant: 'success',
        });
        if (!check) {
          loadStatus();
        }
      } else {
        toast({ title: 'Apply failed', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to apply patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setApplying(false);
    }
  }

  async function runPreflightGate(text: string): Promise<boolean> {
    setPreflightChecking(true);
    try {
      const { results } = await api.preflightCheck(project.id, text);
      const problems = results.filter((r) => r.status !== 'clean');
      if (problems.length === 0) return true;
      setPreflightResults(results);
      setPreflightConfirmOpen(true);
      return false;
    } catch {
      return true;
    } finally {
      setPreflightChecking(false);
    }
  }

  async function handleProceedAfterPreflight() {
    setPreflightConfirmOpen(false);
    setApplying(true);
    try {
      const { result } = await api.applyPatch(project.id, {
        patchText: effectivePatchText,
        check: false,
      });
      if (result.success) {
        toast({ title: 'Patch applied', description: result.message, variant: 'success' });
        loadStatus();
      } else {
        toast({ title: 'Apply failed', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to apply patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setApplying(false);
    }
  }

  async function handleStageHunks() {
    if (!effectivePatchText.trim()) return;
    setStaging(true);
    try {
      const { result } = await api.stageHunks(project.id, effectivePatchText);
      if (result.success) {
        toast({
          title: 'Staged',
          description: 'Selected changes staged to the index.',
          variant: 'success',
        });
        loadStatus();
      } else {
        toast({ title: 'Failed to stage', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to stage',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setStaging(false);
    }
  }

  async function handleUnstageHunks() {
    if (!effectivePatchText.trim()) return;
    setStaging(true);
    try {
      const { result } = await api.unstageHunks(project.id, effectivePatchText);
      if (result.success) {
        toast({
          title: 'Unstaged',
          description: 'Selected changes removed from the index.',
          variant: 'success',
        });
        loadStatus();
      } else {
        toast({ title: 'Failed to unstage', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to unstage',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setStaging(false);
    }
  }

  async function handleAmend() {
    if (!effectivePatchText.trim()) return;
    setAmending(true);
    try {
      const { result } = await api.amendCommit(project.id, effectivePatchText, {
        message: amendMessage.trim() || undefined,
      });
      if (result.success) {
        toast({
          title: 'Amended into last commit',
          description: result.message,
          variant: 'success',
        });
        setAmendDialogOpen(false);
        setAmendMessage('');
        loadStatus();
      } else {
        toast({ title: 'Amend failed', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to amend',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setAmending(false);
    }
  }

  async function handleSaveWebhook() {
    setWebhookSaving(true);
    try {
      await api.setWebhookUrl(project.id, webhookDraft.trim() || null);
      toast({
        title: webhookDraft.trim() ? 'Webhook saved' : 'Webhook cleared',
        variant: 'success',
      });
      setWebhookDialogOpen(false);
    } catch (err) {
      toast({
        title: 'Failed to save webhook',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setWebhookSaving(false);
    }
  }

  async function handleDiffCommits(shaA: string, shaB: string) {
    try {
      const { patchText } = await api.diffBetweenCommits(project.id, shaA, shaB);
      setCommitDiff({ shaA, shaB, patchText });
    } catch (err) {
      toast({
        title: 'Failed to diff commits',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleApplySaved(patch: PatchEntry, reverse: boolean) {
    setApplyingSavedId(patch.id);
    try {
      const { result, dependencyWarning } = await api.applySavedPatch(project.id, patch.id, {
        reverse,
      });
      if (result.success) {
        toast({
          title: reverse ? 'Patch reverted' : 'Patch applied',
          description: patch.name,
          variant: 'success',
        });
        if (dependencyWarning && !dependencyWarning.satisfied) {
          const names = dependencyWarning.unapplied.map((d) => d.name).join(', ');
          toast({
            title: 'Applied despite unmet dependencies',
            description: names
              ? `Not yet applied: ${names}`
              : 'Some declared dependencies are missing.',
          });
        }
        loadStatus();
        loadSavedPatches();
      } else {
        toast({ title: 'Apply failed', description: result.message, variant: 'destructive' });
      }
    } catch (err) {
      toast({
        title: 'Failed to apply patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setApplyingSavedId(null);
    }
  }

  async function handleViewSaved(patch: PatchEntry) {
    try {
      const { patchText } = await api.getSavedPatch(project.id, patch.id);
      setPatchText(patchText);
      setHunkMode(false);
      setSelectedHunkIds(new Set());
      setActiveTab('preview');
    } catch (err) {
      toast({
        title: 'Failed to load patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleDeleteSaved(patch: PatchEntry) {
    try {
      await api.deleteSavedPatch(project.id, patch.id);
      toast({ title: 'Patch deleted', description: patch.name });
      loadSavedPatches();
    } catch (err) {
      toast({
        title: 'Failed to delete patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleUpdatePatchMeta(
    patch: PatchEntry,
    meta: { name: string; description: string; tags: string[]; dependsOn?: string[] }
  ) {
    try {
      await api.updateSavedPatchMeta(project.id, patch.id, meta);
      toast({ title: 'Patch updated', description: meta.name, variant: 'success' });
      loadSavedPatches();
    } catch (err) {
      toast({
        title: 'Failed to update patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleCopyToProject(patch: PatchEntry, targetProjectId: string) {
    try {
      await api.copyPatchToProject(project.id, patch.id, targetProjectId);
      const target = projects.find((p) => p.id === targetProjectId);
      toast({
        title: 'Patch copied',
        description: target ? `Copied to ${target.name}` : 'Copied to project',
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to copy patch',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleRemoveProject() {
    try {
      await api.removeProject(project.id);
      toast({ title: 'Project removed', description: project.name });
      onProjectRemoved();
    } catch (err) {
      toast({
        title: 'Failed to remove project',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setRemoveConfirmOpen(false);
    }
  }

  const hasConflicts = conflictedFiles.length > 0;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-6 h-14 border-b shrink-0">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold truncate">{project.name}</h1>
          <p className="text-[11px] text-muted-foreground font-mono truncate">{project.path}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasConflicts && (
            <span className="flex items-center gap-1 text-xs text-destructive font-medium px-2 py-1 rounded bg-destructive/10">
              <GitMerge className="h-3 w-3" /> {conflictedFiles.length} conflicted
            </span>
          )}
          {status?.current && (
            <span className="text-xs text-muted-foreground font-mono px-2 py-1 rounded bg-muted">
              {status.current}
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={loadStatus}
            title="Refresh status"
          >
            {statusLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => {
              setWebhookDraft(project.webhookUrl || '');
              setWebhookDialogOpen(true);
            }}
            title="Project settings"
          >
            <Webhook className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            onClick={() => setRemoveConfirmOpen(true)}
            title="Remove project"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-[280px_1fr] gap-0">
        <div className="border-r p-3 flex flex-col min-h-0">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-1 pb-2 shrink-0">
            Changed files
          </span>
          <div className="flex-1 min-h-0">
            {statusLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <FileSelector
                files={status?.files || []}
                selected={selected}
                onToggle={toggleFile}
                onToggleAll={toggleAll}
              />
            )}
          </div>
          <Separator className="my-3 shrink-0" />
          <div className="flex flex-col gap-1.5 mb-2 shrink-0">
            <Label htmlFor="base-ref" className="text-[11px] text-muted-foreground">
              Compare against (optional)
            </Label>
            <Input
              id="base-ref"
              className="h-7 text-xs font-mono"
              placeholder="HEAD (default) — branch, tag, or commit"
              value={baseRef}
              onChange={(e) => setBaseRef(e.target.value)}
            />
          </div>
          <Button
            className="w-full shrink-0"
            size="sm"
            onClick={handleGenerate}
            disabled={generating || !selected.size}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            Generate patch
          </Button>
        </div>

        <div className="min-h-0 flex flex-col">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex-1 min-h-0 flex flex-col"
          >
            <div className="flex items-center justify-between px-4 pt-3">
              <TabsList>
                <TabsTrigger value="preview">Preview</TabsTrigger>
                <TabsTrigger value="commits">
                  <History className="h-3 w-3 mr-2" /> Commits
                </TabsTrigger>
                <TabsTrigger value="stash">
                  <Archive className="h-3 w-3 mr-2" /> Stash
                </TabsTrigger>
                <TabsTrigger value="history">Saved patches ({savedPatches.length})</TabsTrigger>
                <TabsTrigger value="stats">
                  <BarChart3 className="h-3 w-3 mr-2" /> Stats
                </TabsTrigger>
                {hasConflicts && (
                  <TabsTrigger
                    value="conflicts"
                    className="text-destructive data-[state=active]:text-destructive"
                  >
                    Conflicts ({conflictedFiles.length})
                  </TabsTrigger>
                )}
              </TabsList>

              {patchText.trim() && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                      <MoreVertical className="h-4 w-4" />
                      <span className="sr-only">Open actions menu</span>
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => {
                        setHunkMode((v) => !v);
                        setSelectedHunkIds(new Set());
                      }}
                    >
                      <Scissors className="mr-2 h-4 w-4" />
                      {hunkMode ? 'Exit hunk mode' : 'Select hunks'}
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleApplyGenerated(true)}
                      disabled={applying || (hunkMode && !selectedHunkIds.size)}
                    >
                      <ShieldCheck className="mr-2 h-4 w-4" />
                      Check
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => handleApplyGenerated(false)}
                      disabled={
                        applying || preflightChecking || (hunkMode && !selectedHunkIds.size)
                      }
                    >
                      {applying || preflightChecking ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <PlayCircle className="mr-2 h-4 w-4" />
                      )}
                      Apply
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={handleDownload}>
                      <FileDown className="mr-2 h-4 w-4" />
                      Download
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => setSaveDialogOpen(true)}
                      disabled={hunkMode && !selectedHunkIds.size}
                    >
                      <Save className="mr-2 h-4 w-4" />
                      Save
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={handleStageHunks}
                      disabled={staging || (hunkMode && !selectedHunkIds.size)}
                    >
                      {staging ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <PinOff className="mr-2 h-4 w-4" />
                      )}
                      Stage
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={handleUnstageHunks}
                      disabled={staging || (hunkMode && !selectedHunkIds.size)}
                    >
                      <span className="ml-6">Unstage</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => setAmendDialogOpen(true)}
                      disabled={hunkMode && !selectedHunkIds.size}
                    >
                      <GitCommitHorizontal className="mr-2 h-4 w-4" />
                      Amend
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <TabsContent value="commits" className="flex-1 min-h-0 px-4 pb-4 mt-2">
              <Card className="h-full p-3">
                <CommitLog projectId={project.id} onDiffCommits={handleDiffCommits} />
              </Card>
            </TabsContent>

            <TabsContent value="stash" className="flex-1 min-h-0 px-4 pb-4 mt-2">
              <Card className="h-full p-3">
                <StashPanel projectId={project.id} onChanged={loadStatus} />
              </Card>
            </TabsContent>

            <TabsContent value="preview" className="flex-1 min-h-0 px-4 pb-4 mt-2">
              <Card className="h-full p-3">
                <ScrollArea className="h-full">
                  {patchText.trim() ? (
                    <DiffViewer
                      patchText={patchText}
                      selectedHunkIds={hunkMode ? selectedHunkIds : undefined}
                      onHunkSelectionChange={hunkMode ? setSelectedHunkIds : undefined}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full text-sm text-muted-foreground py-16">
                      Select files and click "Generate patch" to preview a diff.
                    </div>
                  )}
                </ScrollArea>
              </Card>
            </TabsContent>

            <TabsContent value="history" className="flex-1 min-h-0 px-4 pb-4 mt-2">
              <Card className="h-full p-3">
                <SavedPatches
                  patches={savedPatches}
                  projects={projects}
                  currentProjectId={project.id}
                  settings={settings}
                  onView={handleViewSaved}
                  onApply={handleApplySaved}
                  onDelete={handleDeleteSaved}
                  onUpdateMeta={handleUpdatePatchMeta}
                  onCopyToProject={handleCopyToProject}
                  onBundleImported={loadSavedPatches}
                  applyingId={applyingSavedId}
                />
              </Card>
            </TabsContent>

            <TabsContent value="stats" className="flex-1 min-h-0 px-4 pb-4 mt-2">
              <Card className="h-full p-4 overflow-auto">
                <StatsDashboard patches={savedPatches} />
              </Card>
            </TabsContent>

            {hasConflicts && (
              <TabsContent value="conflicts" className="flex-1 min-h-0 px-4 pb-4 mt-2">
                <Card className="h-full p-0 overflow-hidden">
                  <ConflictResolver
                    projectId={project.id}
                    conflictedFiles={conflictedFiles}
                    onResolved={loadStatus}
                  />
                </Card>
              </TabsContent>
            )}
          </Tabs>
        </div>
      </div>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Save patch</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="save-name">Name</Label>
              <Input
                id="save-name"
                placeholder="Patch name (optional)"
                value={patchName}
                onChange={(e) => setPatchName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="save-description">Description</Label>
              <Input
                id="save-description"
                placeholder="What does this patch do? (optional)"
                value={patchDescription}
                onChange={(e) => setPatchDescription(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="save-tags">Tags</Label>
              <Input
                id="save-tags"
                placeholder="comma, separated, tags (optional)"
                value={patchTags}
                onChange={(e) => setPatchTags(e.target.value)}
              />
            </div>
            {hunkMode && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <GitCommitHorizontal className="h-3 w-3" /> Saving only the {selectedHunkIds.size}{' '}
                selected hunk
                {selectedHunkIds.size === 1 ? '' : 's'}.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSavePatch}>
              <Save className="h-3.5 w-3.5" /> Save patch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removeConfirmOpen} onOpenChange={setRemoveConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove project?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This unregisters <strong>{project.name}</strong> and deletes its isolated patch history.
            The actual repository on disk is not affected.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRemoveProject}>
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShortcutsHelp open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      <Dialog open={preflightConfirmOpen} onOpenChange={setPreflightConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" /> Some files may not apply
              cleanly
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5 max-h-64 overflow-auto">
            {(preflightResults || [])
              .filter((r) => r.status !== 'clean')
              .map((r) => (
                <div key={r.filePath} className="rounded-md border px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono truncate">{r.filePath}</span>
                    <span
                      className={
                        r.status === 'conflict'
                          ? 'text-destructive font-medium'
                          : r.status === 'missing'
                            ? 'text-destructive font-medium'
                            : 'text-[var(--diff-hunk-fg)] font-medium'
                      }
                    >
                      {r.status}
                    </span>
                  </div>
                  {r.detail && (
                    <div className="text-muted-foreground mt-1 font-mono whitespace-pre-wrap">
                      {r.detail.slice(0, 200)}
                    </div>
                  )}
                </div>
              ))}
          </div>
          <p className="text-xs text-muted-foreground">
            You can still try applying — git may resolve some of this automatically with a 3-way
            merge — but review the files above first.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreflightConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleProceedAfterPreflight} disabled={applying}>
              {applying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlayCircle className="h-3.5 w-3.5" />
              )}
              Apply anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={webhookDialogOpen} onOpenChange={setWebhookDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Webhook className="h-4 w-4" /> Webhook notifications
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            A POST request is sent to this URL whenever a patch is applied to this project. Leave
            blank to disable. A failed or unreachable webhook never blocks an apply.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="webhook-url">Webhook URL</Label>
            <Input
              id="webhook-url"
              placeholder="https://hooks.example.com/..."
              value={webhookDraft}
              onChange={(e) => setWebhookDraft(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWebhookDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveWebhook} disabled={webhookSaving}>
              {webhookSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Webhook className="h-3.5 w-3.5" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={amendDialogOpen} onOpenChange={setAmendDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Amend into last commit</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            This applies the selected changes to the index and folds them into HEAD instead of
            leaving them uncommitted. Leave the message blank to keep the existing commit message.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="amend-message">Commit message (optional)</Label>
            <Input
              id="amend-message"
              placeholder="Leave blank to keep the existing message"
              value={amendMessage}
              onChange={(e) => setAmendMessage(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAmendDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAmend} disabled={amending}>
              {amending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <GitCommitHorizontal className="h-3.5 w-3.5" />
              )}
              Amend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!commitDiff} onOpenChange={(open) => !open && setCommitDiff(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm">
              {commitDiff && `${commitDiff.shaA.slice(0, 7)} → ${commitDiff.shaB.slice(0, 7)}`}
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 min-h-0">
            {commitDiff && <DiffViewer patchText={commitDiff.patchText} />}
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCommitDiff(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
