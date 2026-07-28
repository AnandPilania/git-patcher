export interface DiffLine {
    type: 'add' | 'del' | 'context' | 'hunk' | 'meta'
    content: string
    oldLineNo?: number
    newLineNo?: number
}

export interface DiffHunk {
    id: string
    header: string
    lines: DiffLine[]
}

export interface DiffFile {
    oldPath: string
    newPath: string
    isNew: boolean
    isDeleted: boolean
    isRenamed: boolean
    isBinary: boolean
    lines: DiffLine[]
    hunks: DiffHunk[]
    rawHeader: string[]
}

export function parseUnifiedDiff(diffText: string): DiffFile[] {
    if (!diffText || !diffText.trim()) return []

    const lines = diffText.split('\n')
    const files: DiffFile[] = []
    let current: DiffFile | null = null
    let currentHunk: DiffHunk | null = null
    let oldLineNo = 0
    let newLineNo = 0
    let fileIndex = -1

    function pushHunk() {
        if (current && currentHunk) current.hunks.push(currentHunk)
        currentHunk = null
    }

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]

        if (line.startsWith('diff --git')) {
            pushHunk()
            if (current) files.push(current)
            fileIndex++
            const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/)
            current = {
                oldPath: match?.[1] || 'unknown',
                newPath: match?.[2] || 'unknown',
                isNew: false,
                isDeleted: false,
                isRenamed: false,
                isBinary: false,
                lines: [],
                hunks: [],
                rawHeader: [line],
            }
            continue
        }

        if (!current) continue

        if (line.startsWith('new file mode')) {
            current.isNew = true
            current.rawHeader.push(line)
            continue
        }
        if (line.startsWith('deleted file mode')) {
            current.isDeleted = true
            current.rawHeader.push(line)
            continue
        }
        if (line.startsWith('rename from') || line.startsWith('rename to')) {
            current.isRenamed = true
            current.rawHeader.push(line)
            continue
        }
        if (line.startsWith('Binary files')) {
            current.isBinary = true
            current.lines.push({ type: 'meta', content: line })
            continue
        }
        if (
            line.startsWith('index ') ||
            line.startsWith('--- ') ||
            line.startsWith('+++ ') ||
            line.startsWith('similarity index') ||
            line.startsWith('old mode') ||
            line.startsWith('new mode')
        ) {
            current.rawHeader.push(line)
            continue
        }

        if (line.startsWith('@@')) {
            pushHunk()
            const match = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
            oldLineNo = match ? parseInt(match[1], 10) : 0
            newLineNo = match ? parseInt(match[2], 10) : 0
            current.lines.push({ type: 'hunk', content: line })
            currentHunk = { id: `${fileIndex}:${current.hunks.length}`, header: line, lines: [] }
            continue
        }

        if (line.startsWith('+')) {
            const l: DiffLine = { type: 'add', content: line.slice(1), newLineNo }
            current.lines.push(l)
            currentHunk?.lines.push(l)
            newLineNo++
            continue
        }
        if (line.startsWith('-')) {
            const l: DiffLine = { type: 'del', content: line.slice(1), oldLineNo }
            current.lines.push(l)
            currentHunk?.lines.push(l)
            oldLineNo++
            continue
        }
        if (line.startsWith(' ')) {
            const l: DiffLine = { type: 'context', content: line.slice(1), oldLineNo, newLineNo }
            current.lines.push(l)
            currentHunk?.lines.push(l)
            oldLineNo++
            newLineNo++
            continue
        }
        if (line === '\\ No newline at end of file') {
            const l: DiffLine = { type: 'meta', content: line }
            current.lines.push(l)
            currentHunk?.lines.push(l)
            continue
        }
    }

    pushHunk()
    if (current) files.push(current)
    return files
}

export function buildPatchFromSelection(files: DiffFile[], selectedHunkIds: Set<string>): string {
    const parts: string[] = []

    files.forEach((file) => {
        const keptHunks = file.hunks.filter((h) => selectedHunkIds.has(h.id))
        if (!keptHunks.length) return

        parts.push(file.rawHeader[0])
        for (const h of file.rawHeader.slice(1)) parts.push(h)

        for (const hunk of keptHunks) {
            const startMatch = hunk.header.match(/^@@ -(\d+)/)
            const oldStart = startMatch ? parseInt(startMatch[1], 10) : 1
            const newStartMatch = hunk.header.match(/\+(\d+)/)
            const newStart = newStartMatch ? parseInt(newStartMatch[1], 10) : 1

            const oldCount = hunk.lines.filter((l) => l.type === 'del' || l.type === 'context').length
            const newCount = hunk.lines.filter((l) => l.type === 'add' || l.type === 'context').length

            parts.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`)
            for (const l of hunk.lines) {
                if (l.type === 'add') parts.push(`+${l.content}`)
                else if (l.type === 'del') parts.push(`-${l.content}`)
                else if (l.type === 'context') parts.push(` ${l.content}`)
                else if (l.type === 'meta') parts.push(l.content)
            }
        }
    })

    return parts.join('\n') + (parts.length ? '\n' : '')
}

export function diffFileStats(file: DiffFile): { added: number; removed: number } {
    let added = 0
    let removed = 0
    for (const line of file.lines) {
        if (line.type === 'add') added++
        if (line.type === 'del') removed++
    }
    return { added, removed }
}
