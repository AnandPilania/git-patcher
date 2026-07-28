import { useEffect, useMemo, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Trash2,
  Eye,
  PlayCircle,
  RotateCcw,
  CheckCircle2,
  Search,
  Pencil,
  Copy,
  Tag,
  PackageCheck,
  Upload,
  Share2,
  Loader2,
  GitCompareArrows,
  Link2,
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  KeySquare,
} from 'lucide-react';
import type {
  BaseCompatibility,
  PatchEntry,
  Project,
  DependencyStatus,
  VerifiedSignature,
} from '@/types';
import type { Settings } from '@/hooks/useSettings';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/toast';

interface SavedPatchesProps {
  patches: PatchEntry[];
  projects: Project[];
  currentProjectId: string;
  settings: Settings;
  onView: (patch: PatchEntry) => void;
  onApply: (patch: PatchEntry, reverse: boolean) => void;
  onDelete: (patch: PatchEntry) => void;
  onUpdateMeta: (
    patch: PatchEntry,
    meta: { name: string; description: string; tags: string[]; dependsOn?: string[] }
  ) => void;
  onCopyToProject: (patch: PatchEntry, targetProjectId: string) => void;
  onBundleImported: () => void;
  applyingId: string | null;
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const COMPAT_LABEL: Record<BaseCompatibility['status'], { text: string; tone: string }> = {
  same: { text: 'base unchanged', tone: 'text-[var(--diff-add-fg)]' },
  descendant: { text: 'base is behind HEAD', tone: 'text-muted-foreground' },
  ancestor: { text: 'base is ahead of HEAD', tone: 'text-[var(--diff-hunk-fg)]' },
  diverged: { text: 'base has diverged', tone: 'text-destructive' },
  unknown: { text: 'base unknown', tone: 'text-muted-foreground' },
};

export function SavedPatches({
  patches,
  projects,
  currentProjectId,
  settings,
  onView,
  onApply,
  onDelete,
  onUpdateMeta,
  onCopyToProject,
  onBundleImported,
  applyingId,
}: SavedPatchesProps) {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<PatchEntry | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState('');
  const [copyTarget, setCopyTarget] = useState<PatchEntry | null>(null);
  const [gistTarget, setGistTarget] = useState<PatchEntry | null>(null);
  const [gistPublic, setGistPublic] = useState(false);
  const [gistBusy, setGistBusy] = useState(false);
  const [compat, setCompat] = useState<Record<string, BaseCompatibility>>({});
  const [depStatus, setDepStatus] = useState<Record<string, DependencyStatus>>({});
  const [importBusy, setImportBusy] = useState(false);
  const [depEditing, setDepEditing] = useState<PatchEntry | null>(null);
  const [depSelection, setDepSelection] = useState<Set<string>>(new Set());
  const [compareTarget, setCompareTarget] = useState<PatchEntry | null>(null);
  const [compareWith, setCompareWith] = useState<string>('');
  const [compareResult, setCompareResult] = useState<{
    labelA: string;
    labelB: string;
    diffText: string;
  } | null>(null);
  const [suggestBusy, setSuggestBusy] = useState<string | null>(null);
  const [gpgAvailable, setGpgAvailable] = useState(false);
  const [signOnExport, setSignOnExport] = useState(false);
  const [lastImportSignature, setLastImportSignature] = useState<VerifiedSignature | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    api
      .isGpgAvailable()
      .then(({ available }) => setGpgAvailable(available))
      .catch(() => setGpgAvailable(false));
  }, []);

  const otherProjects = projects.filter((p) => p.id !== currentProjectId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patches;
    return patches.filter((p) => {
      const haystack = [p.name, p.description || '', ...(p.tags || []), ...p.filePaths]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [patches, query]);

  function openEdit(p: PatchEntry) {
    setEditing(p);
    setEditName(p.name);
    setEditDescription(p.description || '');
    setEditTags((p.tags || []).join(', '));
  }

  function saveEdit() {
    if (!editing) return;
    onUpdateMeta(editing, {
      name: editName.trim() || editing.name,
      description: editDescription.trim(),
      tags: editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setEditing(null);
  }

  async function checkCompat(p: PatchEntry) {
    if (compat[p.id]) return; // already checked this session
    try {
      const { compatibility } = await api.getBaseCompatibility(currentProjectId, p.id);
      setCompat((prev) => ({ ...prev, [p.id]: compatibility }));
    } catch {
      // non-fatal — just skip showing a badge
    }
  }

  async function checkDependencies(p: PatchEntry) {
    if (!p.dependsOn?.length || depStatus[p.id]) return;
    try {
      const { status } = await api.getPatchDependencies(currentProjectId, p.id);
      setDepStatus((prev) => ({ ...prev, [p.id]: status }));
    } catch {
      // non-fatal — just skip showing a warning
    }
  }

  function openDependencyEditor(p: PatchEntry) {
    setDepEditing(p);
    setDepSelection(new Set(p.dependsOn || []));
  }

  function saveDependencies() {
    if (!depEditing) return;
    onUpdateMeta(depEditing, {
      name: depEditing.name,
      description: depEditing.description || '',
      tags: depEditing.tags || [],
      dependsOn: Array.from(depSelection),
    });
    setDepEditing(null);
  }

  async function handleCompare() {
    if (!compareTarget || !compareWith) return;
    try {
      const result = await api.diffTwoSavedPatches(currentProjectId, compareTarget.id, compareWith);
      setCompareResult(result);
    } catch (err) {
      toast({
        title: 'Failed to compare patches',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleSuggestMessage(p: PatchEntry) {
    setSuggestBusy(p.id);
    try {
      const { suggestion } = await api.suggestCommitMessage(currentProjectId, { patchId: p.id });
      await navigator.clipboard.writeText(suggestion.subject).catch(() => {});
      toast({
        title: 'Suggested commit message',
        description: suggestion.subject,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to suggest message',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setSuggestBusy(null);
    }
  }

  async function handleExportBundle(p: PatchEntry) {
    try {
      const { bundle } = await api.exportBundle(currentProjectId, p.id, {
        sign: signOnExport && gpgAvailable,
      });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${p.name.replace(/\s+/g, '-')}.bundle.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast({
        title: 'Failed to export bundle',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  }

  async function handleImportBundle(file: File) {
    setImportBusy(true);
    setLastImportSignature(null);
    try {
      const text = await file.text();
      const bundle = JSON.parse(text);
      const { verifiedSignature } = await api.importBundle(currentProjectId, bundle);
      setLastImportSignature(verifiedSignature);
      if (verifiedSignature) {
        toast({
          title: verifiedSignature.valid
            ? 'Bundle imported — signature verified'
            : 'Bundle imported — signature invalid',
          description: verifiedSignature.valid
            ? `Signed by ${verifiedSignature.signerUid || verifiedSignature.signerKeyId}`
            : "The bundle's signature could not be verified against your keyring.",
          variant: verifiedSignature.valid ? 'success' : 'destructive',
        });
      } else {
        toast({ title: 'Bundle imported', description: bundle?.patch?.name, variant: 'success' });
      }
      onBundleImported();
    } catch (err) {
      toast({
        title: 'Failed to import bundle',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setImportBusy(false);
    }
  }

  async function handleCreateGist() {
    if (!gistTarget) return;
    if (!settings.githubToken.trim()) {
      toast({
        title: 'No GitHub token set',
        description: 'Add a personal access token with the "gist" scope in Settings first.',
        variant: 'destructive',
      });
      return;
    }
    setGistBusy(true);
    try {
      const { url } = await api.createGist(currentProjectId, gistTarget.id, {
        token: settings.githubToken,
        public: gistPublic,
      });
      await navigator.clipboard.writeText(url).catch(() => {});
      toast({ title: 'Gist created', description: url, variant: 'success' });
      setGistTarget(null);
    } catch (err) {
      toast({
        title: 'Failed to create gist',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    } finally {
      setGistBusy(false);
    }
  }

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, description, tag, or file..."
            className="pl-8 h-8 text-xs"
          />
        </div>
        {gpgAvailable && (
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground whitespace-nowrap px-1">
            <input
              type="checkbox"
              checked={signOnExport}
              onChange={(e) => setSignOnExport(e.target.checked)}
            />
            Sign exports
          </label>
        )}
        <label
          className={cn(
            'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs font-medium transition-colors h-8 px-3 border border-input bg-transparent hover:bg-accent hover:text-accent-foreground cursor-pointer',
            importBusy && 'pointer-events-none opacity-50'
          )}
        >
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            disabled={importBusy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportBundle(file);
              e.target.value = '';
            }}
          />
          {importBusy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Upload className="h-3 w-3" />
          )}
          Import bundle
        </label>
      </div>

      {lastImportSignature && (
        <div
          className={cn(
            'flex items-center gap-1.5 text-[11px] rounded-md px-2.5 py-1.5 shrink-0',
            lastImportSignature.valid
              ? 'bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)]'
              : 'bg-destructive/10 text-destructive'
          )}
        >
          {lastImportSignature.valid ? (
            <ShieldCheck className="h-3 w-3 shrink-0" />
          ) : (
            <ShieldAlert className="h-3 w-3 shrink-0" />
          )}
          {lastImportSignature.valid
            ? `Signature verified — signed by ${lastImportSignature.signerUid || lastImportSignature.signerKeyId}`
            : 'Signature present but could not be verified against your keyring.'}
        </div>
      )}

      {!patches.length ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          No saved patches yet. Generate a diff and save it to build a patch history.
        </div>
      ) : (
        <ScrollArea className="flex-1">
          <div className="flex flex-col gap-2 pr-2">
            {filtered.length === 0 ? (
              <div className="text-sm text-muted-foreground py-8 text-center">
                No patches match "{query}".
              </div>
            ) : (
              filtered.map((p) => {
                const patchCompat = compat[p.id];
                return (
                  <div
                    key={p.id}
                    className="rounded-md border p-3 flex flex-col gap-2"
                    onMouseEnter={() => {
                      checkCompat(p);
                      checkDependencies(p);
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate flex items-center gap-2">
                          {p.name}
                          {p.appliedAt && (
                            <span title={`Applied ${new Date(p.appliedAt).toLocaleString()}`}>
                              <CheckCircle2 className="h-3 w-3 text-[var(--diff-add-fg)]" />
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <div className="text-xs text-muted-foreground mt-0.5 truncate">
                            {p.description}
                          </div>
                        )}
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                          <span>
                            {new Date(p.createdAt).toLocaleString()} · {formatBytes(p.sizeBytes)}
                          </span>
                          {patchCompat && (
                            <span
                              className={cn(
                                'flex items-center gap-1',
                                COMPAT_LABEL[patchCompat.status].tone
                              )}
                              title={p.baseSha ? `base: ${p.baseSha.slice(0, 10)}` : undefined}
                            >
                              <GitCompareArrows className="h-2.5 w-2.5" />
                              {COMPAT_LABEL[patchCompat.status].text}
                            </span>
                          )}
                          {p.dependsOn && p.dependsOn.length > 0 && (
                            <span
                              className={cn(
                                'flex items-center gap-1',
                                depStatus[p.id] && !depStatus[p.id].satisfied
                                  ? 'text-destructive'
                                  : 'text-muted-foreground'
                              )}
                              title={
                                depStatus[p.id] && !depStatus[p.id].satisfied
                                  ? `Depends on unapplied: ${depStatus[p.id].unapplied.map((d) => d.name).join(', ')}`
                                  : undefined
                              }
                            >
                              <Link2 className="h-2.5 w-2.5" />
                              depends on {p.dependsOn.length}
                              {depStatus[p.id] && !depStatus[p.id].satisfied && (
                                <ShieldAlert className="h-2.5 w-2.5" />
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {p.scope}
                      </Badge>
                    </div>

                    {p.tags && p.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {p.tags.map((t) => (
                          <Badge key={t} variant="secondary" className="text-[10px] gap-1">
                            <Tag className="h-2.5 w-2.5" />
                            {t}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {p.stats && p.stats.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {p.stats.slice(0, 4).map((s) => (
                          <span
                            key={s.file}
                            className="text-[10px] font-mono text-muted-foreground truncate max-w-[140px]"
                          >
                            {s.file}
                          </span>
                        ))}
                        {p.stats.length > 4 && (
                          <span className="text-[10px] text-muted-foreground">
                            +{p.stats.length - 4} more
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => onView(p)}
                      >
                        <Eye className="h-3 w-3" /> View
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 text-xs"
                        disabled={applyingId === p.id}
                        onClick={() => onApply(p, false)}
                      >
                        <PlayCircle className="h-3 w-3" /> Apply
                      </Button>
                      {p.appliedAt && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          disabled={applyingId === p.id}
                          onClick={() => onApply(p, true)}
                        >
                          <RotateCcw className="h-3 w-3" /> Undo
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => openEdit(p)}
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      {otherProjects.length > 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setCopyTarget(p)}
                        >
                          <Copy className="h-3 w-3" /> Copy to...
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => openDependencyEditor(p)}
                      >
                        <Link2 className="h-3 w-3" /> Dependencies
                      </Button>
                      {patches.length > 1 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => {
                            setCompareTarget(p);
                            setCompareWith('');
                            setCompareResult(null);
                          }}
                        >
                          <GitCompareArrows className="h-3 w-3" /> Compare to...
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        disabled={suggestBusy === p.id}
                        onClick={() => handleSuggestMessage(p)}
                        title="Suggest a commit message from this patch's changed files (copies to clipboard)"
                      >
                        {suggestBusy === p.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        Suggest message
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => handleExportBundle(p)}
                      >
                        <PackageCheck className="h-3 w-3" /> Export bundle
                        {signOnExport && gpgAvailable && <KeySquare className="h-2.5 w-2.5" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => setGistTarget(p)}
                      >
                        <Share2 className="h-3 w-3" /> Gist
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={cn(
                          'h-7 w-7 ml-auto',
                          confirmDelete === p.id && 'bg-destructive/20 text-destructive'
                        )}
                        onClick={() => {
                          if (confirmDelete === p.id) {
                            onDelete(p);
                            setConfirmDelete(null);
                          } else {
                            setConfirmDelete(p.id);
                            setTimeout(
                              () => setConfirmDelete((c) => (c === p.id ? null : c)),
                              2500
                            );
                          }
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit patch details</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="patch-name">Name</Label>
              <Input
                id="patch-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="patch-description">Description</Label>
              <Input
                id="patch-description"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="What does this patch do?"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="patch-tags">Tags (comma-separated)</Label>
              <Input
                id="patch-tags"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                placeholder="bugfix, api, urgent"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!copyTarget} onOpenChange={(o) => !o && setCopyTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Copy patch to another project</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Copies <strong>{copyTarget?.name}</strong> into the target project's own saved-patch
            history. This project's copy is unaffected.
          </p>
          <div className="flex flex-col gap-1.5 max-h-56 overflow-auto">
            {otherProjects.map((proj) => (
              <button
                key={proj.id}
                className="text-left text-sm rounded-md border px-3 py-2 hover:bg-accent"
                onClick={() => {
                  if (copyTarget) onCopyToProject(copyTarget, proj.id);
                  setCopyTarget(null);
                }}
              >
                <div className="font-medium truncate">{proj.name}</div>
                <div className="text-[11px] text-muted-foreground font-mono truncate">
                  {proj.path}
                </div>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCopyTarget(null)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!gistTarget} onOpenChange={(o) => !o && setGistTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create GitHub gist</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Creates a gist from <strong>{gistTarget?.name}</strong> using the token in Settings. The
            gist URL is copied to your clipboard.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={gistPublic}
              onChange={(e) => setGistPublic(e.target.checked)}
            />
            Make gist public
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGistTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleCreateGist} disabled={gistBusy}>
              {gistBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              Create gist
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!depEditing} onOpenChange={(o) => !o && setDepEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Patch dependencies</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Mark other saved patches that <strong>{depEditing?.name}</strong> assumes are already
            applied. This is advisory — the apply flow will warn, not block, if a dependency hasn't
            been applied yet.
          </p>
          <div className="flex flex-col gap-1.5 max-h-64 overflow-auto">
            {patches
              .filter((p) => p.id !== depEditing?.id)
              .map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 text-sm rounded-md border px-3 py-2 cursor-pointer hover:bg-accent"
                >
                  <input
                    type="checkbox"
                    checked={depSelection.has(p.id)}
                    onChange={(e) => {
                      setDepSelection((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(p.id);
                        else next.delete(p.id);
                        return next;
                      });
                    }}
                  />
                  <span className="truncate">{p.name}</span>
                  {p.appliedAt && (
                    <CheckCircle2 className="h-3 w-3 text-[var(--diff-add-fg)] shrink-0" />
                  )}
                </label>
              ))}
            {patches.length <= 1 && (
              <p className="text-xs text-muted-foreground text-center py-4">
                No other saved patches yet.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDepEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveDependencies}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!compareTarget}
        onOpenChange={(o) => {
          if (!o) {
            setCompareTarget(null);
            setCompareResult(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Compare patches</DialogTitle>
          </DialogHeader>
          {!compareResult ? (
            <>
              <p className="text-sm text-muted-foreground">
                Compare <strong>{compareTarget?.name}</strong> against another saved patch to see
                how it evolved.
              </p>
              <div className="flex flex-col gap-1.5 max-h-64 overflow-auto">
                {patches
                  .filter((p) => p.id !== compareTarget?.id)
                  .map((p) => (
                    <button
                      key={p.id}
                      className={cn(
                        'text-left text-sm rounded-md border px-3 py-2 hover:bg-accent',
                        compareWith === p.id && 'bg-accent ring-1 ring-primary/40'
                      )}
                      onClick={() => setCompareWith(p.id)}
                    >
                      {p.name}
                    </button>
                  ))}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCompareTarget(null)}>
                  Cancel
                </Button>
                <Button onClick={handleCompare} disabled={!compareWith}>
                  <GitCompareArrows className="h-3.5 w-3.5" /> Compare
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <div className="text-xs font-mono text-muted-foreground shrink-0">
                {compareResult.labelA} → {compareResult.labelB}
              </div>
              <ScrollArea className="flex-1 min-h-0 rounded-md border">
                <pre className="text-xs font-mono p-3 whitespace-pre-wrap">
                  {compareResult.diffText.split('\n').map((line, i) => (
                    <div
                      key={i}
                      className={cn(
                        line.startsWith('+') && 'bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)]',
                        line.startsWith('-') && 'bg-[var(--diff-del-bg)] text-[var(--diff-del-fg)]'
                      )}
                    >
                      {line}
                    </div>
                  ))}
                </pre>
              </ScrollArea>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCompareResult(null)}>
                  Back
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setCompareTarget(null);
                    setCompareResult(null);
                  }}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
