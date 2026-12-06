import type { ReactNode } from 'react'

import { useEffect } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudio } from '@/studio/store/studio'

export const Toast = (): ReactNode => {
    const toast = useStudio(state => state.toast)
    const dismiss = useStudio(state => state.dismissToast)

    useEffect(() => {
        if (!toast) return
        const timer = window.setTimeout(dismiss, toast.tone === 'error' ? 7000 : toast.message.length > 120 ? 8000 : 4200)
        return () => window.clearTimeout(timer)
    }, [toast, dismiss])

    if (!toast) return null

    const Icon = toast.tone === 'success' ? CircleCheck : toast.tone === 'warning' ? TriangleAlert : toast.tone === 'error' ? CircleAlert : Info

    return (
        <div className='pointer-events-none fixed bottom-10 left-1/2 z-[95] flex w-[min(560px,calc(100vw-24px))] -translate-x-1/2 justify-center' role='status' aria-live='polite'>
            <div key={toast.id} className='pointer-events-auto flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#262421] px-3.5 py-2.5 text-[12.5px] leading-snug text-[#efe6d4] shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-200'>
                <Icon className={cn('mt-0.5 size-4 shrink-0', toast.tone === 'success' && 'text-[#6fcf97]', toast.tone === 'warning' && 'text-[#f2c94c]', toast.tone === 'error' && 'text-[#ff8a7a]', toast.tone === 'info' && 'text-[#9cc0ea]')} />
                <span className='min-w-0 flex-1'>{toast.message}</span>
                <button type='button' onClick={dismiss} className='rounded p-0.5 text-[#a8a093] hover:bg-white/10 hover:text-white' aria-label='Dismiss message'>
                    <X className='size-3.5' />
                </button>
            </div>
        </div>
    )
}
