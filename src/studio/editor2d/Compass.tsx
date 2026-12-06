import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'

import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { formatAngle } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { useStudio } from '@/studio/store/studio'

interface CompassProps {
    className?: string
    size?: number
}

const LABELS: Array<{ text: string, angle: number, major: boolean }> = [
    { text: 'N', angle: 0, major: true },
    { text: 'NE', angle: 45, major: false },
    { text: 'E', angle: 90, major: true },
    { text: 'SE', angle: 135, major: false },
    { text: 'S', angle: 180, major: true },
    { text: 'SW', angle: 225, major: false },
    { text: 'W', angle: 270, major: true },
    { text: 'NW', angle: 315, major: false }
]

/**
 * North indicator for the plan. Drag the dial to rotate the project North: the
 * angle is the bearing of North measured clockwise from the top of the plan.
 */
export const Compass = ({ className, size = 92 }: CompassProps): ReactNode => {
    const northAngle = useStudio(state => state.project.site.northAngle)
    const beginTransaction = useStudio(state => state.beginTransaction)
    const live = useStudio(state => state.live)
    const endTransaction = useStudio(state => state.endTransaction)
    const ref = useRef<SVGSVGElement>(null)
    const [dragging, setDragging] = useState(false)
    const r = size / 2

    const angleFromEvent = (event: ReactPointerEvent): number => {
        const rect = ref.current?.getBoundingClientRect()
        if (!rect) return northAngle

        const dx = event.clientX - (rect.left + rect.width / 2)
        const dy = event.clientY - (rect.top + rect.height / 2)
        let angle = (Math.atan2(dx, -dy) * 180) / Math.PI

        angle = ((angle % 360) + 360) % 360

        return event.shiftKey ? Math.round(angle) : Math.round(angle / 5) * 5 % 360
    }

    const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        setDragging(true)
        beginTransaction()
        const angle = angleFromEvent(event)
        live(draft => {
            draft.site.northAngle = angle
        })
    }

    const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (!dragging) return
        const angle = angleFromEvent(event)
        live(draft => {
            draft.site.northAngle = angle
        })
    }

    const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (!dragging) return
        event.currentTarget.releasePointerCapture(event.pointerId)
        setDragging(false)
        endTransaction()
    }

    return (
        <div className={cn('pointer-events-auto select-none rounded-full bg-[#fbf8f2]/90 shadow-[0_2px_10px_rgba(0,0,0,0.18)] ring-1 ring-black/10 backdrop-blur', className)}>
            <svg
                ref={ref}
                width={size}
                height={size}
                viewBox={`${-r} ${-r} ${size} ${size}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onDoubleClick={() => actions.setNorth(0)}
                className={cn('touch-none', dragging ? 'cursor-grabbing' : 'cursor-grab')}
                role='slider'
                aria-label='Project North direction'
                aria-valuemin={0}
                aria-valuemax={359}
                aria-valuenow={Math.round(northAngle)}
                aria-valuetext={`North is ${formatAngle(northAngle)} clockwise from the top of the plan`}
                tabIndex={0}
                onKeyDown={event => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                        event.preventDefault()
                        actions.setNorth(northAngle - (event.shiftKey ? 15 : 1))
                    }
                    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                        event.preventDefault()
                        actions.setNorth(northAngle + (event.shiftKey ? 15 : 1))
                    }
                }}
            >
                <title>Drag to rotate North. Hold Shift for single degrees. Double-click to reset.</title>
                <circle r={r - 2} fill='none' stroke='#cdbfa8' strokeWidth={1} />
                <g transform={`rotate(${northAngle})`}>
                    {Array.from({ length: 32 }, (_, i) => {
                        const a = (i * 11.25 * Math.PI) / 180
                        const inner = i % 4 === 0 ? r - 13 : r - 7
                        return <line key={i} x1={Math.sin(a) * inner} y1={-Math.cos(a) * inner} x2={Math.sin(a) * (r - 3)} y2={-Math.cos(a) * (r - 3)} stroke='#9b8b73' strokeWidth={i % 4 === 0 ? 1.2 : 0.6} />
                    })}
                    {LABELS.map(label => {
                        const a = (label.angle * Math.PI) / 180
                        const distance = label.major ? r - 22 : r - 21
                        return (
                            <text
                                key={label.text}
                                x={Math.sin(a) * distance}
                                y={-Math.cos(a) * distance}
                                textAnchor='middle'
                                dominantBaseline='central'
                                fontSize={label.major ? 11 : 7.5}
                                fontWeight={label.major ? 700 : 500}
                                fill={label.text === 'N' ? '#c0392b' : '#5a4f42'}
                                transform={`rotate(${-northAngle} ${Math.sin(a) * distance} ${-Math.cos(a) * distance})`}
                                style={{ fontFamily: 'inherit' }}
                            >
                                {label.text}
                            </text>
                        )
                    })}
                    <path d={`M 0 ${-(r - 30)} L 5 0 L 0 4 L -5 0 Z`} fill='#c0392b' />
                    <path d={`M 0 ${r - 30} L 5 0 L 0 -4 L -5 0 Z`} fill='#5a4f42' />
                </g>
                <circle r={3} fill='#2b2723' />
            </svg>
            <div className='pointer-events-none -mt-1 pb-1 text-center font-mono text-[10px] text-[#5a4f42]'>
                {formatAngle(northAngle)}
            </div>
        </div>
    )
}
