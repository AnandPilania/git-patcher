import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Folder, FolderGit2, ArrowUp, Loader2, HardDrive } from 'lucide-react'
import { api } from '@/lib/api'
import { useToast } from '@/components/ui/toast'
import type { BrowseResult, RootEntry } from '@/types'

interface AddProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onRegistered: () => void
}

export function AddProjectDialog({ open, onOpenChange, onRegistered }: AddProjectDialogProps) {
  const [browse, setBrowse] = useState<BrowseResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [name, setName] = useState('')
  const { toast } = useToast()

  const [roots, setRoots] = useState<RootEntry[]>([])

useEffect(() => {
  if (open) {
    setName('')
    loadDir(undefined)
    api.listRoots().then((r) => setRoots(r.roots)).catch(() => setRoots([]))
  }
}, [open])

  async function loadDir(path?: string) {
    setLoading(true)
    try {
      const result = await api.browse(path)
      setBrowse(result)
    } catch (err) {
      toast({
        title: 'Could not browse directory',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister() {
    if (!browse) return
    setRegistering(true)
    try {
      await api.registerProject(browse.current, name.trim() || undefined)
      toast({ title: 'Project registered', description: browse.current, variant: 'success' })
      onRegistered()
      onOpenChange(false)
    } catch (err) {
      toast({
        title: 'Failed to register project',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setRegistering(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add project</DialogTitle>
          <DialogDescription>
            Pick a git repository folder to register as an isolated project.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <code className="text-xs bg-muted px-2 py-1 rounded truncate flex-1">
              {browse?.current || '...'}
            </code>
            {browse?.isGitRepo && <Badge variant="success">git repo</Badge>}
          </div>

          <ScrollArea className="h-56 rounded-md border">
            <div className="p-1">
                {browse?.parent && (
                <button
                    onClick={() => loadDir(browse.parent!)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-accent text-left"
                >
                    <ArrowUp className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">..</span>
                </button>
                )}

                {roots.length > 1 && (
                <button
                    onClick={() => setBrowse(null)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-accent text-left"
                >
                    <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">This PC</span>
                </button>
                )}

                {!browse && roots.length > 1 &&
                roots.map((root) => (
                    <button
                    key={root.path}
                    onClick={() => loadDir(root.path)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-accent text-left"
                    >
                    <HardDrive className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{root.label}</span>
                    </button>
                ))}

                {loading && (
                <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
                )}
                {!loading &&
                browse?.directories.map((dir) => (
                    <button
                    key={dir}
                    onClick={() => loadDir(`${browse.current}/${dir}`)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded hover:bg-accent text-left"
                    >
                    <Folder className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{dir}</span>
                    </button>
                ))}
            </div>
            </ScrollArea>

          <div className="space-y-1.5">
            <Label htmlFor="project-name">Display name (optional)</Label>
            <Input
              id="project-name"
              placeholder={browse?.current.split('/').pop() || 'my-project'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleRegister} disabled={!browse?.isGitRepo || registering}>
            {registering ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Registering...
              </>
            ) : (
              <>
                <FolderGit2 className="h-3.5 w-3.5" /> Register project
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
