import type { ReactNode } from 'react'
import type { PlanPreview } from '@/studio/persistence/api'

import { LayoutGrid } from 'lucide-react'

export const PlanThumb = ({ preview, className }: { preview: PlanPreview | null, className?: string }): ReactNode => {
    if (!preview || (!preview.walls.length && !preview.rooms.length)) {
        return (
            <div className={`flex items-center justify-center bg-[#f1ece3] ${className ?? ''}`}>
                <LayoutGrid className='size-5 text-[#b5a990]' aria-hidden='true' />
            </div>
        )
    }

    const pad = 6
    const viewBox = `${-pad} ${-pad} ${preview.w + pad * 2} ${preview.h + pad * 2}`

    return (
        <svg viewBox={viewBox} className={`bg-[#f5f1ea] ${className ?? ''}`} preserveAspectRatio='xMidYMid meet' aria-hidden='true'>
            {preview.rooms.map((room, index) => {
                const points: string[] = []
                for (let i = 0; i + 1 < room.p.length; i += 2) points.push(`${room.p[i]},${room.p[i + 1]}`)
                return <polygon key={index} points={points.join(' ')} fill={room.c} />
            })}
            {preview.walls.map((wall, index) => (
                <line key={index} x1={wall[0]} y1={wall[1]} x2={wall[2]} y2={wall[3]} stroke='#2b2723' strokeWidth={1.4} strokeLinecap='square' />
            ))}
        </svg>
    )
}
