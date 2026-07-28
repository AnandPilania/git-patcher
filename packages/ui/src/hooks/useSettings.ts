import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'git-patcher:settings'

export interface Settings {
    githubToken: string
    theme: 'dark' | 'light'
}

const DEFAULT_SETTINGS: Settings = {
    githubToken: '',
    theme: 'dark',
}

function loadSettings(): Settings {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return DEFAULT_SETTINGS
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    } catch {
        return DEFAULT_SETTINGS
    }
}

export function useSettings() {
    const [settings, setSettings] = useState<Settings>(loadSettings)

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
        } catch {
            // ignore write failures (private browsing, quota, etc.)
        }
    }, [settings])

    const update = useCallback((patch: Partial<Settings>) => {
        setSettings((prev) => ({ ...prev, ...patch }))
    }, [])

    return { settings, update }
}
