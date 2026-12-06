import type { ReactNode } from 'react'
import type { AssetDef } from '@/studio/assets/types'

import { useEffect, useRef, useState } from 'react'
import { Box } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getThumbnail, requestThumbnail } from '@/studio/three/thumbnails'

/** Lazily rendered 3D preview of a library asset, built from the same model the scene uses. */
export const AssetThumb = ({ asset, className }: { asset: AssetDef, className?: string }): ReactNode => {
    const [url, setUrl] = useState<string | null>(() => getThumbnail(asset))
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (url) return
        const element = ref.current
        if (!element) return

        let unsubscribe: (() => void) | null = null

        const observer = new IntersectionObserver(entries => {
            if (!entries.some(entry => entry.isIntersecting)) return
            observer.disconnect()
            unsubscribe = requestThumbnail(asset, setUrl)
        }, { rootMargin: '120px' })

        observer.observe(element)

        return () => {
            observer.disconnect()
            unsubscribe?.()
        }
    }, [asset, url])

    return (
        <div ref={ref} className={cn('relative flex items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-[#f4efe6] to-[#e4dccd]', className)}>
            {url
                ? <img src={url} alt='' className='size-full object-contain' draggable={false} />
                : <Box className='size-5 text-[#b5a990]' aria-hidden='true' />}
        </div>
    )
}
