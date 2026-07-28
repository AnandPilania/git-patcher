import { useMemo, useState } from 'react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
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
} from 'lucide-react'
import type { BaseCompatibility, PatchEntry, Project } from '@/types'
import type { Settings } from '@/hooks/useSettings'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api'
import { useToast } from '@/components/ui/toast'

interface SavedPatchesProps {
  patches: PatchEntry[]
  projects: Project[]
  currentProjectId: string
  settings: Settings
  onView: (patch: PatchEntry) => void
  onApply: (patch: PatchEntry, reverse: boolean) => void
  onDelete: (patch: PatchEntry) => void
  onUpdateMeta: (patch: PatchEntry, meta: { name: string; description: string; tags: string[] }) => void
  onCopyToProject: (patch: PatchEntry, targetProjectId: string) => void
  onBundleImported: () => void
  applyingId: string | null
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

const COMPAT_LABEL: Record<BaseCompatibility['status'], { text: string; tone: string }> = {
  same: { text: 'base unchanged', tone: 'text-[var(--diff-add-fg)]' },
  descendant: { text: 'base is behind HEAD', tone: 'text-muted-foreground' },
  ancestor: { text: 'base is ahead of HEAD', tone: 'text-[var(--diff-hunk-fg)]' },
  diverged: { text: 'base has diverged', tone: 'text-destructive' },
  unknown: { text: 'base unknown', tone: 'text-muted-foreground' },
}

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
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<PatchEntry | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editTags, setEditTags] = useState('')
  const [copyTarget, setCopyTarget] = useState<PatchEntry | null>(null)
  const [gistTarget, setGistTarget] = useState<PatchEntry | null>(null)
  const [gistPublic, setGistPublic] = useState(false)
  const [gistBusy, setGistBusy] = useState(false)
  const [compat, setCompat] = useState<Record<string, BaseCompatibility>>({})
  const [importBusy, setImportBusy] = useState(false)
  const { toast } = useToast()

  const otherProjects = projects.filter((p) => p.id !== currentProjectId)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return patches
    return patches.filter((p) => {
      const haystack = [p.name, p.description || '', ...(p.tags || []), ...p.filePaths]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [patches, query])

  function openEdit(p: PatchEntry) {
    setEditing(p)
    setEditName(p.name)
    setEditDescription(p.description || '')
    setEditTags((p.tags || []).join(', '))
  }

  function saveEdit() {
    if (!editing) return
    onUpdateMeta(editing, {
      name: editName.trim() || editing.name,
      description: editDescription.trim(),
      tags: editTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    })
    setEditing(null)
  }

  async function checkCompat(p: PatchEntry) {
    if (compat[p.id]) return
    try {
      const { compatibility } = await api.getBaseCompatibility(currentProjectId, p.id)
      setCompat((prev) => ({ ...prev, [p.id]: compatibility }))
    } catch {
      // non-fatal — just skip showing a badge
    }
  }

  async function handleExportBundle(p: PatchEntry) {
    try {
      const { bundle } = await api.exportBundle(currentProjectId, p.id)
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${p.name.replace(/\s+/g, '-')}.bundle.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast({
        title: 'Failed to export bundle',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    }
  }

  async function handleImportBundle(file: File) {
    setImportBusy(true)
    try {
      const text = await file.text()
      const bundle = JSON.parse(text)
      await api.importBundle(currentProjectId, bundle)
      toast({ title: 'Bundle imported', description: bundle?.patch?.name, variant: 'success' })
      onBundleImported()
    } catch (err) {
      toast({
        title: 'Failed to import bundle',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setImportBusy(false)
    }
  }

  async function handleCreateGist() {
    if (!gistTarget) return
    if (!settings.githubToken.trim()) {
      toast({
        title: 'No GitHub token set',
        description: 'Add a personal access token with the "gist" scope in Settings first.',
        variant: 'destructive',
      })
      return
    }
    setGistBusy(true)
    try {
      const { url } = await api.createGist(currentProjectId, gistTarget.id, {
        token: settings.githubToken,
        public: gistPublic,
      })
      await navigator.clipboard.writeText(url).catch(() => {})
      toast({ title: 'Gist created', description: url, variant: 'success' })
      setGistTarget(null)
    } catch (err) {
      toast({
        title: 'Failed to create gist',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setGistBusy(false)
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
              const file = e.target.files?.[0]
              if (file) handleImportBundle(file)
              e.target.value = ''
            }}
          />
          {importBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
          Import bundle
        </label>
      </div>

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
                const patchCompat = compat[p.id]
                return (
                  <div
                    key={p.id}
                    className="rounded-md border p-3 flex flex-col gap-2"
                    onMouseEnter={() => checkCompat(p)}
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
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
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
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onView(p)}>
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
                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => openEdit(p)}>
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
                        onClick={() => handleExportBundle(p)}
                      >
                        <PackageCheck className="h-3 w-3" /> Export bundle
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
                            onDelete(p)
                            setConfirmDelete(null)
                          } else {
                            setConfirmDelete(p.id)
                            setTimeout(() => setConfirmDelete((c) => (c === p.id ? null : c)), 2500)
                          }
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )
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
              <Input id="patch-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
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
            Copies <strong>{copyTarget?.name}</strong> into the target project's own saved-patch history.
            This project's copy is unaffected.
          </p>
          <div className="flex flex-col gap-1.5 max-h-56 overflow-auto">
            {otherProjects.map((proj) => (
              <button
                key={proj.id}
                className="text-left text-sm rounded-md border px-3 py-2 hover:bg-accent"
                onClick={() => {
                  if (copyTarget) onCopyToProject(copyTarget, proj.id)
                  setCopyTarget(null)
                }}
              >
                <div className="font-medium truncate">{proj.name}</div>
                <div className="text-[11px] text-muted-foreground font-mono truncate">{proj.path}</div>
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
            Creates a gist from <strong>{gistTarget?.name}</strong> using the token in Settings. The gist
            URL is copied to your clipboard.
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
              {gistBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
              Create gist
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
