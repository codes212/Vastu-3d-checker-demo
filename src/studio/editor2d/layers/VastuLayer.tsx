import type { ReactNode } from 'react'
import type { Floor, Project, Vec2 } from '@/studio/model/types'

import { memo, useMemo } from 'react'
import { ZONE_INFO } from '@/studio/vastu/directions'
import { getFrame } from '@/studio/vastu/frame'
import { mandalaCells } from '@/studio/vastu/mandala'
import { frameBoxPolygon, zoneOverlay } from '@/studio/vastu/overlay'

const pts = (points: Vec2[]): string => points.map(p => `${p.x},${p.y}`).join(' ')

interface VastuLayerProps {
    project: Project
    floor: Floor
    k: number
    showZones: boolean
    showMandala: boolean
    showDevatas: boolean
    showBrahmasthan: boolean
    highlightZone: string | null
}

const VastuLayerBase = ({ project, floor, k, showZones, showMandala, showDevatas, showBrahmasthan, highlightZone }: VastuLayerProps): ReactNode => {
    const frame = getFrame(project, floor)
    const overlay = useMemo(() => zoneOverlay(frame), [frame])
    const mandalaType = project.vastu.mandala
    const cells = useMemo(() => mandalaType === 'none' ? [] : mandalaCells(frame, mandalaType), [frame, mandalaType])
    const fontScale = 1 / k
    const box = frameBoxPolygon(frame)
    const width = frame.box.maxE - frame.box.minE
    const cellSize = mandalaType === 'none' ? 0 : (width / (mandalaType === '81' ? 9 : 8)) * k

    if (!showZones && !showMandala && !showBrahmasthan) return null

    return (
        <g pointerEvents='none'>
            {showZones && overlay.zones.map(zone => (
                <g key={zone.key}>
                    <polygon
                        points={pts(zone.polygon)}
                        fill={zone.color}
                        fillOpacity={highlightZone && zone.zone === highlightZone ? 0.42 : 0.16}
                        stroke={zone.color}
                        strokeOpacity={0.7}
                        strokeWidth={1}
                        vectorEffect='non-scaling-stroke'
                    />
                    <g transform={`translate(${zone.labelAt.x} ${zone.labelAt.y}) scale(${fontScale})`}>
                        <text textAnchor='middle' dominantBaseline='central' fontSize={project.vastu.zoneSystem === 32 ? 9 : 13} fontWeight={700} fill={zone.color} stroke='#ffffff' strokeWidth={3} strokeOpacity={0.85} style={{ paintOrder: 'stroke', fontFamily: 'inherit' }}>
                            {zone.short}
                        </text>
                    </g>
                </g>
            ))}

            {showMandala && cells.length > 0 && (
                <g>
                    <polygon points={pts(box)} fill='none' stroke='#8a4b2a' strokeWidth={1.4} vectorEffect='non-scaling-stroke' />
                    {cells.map(cell => (
                        <polygon
                            key={`${cell.row}-${cell.col}`}
                            points={pts(cell.polygon)}
                            fill={cell.group === 'brahma' ? '#d7b24a' : cell.group === 'inner' ? '#c98b5a' : '#a0522d'}
                            fillOpacity={cell.group === 'brahma' ? 0.16 : cell.group === 'inner' ? 0.06 : 0.04}
                            stroke='#8a4b2a'
                            strokeOpacity={0.45}
                            strokeWidth={0.8}
                            vectorEffect='non-scaling-stroke'
                        />
                    ))}
                    {showDevatas && cellSize > 34 && cells.map(cell => {
                        if (!cell.devata) return null
                        if (cell.group === 'brahma' && !(cell.row === 4 && cell.col === 4) && mandalaType === '81') return null
                        if (cell.group === 'brahma' && mandalaType === '64' && !(cell.row === 3 && cell.col === 3)) return null
                        if (cell.group === 'inner' && mandalaType === '81') {
                            const representative = (cell.row === 1 && cell.col === 4) || (cell.row === 7 && cell.col === 4) || (cell.row === 4 && cell.col === 1) || (cell.row === 4 && cell.col === 7) || (cell.row === 1 && cell.col === 1) || (cell.row === 1 && cell.col === 7) || (cell.row === 7 && cell.col === 1) || (cell.row === 7 && cell.col === 7)
                            if (!representative) return null
                        }

                        const centre = mandalaType === '64' && cell.group === 'brahma'
                            ? { x: (cell.polygon[2].x + cell.polygon[0].x) / 2 + (cell.polygon[2].x - cell.polygon[0].x) / 2, y: (cell.polygon[2].y + cell.polygon[0].y) / 2 + (cell.polygon[2].y - cell.polygon[0].y) / 2 }
                            : cell.centre

                        return (
                            <g key={`d-${cell.row}-${cell.col}`} transform={`translate(${centre.x} ${centre.y}) scale(${fontScale})`}>
                                <text textAnchor='middle' dominantBaseline='central' fontSize={cell.group === 'brahma' ? 12 : 8.5} fontWeight={cell.group === 'brahma' ? 700 : 500} fill='#7a3f22' style={{ fontFamily: 'inherit' }}>
                                    {cell.devata}
                                </text>
                            </g>
                        )
                    })}
                </g>
            )}

            {showBrahmasthan && (
                <polygon
                    points={pts(overlay.brahmasthan)}
                    fill={ZONE_INFO.C.color}
                    fillOpacity={highlightZone === 'C' ? 0.4 : showZones ? 0.22 : 0.1}
                    stroke='#b8912c'
                    strokeWidth={1.2}
                    strokeDasharray='6 4'
                    vectorEffect='non-scaling-stroke'
                />
            )}

            <g transform={`translate(${frame.centre.x} ${frame.centre.y}) scale(${fontScale})`}>
                <circle r={5} fill='none' stroke='#8a4b2a' strokeWidth={1.4} />
                <path d='M -9 0 H 9 M 0 -9 V 9' stroke='#8a4b2a' strokeWidth={1} />
            </g>
        </g>
    )
}

export const VastuLayer = memo(VastuLayerBase)
