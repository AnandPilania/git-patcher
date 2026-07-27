export interface DiffLine {
  type: 'add' | 'del' | 'context' | 'hunk' | 'meta'
  content: string
  oldLineNo?: number
  newLineNo?: number
}

export interface DiffFile {
  oldPath: string
  newPath: string
  isNew: boolean
  isDeleted: boolean
  isRenamed: boolean
  isBinary: boolean
  lines: DiffLine[]
  rawHeader: string[]
}

/**
 * Parses unified diff / git diff text into structured per-file hunks
 * for rendering. Handles multiple files concatenated together (as
 * produced by `git diff`).
 */
export function parseUnifiedDiff(diffText: string): DiffFile[] {
  if (!diffText || !diffText.trim()) return []

  const lines = diffText.split('\n')
  const files: DiffFile[] = []
  let current: DiffFile | null = null
  let oldLineNo = 0
  let newLineNo = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (line.startsWith('diff --git')) {
      if (current) files.push(current)
      const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/)
      current = {
        oldPath: match?.[1] || 'unknown',
        newPath: match?.[2] || 'unknown',
        isNew: false,
        isDeleted: false,
        isRenamed: false,
        isBinary: false,
        lines: [],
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
      const match = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
      oldLineNo = match ? parseInt(match[1], 10) : 0
      newLineNo = match ? parseInt(match[2], 10) : 0
      current.lines.push({ type: 'hunk', content: line })
      continue
    }

    if (line.startsWith('+')) {
      current.lines.push({ type: 'add', content: line.slice(1), newLineNo })
      newLineNo++
      continue
    }
    if (line.startsWith('-')) {
      current.lines.push({ type: 'del', content: line.slice(1), oldLineNo })
      oldLineNo++
      continue
    }
    if (line.startsWith(' ')) {
      current.lines.push({ type: 'context', content: line.slice(1), oldLineNo, newLineNo })
      oldLineNo++
      newLineNo++
      continue
    }
    if (line === '\\ No newline at end of file') {
      current.lines.push({ type: 'meta', content: line })
      continue
    }
  }

  if (current) files.push(current)
  return files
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
