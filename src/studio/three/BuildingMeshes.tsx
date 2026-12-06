import type { ReactNode } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import type {
    Floor,
    Opening,
    Project,
    Room,
    SelectionItem,
    Wall
} from '@/studio/model/types'
import type { WallExtents } from '@/studio/geometry/walls'
import type { WallPiece } from '@/studio/three/building'

import * as THREE from 'three'
import { memo, useEffect, useMemo } from 'react'
import { RoomLabels } from '@/studio/three/RoomLabels'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox } from '@/studio/geometry/polygon'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import {
    GROUND_DROP,
    planExtrudeGeometry,
    planShapeGeometry,
    roofGeometry,
    wallPieceGeometry,
    wallPieces
} from '@/studio/three/building'
import {
    finishMaterial,
    glassMat,
    highlightMat,
    mat,
    metalMat,
    selectionMat
} from '@/studio/three/materials3d'

const CUT_HEIGHTS = { full: null, cutaway: 1400, low: 450 } as const

export type WallDisplayMode = keyof typeof CUT_HEIGHTS

export const cutHeightFor = (mode: WallDisplayMode): number | null => CUT_HEIGHTS[mode]

const isSel = (selection: SelectionItem[], kind: SelectionItem['kind'], id: string) => selection.some(item => item.kind === kind && item.id === id)

interface InteractionProps {
    onSelect: (item: SelectionItem, additive: boolean) => void
    onHover: (item: SelectionItem | null) => void
}

const clickHandler = (item: SelectionItem, onSelect: InteractionProps['onSelect']) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta > 4) return
    onSelect(item, event.nativeEvent.shiftKey)
}

const WallPieceMesh = ({ piece, thickness, materials, overlay }: { piece: WallPiece, thickness: number, materials: THREE.Material[], overlay: THREE.Material | null }): ReactNode => {
    const geometry = useMemo(() => wallPieceGeometry(piece, thickness), [piece, thickness])
    const overlayGeometry = useMemo(() => overlay ? new THREE.BoxGeometry(piece.x1 - piece.x0 + 0.01, piece.y1 - piece.y0 + 0.01, thickness + 0.01) : null, [overlay, piece, thickness])

    useEffect(() => () => {
        geometry.dispose()
        overlayGeometry?.dispose()
    }, [geometry, overlayGeometry])

    const position: [number, number, number] = [(piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, 0]

    return (
        <>
            <mesh geometry={geometry} material={materials} position={position} castShadow receiveShadow />
            {overlay && overlayGeometry && <mesh geometry={overlayGeometry} material={overlay} position={position} renderOrder={2} />}
        </>
    )
}

interface WallMeshProps extends InteractionProps {
    wall: Wall
    openings: Opening[]
    extents: WallExtents | undefined
    floorHeight: number
    cut: number | null
    selected: boolean
    hovered: boolean
    yOffset: number
}

const WallMesh = memo(({ wall, openings, extents, floorHeight, cut, selected, hovered, yOffset, onSelect, onHover }: WallMeshProps): ReactNode => {
    const height = wall.height ?? floorHeight
    const effectiveCut = wall.kind === 'compound' || wall.kind === 'parapet' ? null : cut
    const pieces = useMemo(() => wallPieces(wall, openings, extents, height, effectiveCut), [wall, openings, extents, height, effectiveCut])
    const cutColor = wall.kind === 'exterior' ? '#7a6f62' : '#8d8274'
    const materials = useMemo(() => {
        const side = (finish: Wall['sideA']) => finishMaterial(finish, 0.9)
        const top = mat(effectiveCut !== null ? cutColor : '#d9d0c1', 0.9)
        const end = mat(effectiveCut !== null ? cutColor : '#d9d0c1', 0.9)
        return [end, end, top, mat('#6f665b', 0.9), side(wall.sideA), side(wall.sideB)]
    }, [wall.sideA, wall.sideB, effectiveCut, cutColor])
    const overlay = selected || hovered ? selectionMat() : null
    const angle = -Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x)
    const item: SelectionItem = { kind: 'wall', id: wall.id }

    if (wall.kind === 'separator' || wall.hidden) return null

    return (
        <group
            position={[wall.a.x / 1000, yOffset, wall.a.y / 1000]}
            rotation={[0, angle, 0]}
            onClick={clickHandler(item, onSelect)}
            onPointerOver={event => {
                event.stopPropagation()
                onHover(item)
            }}
            onPointerOut={() => onHover(null)}
        >
            {pieces.map((piece, index) => (
                <WallPieceMesh key={`${index}-${piece.x0}-${piece.y0}`} piece={piece} thickness={wall.thickness / 1000} materials={materials} overlay={overlay} />
            ))}
        </group>
    )
})

WallMesh.displayName = 'WallMesh'

interface OpeningMeshProps extends InteractionProps {
    wall: Wall
    opening: Opening
    cut: number | null
    selected: boolean
    highlighted: boolean
    yOffset: number
}

const OpeningMesh = memo(({ wall, opening, cut, selected, highlighted, yOffset, onSelect, onHover }: OpeningMeshProps): ReactNode => {
    const t = wall.thickness / 1000
    const w = opening.width / 1000
    const sill = opening.sill / 1000
    const fullHeight = opening.height / 1000
    const limit = cut !== null && wall.kind !== 'compound' ? cut / 1000 : Infinity
    const top = Math.min(sill + fullHeight, limit)
    const h = top - sill
    const x = opening.offset / 1000
    const angle = -Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x)
    const s = opening.swing === 'A' ? 1 : -1
    const frame = mat(opening.frameColor, 0.55)
    const item: SelectionItem = { kind: 'opening', id: opening.id }
    const parts: ReactNode[] = []

    if (h <= 0.01 && opening.kind !== 'door' && opening.kind !== 'gate') return null

    const boxPart = (key: string, size: [number, number, number], position: [number, number, number], material: THREE.Material, rotation?: [number, number, number]) => (
        <mesh key={key} position={position} rotation={rotation} material={material} castShadow receiveShadow>
            <boxGeometry args={size} />
        </mesh>
    )

    if (opening.kind === 'window') {
        const frameW = 0.05
        const glass = glassMat('#c9dfe8', 0.3)
        parts.push(boxPart('jl', [frameW, h, t * 0.6], [x - w / 2 + frameW / 2, sill + h / 2, 0], frame))
        parts.push(boxPart('jr', [frameW, h, t * 0.6], [x + w / 2 - frameW / 2, sill + h / 2, 0], frame))
        parts.push(boxPart('bottom', [w, frameW, t * 0.6], [x, sill + frameW / 2, 0], frame))
        if (top < limit || cut === null) parts.push(boxPart('top', [w, frameW, t * 0.6], [x, top - frameW / 2, 0], frame))
        parts.push(boxPart('glass', [w - frameW * 2, Math.max(0.01, h - frameW * 2), 0.008], [x, sill + h / 2, 0], glass))
        if (opening.style === 'casement' && w > 0.7) parts.push(boxPart('mullion', [0.035, Math.max(0.01, h - frameW * 2), t * 0.4], [x, sill + h / 2, 0], frame))
        if (sill > 0.05) parts.push(boxPart('sill', [w + 0.1, 0.03, t + 0.06], [x, sill - 0.015, 0], mat('#cfc6b6', 0.6)))
    }
    else if (opening.kind === 'door' || opening.kind === 'gate') {
        const doorH = Math.max(0.05, Math.min(fullHeight, limit))
        const isGate = opening.kind === 'gate'
        const leafMaterial = opening.isMainEntrance ? mat('#5a3a22', 0.45) : isGate ? metalMat('#3d3a36', 0.5) : mat(opening.frameColor === '#6b4b31' ? '#8a6a4a' : opening.frameColor, 0.55)
        const jamb = 0.06

        if (!isGate) {
            parts.push(boxPart('jl', [jamb, doorH, t + 0.02], [x - w / 2 + jamb / 2, doorH / 2, 0], frame))
            parts.push(boxPart('jr', [jamb, doorH, t + 0.02], [x + w / 2 - jamb / 2, doorH / 2, 0], frame))
            if (doorH >= fullHeight - 0.01) parts.push(boxPart('head', [w, jamb, t + 0.02], [x, doorH - jamb / 2, 0], frame))
        }

        const leafH = Math.max(0.05, doorH - (isGate ? 0.05 : jamb))
        const openAngle = isGate ? 0.35 : 1.3

        const leaf = (key: string, hingeX: number, leafW: number, direction: 1 | -1) => {
            const rotation = direction === 1 ? -s * openAngle : s * openAngle
            const centreX = (direction * leafW) / 2
            return (
                <group key={key} position={[hingeX, 0, s * (t / 2 - 0.03)]} rotation={[0, rotation, 0]}>
                    {isGate
                        ? (
                            <>
                                {Array.from({ length: Math.max(3, Math.round(leafW / 0.12)) }, (_, i) => {
                                    const bx = direction * (0.04 + i * (leafW - 0.08) / Math.max(1, Math.round(leafW / 0.12) - 1))
                                    return (
                                        <mesh key={i} position={[bx, leafH / 2, 0]} material={leafMaterial} castShadow>
                                            <cylinderGeometry args={[0.012, 0.012, leafH, 8]} />
                                        </mesh>
                                    )
                                })}
                                {[0.08, leafH - 0.04].map(y => (
                                    <mesh key={y} position={[centreX, y, 0]} material={leafMaterial} castShadow>
                                        <boxGeometry args={[leafW, 0.05, 0.04]} />
                                    </mesh>
                                ))}
                            </>
                        )
                        : (
                            <>
                                <mesh position={[centreX, leafH / 2, 0]} material={leafMaterial} castShadow receiveShadow>
                                    <boxGeometry args={[leafW, leafH, 0.04]} />
                                </mesh>
                                {opening.isMainEntrance && [0.28, 0.72].map(fraction => (
                                    <mesh key={fraction} position={[centreX, leafH * fraction, 0.022]} material={mat('#6e4a2c', 0.4)}>
                                        <boxGeometry args={[leafW * 0.7, leafH * 0.32, 0.01]} />
                                    </mesh>
                                ))}
                                <mesh position={[direction * (leafW - 0.08), Math.min(1.0, leafH * 0.5), 0.035 * s]} material={metalMat('#c9a76a', 0.3)}>
                                    <boxGeometry args={[0.02, 0.14, 0.03]} />
                                </mesh>
                            </>
                        )}
                </group>
            )
        }

        if (opening.style === 'double' || opening.style === 'french' || opening.style === 'gate-double') {
            const half = (w - (isGate ? 0 : jamb * 2)) / 2
            parts.push(leaf('l', x - w / 2 + (isGate ? 0 : jamb), half, 1))
            parts.push(leaf('r', x + w / 2 - (isGate ? 0 : jamb), half, -1))
        }
        else if (opening.style === 'sliding') {
            const panelW = (w - jamb * 2) * 0.55
            parts.push(boxPart('p1', [panelW, leafH, 0.03], [x - w / 2 + jamb + panelW / 2, leafH / 2, -0.02], glassMat('#d7e7ee', 0.4)))
            parts.push(boxPart('p2', [panelW, leafH, 0.03], [x + w / 2 - jamb - panelW / 2 - 0.1, leafH / 2, 0.02], glassMat('#d7e7ee', 0.4)))
            parts.push(boxPart('track', [w, 0.02, t * 0.7], [x, 0.01, 0], frame))
        }
        else {
            const leafW = w - (isGate ? 0 : jamb * 2)
            if (opening.hinge === 'start') parts.push(leaf('single', x - w / 2 + (isGate ? 0 : jamb), leafW, 1))
            else parts.push(leaf('single', x + w / 2 - (isGate ? 0 : jamb), leafW, -1))
        }

        if (opening.isMainEntrance) parts.push(boxPart('threshold', [w + 0.1, 0.03, t + 0.12], [x, 0.015, 0], mat('#2f2b26', 0.4)))
    }

    if (selected || highlighted) {
        parts.push(
            <mesh key='overlay' position={[x, sill + Math.max(h, 0.1) / 2, 0]} material={highlighted ? highlightMat() : selectionMat()} renderOrder={3}>
                <boxGeometry args={[w + 0.06, Math.max(h, 0.1) + 0.06, t + 0.08]} />
            </mesh>
        )
    }

    return (
        <group
            position={[wall.a.x / 1000, yOffset, wall.a.y / 1000]}
            rotation={[0, angle, 0]}
            onClick={clickHandler(item, onSelect)}
            onPointerOver={event => {
                event.stopPropagation()
                onHover(item)
            }}
            onPointerOut={() => onHover(null)}
        >
            {parts}
        </group>
    )
})

OpeningMesh.displayName = 'OpeningMesh'

interface RoomFloorProps extends InteractionProps {
    room: Room
    polygon: Array<{ x: number, y: number }>
    selected: boolean
    hovered: boolean
    highlighted: boolean
}

const RoomFloor = memo(({ room, polygon, selected, hovered, highlighted, onSelect, onHover }: RoomFloorProps): ReactNode => {
    const geometry = useMemo(() => planShapeGeometry(polygon), [polygon])
    const material = useMemo(() => finishMaterial(room.floorMaterial, 0.8), [room.floorMaterial])
    const item: SelectionItem = { kind: 'room', id: room.id }

    useEffect(() => () => geometry.dispose(), [geometry])

    return (
        <group>
            <mesh
                geometry={geometry}
                material={material}
                position={[0, 0.004, 0]}
                receiveShadow
                onClick={clickHandler(item, onSelect)}
                onPointerOver={event => {
                    event.stopPropagation()
                    onHover(item)
                }}
                onPointerOut={() => onHover(null)}
            />
            {(selected || hovered || highlighted) && (
                <mesh geometry={geometry} material={highlighted ? highlightMat() : selectionMat()} position={[0, 0.012, 0]} renderOrder={2} />
            )}
        </group>
    )
})

RoomFloor.displayName = 'RoomFloor'

const FlatPolygon = ({ polygon, material, y }: { polygon: Array<{ x: number, y: number }>, material: THREE.Material, y: number }): ReactNode => {
    const geometry = useMemo(() => planShapeGeometry(polygon), [polygon])
    useEffect(() => () => geometry.dispose(), [geometry])
    return <mesh geometry={geometry} material={material} position={[0, y, 0]} receiveShadow />
}

const Slab = ({ outline, depth, material }: { outline: Array<{ x: number, y: number }>, depth: number, material: THREE.Material }): ReactNode => {
    const geometry = useMemo(() => planExtrudeGeometry(outline, depth), [outline, depth])
    useEffect(() => () => geometry.dispose(), [geometry])
    return <mesh geometry={geometry} material={material} position={[0, -depth, 0]} castShadow receiveShadow />
}

interface FloorMeshesProps extends InteractionProps {
    project: Project
    floor: Floor
    elevation: number
    isGround: boolean
    isTop: boolean
    wallDisplay: WallDisplayMode
    selection: SelectionItem[]
    hover: SelectionItem | null
    highlightRooms: string[]
    highlightOpenings: string[]
    showLabels: boolean
    showRoof: boolean
}

export const FloorMeshes = memo(({ project, floor, elevation, isGround, isTop, wallDisplay, selection, hover, highlightRooms, highlightOpenings, showLabels, showRoof, onSelect, onHover }: FloorMeshesProps): ReactNode => {
    const geometry = getFloorGeometry(floor)
    const cut = cutHeightFor(wallDisplay)
    const slabDepth = isGround ? GROUND_DROP : floor.slabThickness / 1000
    const slabMaterial = mat(isGround ? '#d6cdbd' : '#bcb4a7', 0.9)
    const unassignedMaterial = mat('#d8d0c2', 0.9)
    const wallsById = useMemo(() => new Map(floor.walls.map(wall => [wall.id, wall])), [floor.walls])
    const openingsByWall = useMemo(() => {
        const map = new Map<string, Opening[]>()
        for (const opening of floor.openings) {
            const list = map.get(opening.wallId) ?? []
            list.push(opening)
            map.set(opening.wallId, list)
        }
        return map
    }, [floor.openings])
    const ceilingY = (floor.height - floor.slabThickness) / 1000

    return (
        <group position={[0, elevation, 0]}>
            {geometry.outlines.map((outline, index) => <Slab key={`slab-${index}`} outline={outline} depth={slabDepth} material={slabMaterial} />)}

            {geometry.unassigned.map((face, index) => <FlatPolygon key={`u-${index}`} polygon={face} material={unassignedMaterial} y={0.003} />)}

            {floor.rooms.map(room => {
                const polygon = geometry.rooms.get(room.id)?.polygon
                if (!polygon) return null

                return (
                    <RoomFloor
                        key={room.id}
                        room={room}
                        polygon={polygon}
                        selected={isSel(selection, 'room', room.id)}
                        hovered={hover?.kind === 'room' && hover.id === room.id}
                        highlighted={highlightRooms.includes(room.id)}
                        onSelect={onSelect}
                        onHover={onHover}
                    />
                )
            })}

            {floor.walls.map(wall => (
                <WallMesh
                    key={wall.id}
                    wall={wall}
                    openings={openingsByWall.get(wall.id) ?? NO_OPENINGS}
                    extents={geometry.extents.get(wall.id)}
                    floorHeight={floor.height}
                    cut={cut}
                    selected={isSel(selection, 'wall', wall.id)}
                    hovered={hover?.kind === 'wall' && hover.id === wall.id}
                    yOffset={isGround && wall.kind === 'compound' ? -GROUND_DROP : 0}
                    onSelect={onSelect}
                    onHover={onHover}
                />
            ))}

            {floor.openings.map(opening => {
                const wall = wallsById.get(opening.wallId)
                if (!wall || wall.hidden) return null

                return (
                    <OpeningMesh
                        key={opening.id}
                        wall={wall}
                        opening={opening}
                        cut={cut}
                        selected={isSel(selection, 'opening', opening.id)}
                        highlighted={highlightOpenings.includes(opening.id)}
                        yOffset={isGround && wall.kind === 'compound' ? -GROUND_DROP : 0}
                        onSelect={onSelect}
                        onHover={onHover}
                    />
                )
            })}

            {wallDisplay === 'full' && floor.rooms.map(room => {
                const polygon = geometry.rooms.get(room.id)?.polygon
                if (!polygon || room.ceilingType === 'none') return null

                const drop = room.ceilingType === 'false-ceiling' ? 0.3 : 0
                return <FlatPolygon key={`c-${room.id}`} polygon={polygon} material={mat(room.ceilingColor, 0.95, 0, { side: THREE.DoubleSide })} y={ceilingY - drop} />
            })}

            {isTop && showRoof && wallDisplay === 'full' && geometry.footprint && <Roof project={project} footprint={geometry.footprint} y={floor.height / 1000} slab={floor.slabThickness / 1000} />}

            {showLabels && wallDisplay !== 'full' && (
                <RoomLabels
                    items={floor.rooms.flatMap(room => {
                        if (!geometry.rooms.get(room.id)?.polygon) return []
                        const typeLabel = getRoomTypeInfo(room.type).label
                        return [{
                            id: room.id,
                            position: [room.anchor.x / 1000, 0.08, room.anchor.y / 1000] as [number, number, number],
                            name: room.name,
                            sub: typeLabel === room.name ? '' : typeLabel
                        }]
                    })}
                />
            )}
        </group>
    )
})

FloorMeshes.displayName = 'FloorMeshes'

const NO_OPENINGS: Opening[] = []

const Roof = ({ project, footprint, y, slab }: { project: Project, footprint: Array<{ x: number, y: number }>, y: number, slab: number }): ReactNode => {
    const style = project.site.roofStyle
    const color = project.site.roofColor
    const box = bbox(footprint)
    const geometry = useMemo(() => {
        if (style === 'hip' || style === 'gable') return roofGeometry(box.minX / 1000, box.minY / 1000, box.maxX / 1000, box.maxY / 1000, style)
        return null
    }, [style, box.minX, box.minY, box.maxX, box.maxY])

    useEffect(() => () => geometry?.dispose(), [geometry])

    if (geometry) {
        return <mesh geometry={geometry} material={mat(color, 0.8, 0, { side: THREE.DoubleSide })} position={[0, y, 0]} castShadow receiveShadow />
    }

    return (
        <group position={[0, y, 0]}>
            <Slab outline={footprint} depth={slab} material={mat(color, 0.85)} />
            {style === 'parapet' && <ParapetRing footprint={footprint} color={color} />}
        </group>
    )
}

const ParapetRing = ({ footprint, color }: { footprint: Array<{ x: number, y: number }>, color: string }): ReactNode => (
    <group>
        {footprint.map((point, index) => {
            const next = footprint[(index + 1) % footprint.length]
            const length = Math.hypot(next.x - point.x, next.y - point.y) / 1000
            const angle = -Math.atan2(next.y - point.y, next.x - point.x)
            return (
                <mesh key={index} position={[(point.x + next.x) / 2000, 0.45, (point.y + next.y) / 2000]} rotation={[0, angle, 0]} material={mat(color, 0.85)} castShadow>
                    <boxGeometry args={[length, 0.9, 0.12]} />
                </mesh>
            )
        })}
    </group>
)
