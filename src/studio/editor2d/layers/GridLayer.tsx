import type { ReactNode } from 'react'
import type { LengthUnit } from '@/studio/model/types'
import type { View2D } from '@/studio/editor2d/view'

import { memo } from 'react'
import { gridLevels, screenToWorld } from '@/studio/editor2d/view'

interface GridLayerProps {
    view: View2D
    width: number
    height: number
    gridSize: number
    units: LengthUnit
}

const GridLayerBase = ({ view, width, height, gridSize, units }: GridLayerProps): ReactNode => {
    if (width <= 0 || height <= 0) return null

    const { minor, major } = gridLevels(gridSize, view.k, units)
    const topLeft = screenToWorld(view, 0, 0)
    const bottomRight = screenToWorld(view, width, height)

    const lines = (step: number, skip?: number): string => {
        const parts: string[] = []
        const startX = Math.floor(topLeft.x / step) * step
        const startY = Math.floor(topLeft.y / step) * step

        for (let x = startX; x <= bottomRight.x; x += step) {
            if (skip && Math.abs(Math.round(x / skip) * skip - x) < 1e-6) continue
            parts.push(`M${x} ${topLeft.y}V${bottomRight.y}`)
        }

        for (let y = startY; y <= bottomRight.y; y += step) {
            if (skip && Math.abs(Math.round(y / skip) * skip - y) < 1e-6) continue
            parts.push(`M${topLeft.x} ${y}H${bottomRight.x}`)
        }

        return parts.join('')
    }

    const minorCount = ((bottomRight.x - topLeft.x) / minor) * ((bottomRight.y - topLeft.y) / minor)

    return (
        <g pointerEvents='none'>
            {minorCount < 40000 && (
                <path d={lines(minor, major)} stroke='#3c3428' strokeOpacity={0.07} strokeWidth={1} vectorEffect='non-scaling-stroke' fill='none' />
            )}
            <path d={lines(major)} stroke='#3c3428' strokeOpacity={0.15} strokeWidth={1} vectorEffect='non-scaling-stroke' fill='none' />
            <path d={`M${topLeft.x} 0H${bottomRight.x}M0 ${topLeft.y}V${bottomRight.y}`} stroke='#3c3428' strokeOpacity={0.22} strokeWidth={1} vectorEffect='non-scaling-stroke' fill='none' />
        </g>
    )
}

export const GridLayer = memo(GridLayerBase)
