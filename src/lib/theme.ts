import { useEffect, useState } from 'react'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'vastu-studio-theme'

export const readTheme = (): Theme => {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY)
        if (stored === 'light' || stored === 'dark') return stored
    } catch {}
    return 'light'
}

export const applyTheme = (theme: Theme): void => {
    document.documentElement.dataset.theme = theme
    try {
        window.localStorage.setItem(STORAGE_KEY, theme)
    } catch {}
}

export const useTheme = (): [Theme, () => void] => {
    const [theme, setTheme] = useState<Theme>('light')

    useEffect(() => {
        const initial = readTheme()
        setTheme(initial)
        applyTheme(initial)
    }, [])

    const toggle = (): void => {
        setTheme(current => {
            const next: Theme = current === 'dark' ? 'light' : 'dark'
            applyTheme(next)
            return next
        })
    }

    return [theme, toggle]
}

/** Inline script for <Head>: applies the saved theme before first paint (no flash). */
export const themeBootScript = `try{var t=localStorage.getItem('${STORAGE_KEY}');document.documentElement.dataset.theme=(t==='dark'?'dark':'light')}catch(e){}`
