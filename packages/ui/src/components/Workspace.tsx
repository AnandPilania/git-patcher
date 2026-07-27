import { useCallback, useEffect, useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { FileSelector } from '@/components/FileSelector'
import { DiffViewer } from '@/components/DiffViewer'
import { SavedPatches } from '@/components/SavedPatches'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import {
    Loader2,
    RefreshCw,
    FileDown,
    Save,
    PlayCircle,
    ShieldCheck,
    Trash2,
    MoreVertical,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useToast } from '@/components/ui/toast'
import type { Project, ProjectStatus, PatchEntry, DiffScope } from '@/types'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog'

interface WorkspaceProps {
    project: Project
    onProjectRemoved: () => void
}

export function Workspace({ project, onProjectRemoved }: WorkspaceProps) {
    const [status, setStatus] = useState<ProjectStatus | null>(null)
    const [statusLoading, setStatusLoading] = useState(true)
    const [selected, setSelected] = useState<Set<string>>(new Set())
    const [patchText, setPatchText] = useState('')
    const [generating, setGenerating] = useState(false)
    const [applying, setApplying] = useState(false)
    const [savedPatches, setSavedPatches] = useState<PatchEntry[]>([])
    const [applyingSavedId, setApplyingSavedId] = useState<string | null>(null)
    const [saveDialogOpen, setSaveDialogOpen] = useState(false)
    const [patchName, setPatchName] = useState('')
    const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
    const { toast } = useToast()

    const loadStatus = useCallback(async () => {
        setStatusLoading(true)
        try {
            const { status } = await api.getProjectStatus(project.id)
            setStatus(status)
            setSelected(new Set(status.files.map((f) => f.path)))
        } catch (err) {
            toast({
                title: 'Failed to load status',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        } finally {
            setStatusLoading(false)
        }
    }, [project.id])

    const loadSavedPatches = useCallback(async () => {
        try {
            const { patches } = await api.listSavedPatches(project.id)
            setSavedPatches(patches)
        } catch {
            // non-fatal
        }
    }, [project.id])

    useEffect(() => {
        setPatchText('')
        loadStatus()
        loadSavedPatches()
    }, [project.id, loadStatus, loadSavedPatches])

    function toggleFile(path: string) {
        setSelected((prev) => {
            const next = new Set(prev)
            if (next.has(path)) next.delete(path)
            else next.add(path)
            return next
        })
    }

    function toggleAll(checked: boolean) {
        setSelected(checked ? new Set(status?.files.map((f) => f.path)) : new Set())
    }

    async function handleGenerate() {
        if (!status?.files.length) return
        setGenerating(true)
        try {
            const allSelected = selected.size === status.files.length
            const scope: DiffScope = allSelected ? 'all' : 'files'
            const filePaths = allSelected ? [] : Array.from(selected)

            const { patchText } = await api.generateDiff(project.id, { scope, filePaths })
            setPatchText(patchText)
            if (!patchText.trim()) {
                toast({ title: 'No differences', description: 'Selected files have no changes.' })
            }
        } catch (err) {
            toast({
                title: 'Failed to generate diff',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        } finally {
            setGenerating(false)
        }
    }

    async function handleSavePatch() {
        if (!patchText.trim()) return
        try {
            const allSelected = status && selected.size === status.files.length
            const scope: DiffScope = allSelected ? 'all' : 'files'
            const filePaths = allSelected ? [] : Array.from(selected)

            const { saved } = await api.generateDiff(project.id, {
                scope,
                filePaths,
                save: true,
                name: patchName.trim() || undefined,
            })
            toast({ title: 'Patch saved', description: saved?.name, variant: 'success' })
            setSaveDialogOpen(false)
            setPatchName('')
            loadSavedPatches()
        } catch (err) {
            toast({
                title: 'Failed to save patch',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        }
    }

    function handleDownload() {
        const blob = new Blob([patchText], { type: 'text/x-diff' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${project.name.replace(/\s+/g, '-')}-${Date.now()}.patch`
        a.click()
        URL.revokeObjectURL(url)
    }

    async function handleApplyGenerated(check: boolean) {
        if (!patchText.trim()) return
        setApplying(true)
        try {
            const { result } = await api.applyPatch(project.id, { patchText, check })
            if (result.success) {
                toast({
                    title: check ? 'Patch applies cleanly' : 'Patch applied',
                    description: result.message,
                    variant: 'success',
                })
                if (!check) {
                    loadStatus()
                }
            } else {
                toast({ title: 'Apply failed', description: result.message, variant: 'destructive' })
            }
        } catch (err) {
            toast({
                title: 'Failed to apply patch',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        } finally {
            setApplying(false)
        }
    }

    async function handleApplySaved(patch: PatchEntry, reverse: boolean) {
        setApplyingSavedId(patch.id)
        try {
            const { result } = await api.applySavedPatch(project.id, patch.id, { reverse })
            if (result.success) {
                toast({
                    title: reverse ? 'Patch reverted' : 'Patch applied',
                    description: patch.name,
                    variant: 'success',
                })
                loadStatus()
                loadSavedPatches()
            } else {
                toast({ title: 'Apply failed', description: result.message, variant: 'destructive' })
            }
        } catch (err) {
            toast({
                title: 'Failed to apply patch',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        } finally {
            setApplyingSavedId(null)
        }
    }

    async function handleViewSaved(patch: PatchEntry) {
        try {
            const { patchText } = await api.getSavedPatch(project.id, patch.id)
            setPatchText(patchText)
        } catch (err) {
            toast({
                title: 'Failed to load patch',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        }
    }

    async function handleDeleteSaved(patch: PatchEntry) {
        try {
            await api.deleteSavedPatch(project.id, patch.id)
            toast({ title: 'Patch deleted', description: patch.name })
            loadSavedPatches()
        } catch (err) {
            toast({
                title: 'Failed to delete patch',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        }
    }

    async function handleRemoveProject() {
        try {
            await api.removeProject(project.id)
            toast({ title: 'Project removed', description: project.name })
            onProjectRemoved()
        } catch (err) {
            toast({
                title: 'Failed to remove project',
                description: err instanceof Error ? err.message : String(err),
                variant: 'destructive',
            })
        } finally {
            setRemoveConfirmOpen(false)
        }
    }

    return (
        <div className="flex flex-col h-full">
            <div className="flex items-center justify-between px-6 h-14 border-b shrink-0">
                <div className="min-w-0">
                    <h1 className="text-sm font-semibold truncate">{project.name}</h1>
                    <p className="text-[11px] text-muted-foreground font-mono truncate">{project.path}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {status?.current && (
                        <span className="text-xs text-muted-foreground font-mono px-2 py-1 rounded bg-muted">
                            {status.current}
                        </span>
                    )}
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={loadStatus} title="Refresh status">
                        {statusLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                        )}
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
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-1 pb-2">
                        Changed files
                    </span>
                    {statusLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                    ) : (
                        <div className="flex-1 min-h-0 overflow-y-auto">
                            <FileSelector
                                files={status?.files || []}
                                selected={selected}
                                onToggle={toggleFile}
                                onToggleAll={toggleAll}
                            />
                        </div>
                    )}
                    <Separator className="my-3 shrink-0" />
                    <Button
                        className="w-full shrink-0"
                        size="sm"
                        onClick={handleGenerate}
                        disabled={generating || !selected.size}
                    >
                        {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
                        Generate patch
                    </Button>
                </div>

                <div className="min-h-0 flex flex-col">
                    <Tabs defaultValue="preview" className="flex-1 min-h-0 flex flex-col">
                        <div className="flex items-center justify-between px-4 pt-3">
                            <TabsList>
                                <TabsTrigger value="preview">Preview</TabsTrigger>
                                <TabsTrigger value="history">Saved patches ({savedPatches.length})</TabsTrigger>
                            </TabsList>

                            {patchText.trim() && (
                                <div className="flex items-center gap-1.5">
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleApplyGenerated(true)} disabled={applying}>
                                        <ShieldCheck className="h-3 w-3" /> Check
                                    </Button>
                                    <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => handleApplyGenerated(false)} disabled={applying}>
                                        {applying ? <Loader2 className="h-3 w-3 animate-spin" /> : <PlayCircle className="h-3 w-3" />} Apply
                                    </Button>
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleDownload}>
                                        <FileDown className="h-3 w-3" /> Download
                                    </Button>
                                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setSaveDialogOpen(true)}>
                                        <Save className="h-3 w-3" /> Save
                                    </Button>
                                </div>
                            )}
                        </div>

                        <TabsContent value="preview" className="flex-1 min-h-0 px-4 pb-4 mt-2">
                            <Card className="h-full p-3">
                                <ScrollArea className="h-full">
                                    {patchText.trim() ? (
                                        <DiffViewer patchText={patchText} />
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
                                    onView={handleViewSaved}
                                    onApply={handleApplySaved}
                                    onDelete={handleDeleteSaved}
                                    applyingId={applyingSavedId}
                                />
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>
            </div>

            <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Save patch</DialogTitle>
                    </DialogHeader>
                    <Input
                        placeholder="Patch name (optional)"
                        value={patchName}
                        onChange={(e) => setPatchName(e.target.value)}
                    />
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
                        This unregisters <strong>{project.name}</strong> and deletes its isolated patch history. The
                        actual repository on disk is not affected.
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
        </div>
    )
}
