import type { ReactNode } from 'react'
import type {
    Floor,
    LengthUnit,
    Opening,
    PlacedObject,
    Project,
    SelectionItem,
    Vec2,
    Wall,
    ZoneId
} from '@/studio/model/types'

import { memo } from 'react'
import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry, getWallsGeometry } from '@/studio/geometry/rooms'
import { bbox, pointInPolygon } from '@/studio/geometry/polygon'
import { toDeg } from '@/studio/geometry/vec'
import { wallAngle, wallLength, wallOutline } from '@/studio/geometry/walls'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { formatArea, formatLength } from '@/studio/model/units'
import { dimensionLine } from '@/studio/editor2d/hit'
import { INK, PAPER, PlanSymbol } from '@/studio/editor2d/symbols'
import { ZONE_INFO } from '@/studio/vastu/directions'

export const CANVAS_PAPER = '#f5f1ea'
export const SELECTION = '#3f74d8'

const WALL_FILL: Record<Wall['kind'], string> = {
    exterior: '#2b2723',
    interior: '#3d3832',
    partition: '#6b645a',
    compound: '#8a7a66',
    parapet: '#6f665b',
    separator: '#8f877b'
}

const pts = (points: Vec2[]): string => points.map(p => `${p.x},${p.y}`).join(' ')

const isSel = (selection: SelectionItem[], kind: SelectionItem['kind'], id: string) => selection.some(item => item.kind === kind && item.id === id)

interface PlotLayerProps {
    project: Project
    k: number
    showSetbacks: boolean
}

const PlotLayerBase = ({ project, k, showSetbacks }: PlotLayerProps): ReactNode => {
    const plot = project.site.plot
    const box = bbox(plot)
    const s = project.site.setbacks
    const hasSetbacks = s.top + s.right + s.bottom + s.left > 0
    const fontScale = 1 / k

    return (
        <g pointerEvents='none'>
            <polygon points={pts(plot)} fill='#8fa77a' fillOpacity={0.09} stroke='#7d725f' strokeWidth={1.4} strokeDasharray='10 6' vectorEffect='non-scaling-stroke' />
            {showSetbacks && hasSetbacks && (
                <rect
                    x={box.minX + s.left}
                    y={box.minY + s.top}
                    width={Math.max(0, box.maxX - box.minX - s.left - s.right)}
                    height={Math.max(0, box.maxY - box.minY - s.top - s.bottom)}
                    fill='none'
                    stroke='#b29c7c'
                    strokeWidth={1}
                    strokeDasharray='4 4'
                    vectorEffect='non-scaling-stroke'
                />
            )}
            {plot.map((point, index) => {
                const next = plot[(index + 1) % plot.length]
                const length = Math.hypot(next.x - point.x, next.y - point.y)
                if (length * k < 60) return null

                const angle = toDeg(Math.atan2(next.y - point.y, next.x - point.x))
                const upright = angle > 90 || angle < -90 ? angle + 180 : angle
                const mx = (point.x + next.x) / 2
                const my = (point.y + next.y) / 2
                const nx = -(next.y - point.y) / length
                const ny = (next.x - point.x) / length
                const offset = 16 / k

                return (
                    <g key={index} transform={`translate(${mx - nx * offset} ${my - ny * offset}) rotate(${upright}) scale(${fontScale})`}>
                        <text textAnchor='middle' dominantBaseline='middle' fontSize={10} fill='#7d725f' style={{ fontFamily: 'inherit' }}>
                            {`Plot ${formatLength(length, project.units)}`}
                        </text>
                    </g>
                )
            })}
        </g>
    )
}

export const PlotLayer = memo(PlotLayerBase)

interface UnderlayLayerProps {
    floor: Floor
}

const UnderlayLayerBase = ({ floor }: UnderlayLayerProps): ReactNode => {
    const underlay = floor.underlay
    if (!underlay || !underlay.visible) return null

    const transform = `translate(${underlay.position.x} ${underlay.position.y}) rotate(${underlay.rotation}) scale(${underlay.scale})`

    if (underlay.kind === 'vector') {
        const d = underlay.segments.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join('')

        return (
            <g transform={transform} opacity={underlay.opacity} pointerEvents='none'>
                <path d={d} stroke='#5a6f8c' strokeWidth={1} vectorEffect='non-scaling-stroke' fill='none' />
            </g>
        )
    }

    if (!underlay.src) return null

    return (
        <g transform={transform} opacity={underlay.opacity} pointerEvents='none'>
            <image href={underlay.src} x={0} y={0} width={underlay.naturalWidth} height={underlay.naturalHeight} preserveAspectRatio='none' />
        </g>
    )
}

export const UnderlayLayer = memo(UnderlayLayerBase)

interface GhostFloorProps {
    floor: Floor | null
}

const GhostFloorBase = ({ floor }: GhostFloorProps): ReactNode => {
    if (!floor) return null

    const { extents } = getWallsGeometry(floor.walls)

    return (
        <g pointerEvents='none' opacity={0.18}>
            {floor.walls.filter(wall => wall.kind !== 'separator').map(wall => (
                <polygon key={wall.id} points={pts(wallOutline(wall, extents.get(wall.id)))} fill='#5b5348' />
            ))}
        </g>
    )
}

export const GhostFloor = memo(GhostFloorBase)

interface RoomsLayerProps {
    floor: Floor
    selection: SelectionItem[]
    hover: SelectionItem | null
    highlightRooms: string[]
    k: number
    units: LengthUnit
    showLabels: boolean
    zoneByRoom: Record<string, ZoneId | null> | null
    mode: 'fill' | 'labels'
}

const RoomsLayerBase = ({ floor, selection, hover, highlightRooms, k, units, showLabels, zoneByRoom, mode }: RoomsLayerProps): ReactNode => {
    const geometry = getFloorGeometry(floor)
    const fontScale = 1 / k

    if (mode === 'labels') {
        if (!showLabels) return null

        return (
            <g>
                {floor.rooms.map(room => {
                    const roomGeometry = geometry.rooms.get(room.id)
                    const enclosed = Boolean(roomGeometry?.polygon)
                    const zone = zoneByRoom?.[room.id] ?? null
                    const selected = isSel(selection, 'room', room.id)
                    const roomWidth = roomGeometry?.bbox ? (roomGeometry.bbox.maxX - roomGeometry.bbox.minX) * k : 200

                    if (roomWidth < 40 && !selected) return null

                    return (
                        <g key={`label-${room.id}`} transform={`translate(${room.anchor.x} ${room.anchor.y}) scale(${fontScale})`} pointerEvents='none'>
                            {zone && (
                                <g transform='translate(0 -26)'>
                                    <rect x={-14} y={-8} width={28} height={16} rx={8} fill={ZONE_INFO[zone].color} />
                                    <text textAnchor='middle' dominantBaseline='central' fontSize={9} fontWeight={700} fill='#ffffff' style={{ fontFamily: 'inherit' }}>{zone}</text>
                                </g>
                            )}
                            <text textAnchor='middle' y={-3} fontSize={12} fontWeight={600} fill={enclosed ? '#2f2a24' : '#a6533f'} stroke='#f5f1ea' strokeWidth={3} strokeOpacity={0.7} style={{ fontFamily: 'inherit', paintOrder: 'stroke' }}>
                                {room.name}
                            </text>
                            <text textAnchor='middle' y={11} fontSize={10} fill='#6b6257' stroke='#f5f1ea' strokeWidth={3} strokeOpacity={0.7} style={{ fontFamily: 'inherit', paintOrder: 'stroke' }}>
                                {enclosed ? formatArea(roomGeometry!.area, units) : 'Not enclosed'}
                            </text>
                            {selected && <circle r={4} cy={20} fill={SELECTION} />}
                        </g>
                    )
                })}
            </g>
        )
    }

    return (
        <g>
            {geometry.unassigned.map((face, index) => (
                <polygon key={`u${index}`} points={pts(face)} fill='url(#vs-unassigned)' stroke='none' pointerEvents='none' />
            ))}
            {floor.rooms.map(room => {
                const polygon = geometry.rooms.get(room.id)?.polygon
                if (!polygon) return null

                const info = getRoomTypeInfo(room.type)
                const selected = isSel(selection, 'room', room.id)
                const hovered = hover?.kind === 'room' && hover.id === room.id
                const highlighted = highlightRooms.includes(room.id)

                return (
                    <g key={room.id} pointerEvents='none'>
                        <polygon points={pts(polygon)} fill={info.fill} fillOpacity={0.78} />
                        {(selected || hovered) && (
                            <polygon points={pts(polygon)} fill={SELECTION} fillOpacity={selected ? 0.1 : 0.05} stroke={SELECTION} strokeWidth={selected ? 2 : 1} vectorEffect='non-scaling-stroke' />
                        )}
                        {highlighted && (
                            <polygon className='studio-pulse' points={pts(polygon)} fill='#d9574a' fillOpacity={0.18} stroke='#d9574a' strokeWidth={2.5} vectorEffect='non-scaling-stroke' />
                        )}
                    </g>
                )
            })}
        </g>
    )
}

export const RoomsLayer = memo(RoomsLayerBase)

interface OpeningSymbolProps {
    wall: Wall
    opening: Opening
    selected: boolean
    hovered: boolean
    highlighted: boolean
    k: number
}

export const OpeningSymbol = ({ wall, opening, selected, hovered, highlighted, k }: OpeningSymbolProps): ReactNode => {
    const angle = toDeg(wallAngle(wall))
    const t = wall.thickness
    const x0 = opening.offset - opening.width / 2
    const x1 = opening.offset + opening.width / 2
    const s = opening.swing === 'A' ? 1 : -1
    const stroke = selected ? SELECTION : INK
    const common = { stroke, strokeWidth: selected ? 1.6 : 1, vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }

    const leaf = (hingeX: number, otherX: number, width: number): ReactNode => {
        const tipY = s * (t / 2 + width)
        const sweep = -s * (otherX - hingeX) > 0 ? 1 : 0
        return (
            <g>
                <path d={`M ${hingeX} ${s * t / 2} L ${hingeX} ${tipY}`} {...common} strokeWidth={selected ? 2.2 : 1.6} />
                <path d={`M ${hingeX} ${tipY} A ${width} ${width} 0 0 ${sweep} ${otherX} ${s * t / 2}`} {...common} strokeWidth={0.8} strokeDasharray='6 4' />
            </g>
        )
    }

    let symbol: ReactNode = null

    if (opening.kind === 'window') {
        const lines = opening.style === 'ventilator' ? [-t / 6, t / 6] : [-t / 2 + t * 0.18, 0, t / 2 - t * 0.18]
        symbol = (
            <g>
                <rect x={x0} y={-t / 2} width={opening.width} height={t} fill='#eef4f6' stroke='none' />
                {lines.map((y, index) => <path key={index} d={`M ${x0} ${y} L ${x1} ${y}`} {...common} strokeWidth={index === 1 ? 1.4 : 0.9} />)}
            </g>
        )
    }
    else if (opening.style === 'double' || opening.style === 'french' || opening.style === 'gate-double') {
        const half = opening.width / 2
        symbol = (
            <g>
                {leaf(x0, opening.offset, half)}
                {leaf(x1, opening.offset, half)}
            </g>
        )
    }
    else if (opening.style === 'sliding') {
        const panel = opening.width * 0.55
        symbol = (
            <g>
                <rect x={x0} y={-t * 0.3} width={panel} height={t * 0.22} fill={PAPER} {...common} />
                <rect x={x1 - panel} y={t * 0.08} width={panel} height={t * 0.22} fill={PAPER} {...common} />
            </g>
        )
    }
    else if (opening.kind === 'door' || opening.kind === 'gate') {
        const hingeX = opening.hinge === 'start' ? x0 : x1
        const otherX = opening.hinge === 'start' ? x1 : x0
        symbol = leaf(hingeX, otherX, opening.width)
    }
    else {
        symbol = <path d={`M ${x0} ${-t / 2} L ${x1} ${-t / 2} M ${x0} ${t / 2} L ${x1} ${t / 2}`} {...common} strokeDasharray='5 4' strokeWidth={0.7} />
    }

    return (
        <g transform={`translate(${wall.a.x} ${wall.a.y}) rotate(${angle})`}>
            <rect x={x0} y={-t / 2 - 2} width={opening.width} height={t + 4} fill={CANVAS_PAPER} />
            <path d={`M ${x0} ${-t / 2} L ${x0} ${t / 2} M ${x1} ${-t / 2} L ${x1} ${t / 2}`} {...common} strokeWidth={1.2} />
            {symbol}
            {opening.isMainEntrance && (
                <g transform={`translate(${opening.offset} ${-s * (t / 2 + 34 / k)}) scale(${1 / k})`}>
                    <path d={`M -9 ${-s * 7} L 9 ${-s * 7} L 0 ${s * 7} Z`} fill='#c8892b' />
                </g>
            )}
            {(selected || hovered || highlighted) && (
                <rect
                    className={highlighted ? 'studio-pulse' : undefined}
                    x={x0 - 30}
                    y={-t / 2 - 30}
                    width={opening.width + 60}
                    height={t + 60}
                    fill={highlighted ? '#d9574a' : SELECTION}
                    fillOpacity={0.12}
                    stroke={highlighted ? '#d9574a' : SELECTION}
                    strokeWidth={1}
                    vectorEffect='non-scaling-stroke'
                />
            )}
        </g>
    )
}

interface WallsLayerProps {
    floor: Floor
    selection: SelectionItem[]
    hover: SelectionItem | null
    highlightOpenings: string[]
    k: number
    units: LengthUnit
    showLengths: boolean
}

const WallsLayerBase = ({ floor, selection, hover, highlightOpenings, k, units, showLengths }: WallsLayerProps): ReactNode => {
    const { extents, footprint } = getWallsGeometry(floor.walls)
    const fontScale = 1 / k
    const wallsById = new Map(floor.walls.map(wall => [wall.id, wall]))

    return (
        <g>
            {floor.walls.map(wall => {
                if (wall.hidden) return null

                const selected = isSel(selection, 'wall', wall.id)
                const hovered = hover?.kind === 'wall' && hover.id === wall.id

                if (wall.kind === 'separator') {
                    return (
                        <path
                            key={wall.id}
                            d={`M ${wall.a.x} ${wall.a.y} L ${wall.b.x} ${wall.b.y}`}
                            stroke={selected ? SELECTION : '#8f877b'}
                            strokeWidth={selected ? 2 : 1.2}
                            strokeDasharray='8 5'
                            vectorEffect='non-scaling-stroke'
                            pointerEvents='none'
                        />
                    )
                }

                const outline = wallOutline(wall, extents.get(wall.id))

                return (
                    <g key={wall.id} pointerEvents='none'>
                        <polygon points={pts(outline)} fill={WALL_FILL[wall.kind]} />
                        {wall.kind === 'compound' && <polygon points={pts(outline)} fill='url(#vs-hatch)' />}
                        {(selected || hovered) && (
                            <polygon points={pts(outline)} fill={SELECTION} fillOpacity={selected ? 0.55 : 0.3} stroke={SELECTION} strokeWidth={1} vectorEffect='non-scaling-stroke' />
                        )}
                    </g>
                )
            })}
            {floor.openings.map(opening => {
                const wall = wallsById.get(opening.wallId)
                if (!wall || wall.hidden) return null

                return (
                    <OpeningSymbol
                        key={opening.id}
                        wall={wall}
                        opening={opening}
                        selected={isSel(selection, 'opening', opening.id)}
                        hovered={hover?.kind === 'opening' && hover.id === opening.id}
                        highlighted={highlightOpenings.includes(opening.id)}
                        k={k}
                    />
                )
            })}
            {showLengths && floor.walls.map(wall => {
                if (wall.kind === 'separator' || wall.hidden) return null

                const length = wallLength(wall)
                if (length * k < 70) return null

                const angle = toDeg(wallAngle(wall))
                const upright = angle > 90 || angle <= -90 ? angle + 180 : angle
                const nx = -(wall.b.y - wall.a.y) / length
                const ny = (wall.b.x - wall.a.x) / length
                const mx = (wall.a.x + wall.b.x) / 2
                const my = (wall.a.y + wall.b.y) / 2
                const offset = wall.thickness / 2 + 11 / k

                let side = 1
                if (footprint) {
                    const probe = { x: mx + nx * offset, y: my + ny * offset }
                    side = pointInPolygon(probe, footprint) && wall.kind === 'exterior' ? -1 : 1
                }

                return (
                    <g key={`len-${wall.id}`} transform={`translate(${mx + nx * offset * side} ${my + ny * offset * side}) rotate(${upright}) scale(${fontScale})`} pointerEvents='none'>
                        <text textAnchor='middle' dominantBaseline='middle' fontSize={9.5} fill='#6f6457' style={{ fontFamily: 'inherit' }}>
                            {formatLength(length, units)}
                        </text>
                    </g>
                )
            })}
        </g>
    )
}

export const WallsLayer = memo(WallsLayerBase)

interface ObjectsLayerProps {
    floor: Floor
    selection: SelectionItem[]
    hover: SelectionItem | null
    highlightObjects: string[]
    k: number
}

const ObjectView = memo(({ object, selected, hovered, highlighted, k }: { object: PlacedObject, selected: boolean, hovered: boolean, highlighted: boolean, k: number }) => {
    const asset = getAsset(object.assetId)
    const primary = asset?.slots[0] ? object.materials[asset.slots[0].id] ?? asset.slots[0].color : '#b9a88f'
    const secondary = asset?.slots[1] ? object.materials[asset.slots[1].id] ?? asset.slots[1].color : undefined
    const hw = object.size.w / 2
    const hd = object.size.d / 2
    const showLabel = Math.min(object.size.w, object.size.d) * k > 46

    return (
        <g transform={`translate(${object.position.x} ${object.position.y}) rotate(${object.rotation})`} opacity={object.locked ? 0.85 : 1}>
            <PlanSymbol style={asset?.plan ?? 'generic'} variant={asset?.variant} w={object.size.w} d={object.size.d} primary={primary} secondary={secondary} />
            {(selected || hovered) && (
                <rect x={-hw - 20} y={-hd - 20} width={object.size.w + 40} height={object.size.d + 40} fill='none' stroke={SELECTION} strokeWidth={selected ? 1.6 : 1} strokeDasharray={selected ? undefined : '4 3'} vectorEffect='non-scaling-stroke' />
            )}
            {highlighted && (
                <rect className='studio-pulse' x={-hw - 60} y={-hd - 60} width={object.size.w + 120} height={object.size.d + 120} fill='#d9574a' fillOpacity={0.15} stroke='#d9574a' strokeWidth={2.4} vectorEffect='non-scaling-stroke' />
            )}
            {showLabel && (
                <g transform={`rotate(${-object.rotation}) scale(${1 / k})`}>
                    <text textAnchor='middle' dominantBaseline='middle' fontSize={9} fill='#3a332c' fillOpacity={0.75} style={{ fontFamily: 'inherit', paintOrder: 'stroke' }} stroke='#fbf8f2' strokeWidth={3} strokeOpacity={0.8}>
                        {object.name.length > 22 ? `${object.name.slice(0, 21)}…` : object.name}
                    </text>
                </g>
            )}
        </g>
    )
})

ObjectView.displayName = 'ObjectView'

const ObjectsLayerBase = ({ floor, selection, hover, highlightObjects, k }: ObjectsLayerProps): ReactNode => {
    const order = [...floor.objects].sort((a, b) => {
        const rugA = getAsset(a.assetId)?.plan === 'rug' || getAsset(a.assetId)?.plan === 'lawn' ? -1 : 0
        const rugB = getAsset(b.assetId)?.plan === 'rug' || getAsset(b.assetId)?.plan === 'lawn' ? -1 : 0
        if (rugA !== rugB) return rugA - rugB
        return a.elevation - b.elevation
    })

    return (
        <g pointerEvents='none'>
            {order.map(object => object.hidden ? null : (
                <ObjectView
                    key={object.id}
                    object={object}
                    selected={isSel(selection, 'object', object.id)}
                    hovered={hover?.kind === 'object' && hover.id === object.id}
                    highlighted={highlightObjects.includes(object.id)}
                    k={k}
                />
            ))}
        </g>
    )
}

export const ObjectsLayer = memo(ObjectsLayerBase)

interface DimensionsLayerProps {
    floor: Floor
    selection: SelectionItem[]
    k: number
    units: LengthUnit
}

const DimensionsLayerBase = ({ floor, selection, k, units }: DimensionsLayerProps): ReactNode => (
    <g pointerEvents='none'>
        {floor.dimensions.map(dimension => {
            const line = dimensionLine(dimension.a, dimension.b, dimension.offset)
            const length = Math.hypot(dimension.b.x - dimension.a.x, dimension.b.y - dimension.a.y)
            const selected = isSel(selection, 'dimension', dimension.id)
            const color = selected ? SELECTION : '#7a5a3a'
            const angle = toDeg(Math.atan2(line.b.y - line.a.y, line.b.x - line.a.x))
            const upright = angle > 90 || angle <= -90 ? angle + 180 : angle
            const tick = 7 / k

            return (
                <g key={dimension.id}>
                    <path d={`M ${dimension.a.x} ${dimension.a.y} L ${line.a.x} ${line.a.y} M ${dimension.b.x} ${dimension.b.y} L ${line.b.x} ${line.b.y}`} stroke={color} strokeWidth={0.7} strokeDasharray='3 3' vectorEffect='non-scaling-stroke' />
                    <path d={`M ${line.a.x} ${line.a.y} L ${line.b.x} ${line.b.y}`} stroke={color} strokeWidth={1.1} vectorEffect='non-scaling-stroke' />
                    {[line.a, line.b].map((p, index) => (
                        <path key={index} d={`M ${p.x - tick} ${p.y + tick} L ${p.x + tick} ${p.y - tick}`} stroke={color} strokeWidth={1.4} vectorEffect='non-scaling-stroke' />
                    ))}
                    <g transform={`translate(${(line.a.x + line.b.x) / 2} ${(line.a.y + line.b.y) / 2}) rotate(${upright}) scale(${1 / k})`}>
                        <rect x={-34} y={-17} width={68} height={14} rx={3} fill='#f5f1ea' fillOpacity={0.9} />
                        <text textAnchor='middle' y={-6} fontSize={10} fontWeight={600} fill={color} style={{ fontFamily: 'inherit' }}>
                            {dimension.label || formatLength(length, units)}
                        </text>
                    </g>
                </g>
            )
        })}
    </g>
)

export const DimensionsLayer = memo(DimensionsLayerBase)
