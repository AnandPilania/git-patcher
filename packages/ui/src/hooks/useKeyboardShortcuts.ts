import { useEffect } from 'react'

interface ShortcutHandlers {
    onGenerate?: () => void
    onApply?: () => void
    onSave?: () => void
    onShowHelp?: () => void
}

const isEditableTarget = (el: EventTarget | null): boolean => {
    if (!(el instanceof HTMLElement)) return false
    const tag = el.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable
}

export function useKeyboardShortcuts({ onGenerate, onApply, onSave, onShowHelp }: ShortcutHandlers) {
    useEffect(() => {
        function handler(e: KeyboardEvent) {
            if (e.metaKey || e.ctrlKey || e.altKey) return
            if (isEditableTarget(e.target)) return

            switch (e.key) {
                case 'g':
                    if (onGenerate) {
                        e.preventDefault()
                        onGenerate()
                    }
                    break
                case 'a':
                    if (onApply) {
                        e.preventDefault()
                        onApply()
                    }
                    break
                case 's':
                    if (onSave) {
                        e.preventDefault()
                        onSave()
                    }
                    break
                case '?':
                    if (onShowHelp) {
                        e.preventDefault()
                        onShowHelp()
                    }
                    break
            }
        }

        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [onGenerate, onApply, onSave, onShowHelp])
}
