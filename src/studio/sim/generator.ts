import type {
    Direction8,
    Floor,
    Opening,
    PlacedObject,
    Project,
    PropertyType,
    Room,
    RoomType,
    Vec2,
    Wall,
    ZoneId
} from '@/studio/model/types'
import type { FurnishStyle } from '@/studio/sim/autofurnish'
import type { PropertyTemplate, ZoneStacks } from '@/studio/sim/templates'
import type { Rng } from '@/studio/sim/rng'

import { defaultMaterials, getAsset } from '@/studio/assets/catalog'
import { pointInPolygon } from '@/studio/geometry/polygon'
import { distanceToLine, projectParam } from '@/studio/geometry/segment'
import { cross, sub } from '@/studio/geometry/vec'
import { clampOpeningOffset, openingFits, wallDirection, wallLength, wallsAlongPolygon } from '@/studio/geometry/walls'
import {
    createFloor,
    createOpening,
    createProject,
    createRoom,
    createWall,
    DEFAULTS,
    floorName,
    rectPolygon,
    uid
} from '@/studio/model/factory'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { MM_PER_FOOT } from '@/studio/model/units'
import { rotationFacing } from '@/studio/store/actions'
import { direction8FromBearing } from '@/studio/vastu/directions'
import { eastVector, northVector } from '@/studio/vastu/frame'
import { analyseProject } from '@/studio/vastu/engine'
import { planFurnishing } from '@/studio/sim/autofurnish'
import { createRng, int, pick, range, shuffle } from '@/studio/sim/rng'
import { ROOM_WEIGHTS, TEMPLATES } from '@/studio/sim/templates'

export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'

export type LayoutIntent = 'normal' | 'vastu' | 'doshas' | 'remedies' | 'challenge'

export interface GenerateOptions {
    template: Exclude<PropertyType, 'custom'>
    intent: LayoutIntent
    difficulty: Difficulty
    seed: number
    furnish: boolean
    style?: FurnishStyle
    northAngle?: number | null
    plotWidth?: number | null
    plotDepth?: number | null
    floors?: number | null
}

export interface GenerateResult {
    project: Project
    intended: string[]
    seed: number
}

interface Rect {
    x: number
    y: number
    w: number
    h: number
}

interface PlannedRoom {
    rect: Rect
    type: RoomType
    zone: ZoneId
}

interface DoshaOp {
    id: string
    label: string
    kind: 'layout' | 'entrance' | 'object' | 'site'
    applies: (template: PropertyTemplate, stacks: ZoneStacks[]) => boolean
}

const hasType = (stacks: ZoneStacks[], type: RoomType) => stacks.some(stack => Object.values(stack).some(list => list?.includes(type)))

const DOSHA_OPS: DoshaOp[] = [
    { id: 'kitchen-ne', label: 'Kitchen moved to the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'kitchen') },
    { id: 'toilet-ne', label: 'Toilet moved to the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'toilet') },
    { id: 'master-ne', label: 'Master bedroom moved to the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'master-bedroom') },
    { id: 'kitchen-sw', label: 'Kitchen moved to the South-West', kind: 'layout', applies: (_, s) => hasType(s, 'kitchen') && hasType(s, 'master-bedroom') },
    { id: 'puja-s', label: 'Puja room moved to the South', kind: 'layout', applies: (_, s) => hasType(s, 'puja') },
    { id: 'stair-ne', label: 'Staircase moved to the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'staircase') },
    { id: 'stair-c', label: 'Staircase moved to the centre', kind: 'layout', applies: (_, s) => hasType(s, 'staircase') },
    { id: 'toilet-c', label: 'Toilet over the Brahmasthan', kind: 'layout', applies: (_, s) => hasType(s, 'toilet') && s.some(stack => stack.C) },
    { id: 'store-ne', label: 'Store room in the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'store') },
    { id: 'cabin-ne', label: 'Owner cabin in the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'cabin') },
    { id: 'generator-ne', label: 'Generator room in the North-East', kind: 'layout', applies: (_, s) => hasType(s, 'generator') },
    { id: 'entrance-sw', label: 'Main entrance in the South-West', kind: 'entrance', applies: () => true },
    { id: 'bed-north', label: 'Bed placed with the head to the North', kind: 'object', applies: (_, s) => hasType(s, 'master-bedroom') || hasType(s, 'bedroom') },
    { id: 'stove-west', label: 'Cooking range turned away from the East', kind: 'object', applies: (_, s) => hasType(s, 'kitchen') },
    { id: 'heavy-ne', label: 'Heavy wardrobe placed in the North-East', kind: 'object', applies: () => true },
    { id: 'fountain-se', label: 'Water fountain in the South-East', kind: 'object', applies: t => !t.commercial || t.id === 'office' },
    { id: 'mirror-south', label: 'Mirror hung on the South wall', kind: 'object', applies: (_, s) => hasType(s, 'master-bedroom') || hasType(s, 'bedroom') },
    { id: 'horses-north', label: 'Seven horses painting on the North wall', kind: 'object', applies: (_, s) => hasType(s, 'living') || hasType(s, 'reception') },
    { id: 'cactus-indoors', label: 'Cactus kept indoors', kind: 'object', applies: (_, s) => hasType(s, 'living') || hasType(s, 'reception') },
    { id: 'safe-south', label: 'Safe opening towards the South', kind: 'object', applies: (_, s) => hasType(s, 'cabin') || hasType(s, 'accounts') || hasType(s, 'master-bedroom') },
    { id: 'tank-ne', label: 'Overhead tank in the North-East', kind: 'site', applies: t => t.siteObjects.some(object => object.asset === 'overhead-tank') },
    { id: 'sump-sw', label: 'Underground water in the South-West', kind: 'site', applies: t => t.siteObjects.some(object => object.asset === 'sump' || object.asset === 'borewell') || !t.commercial }
]

const TARGETS: Record<Difficulty, [number, number]> = {
    beginner: [2, 3],
    intermediate: [5, 8],
    advanced: [8, 11],
    expert: [10, 14]
}

const swapZones = (stack: ZoneStacks, a: ZoneId, b: ZoneId) => {
    const temp = stack[a]
    stack[a] = stack[b]
    stack[b] = temp
}

const zoneOfType = (stack: ZoneStacks, type: RoomType): ZoneId | null => {
    for (const [zone, list] of Object.entries(stack)) {
        if (list?.includes(type)) return zone as ZoneId
    }
    return null
}

const applyLayoutOp = (op: string, stacks: ZoneStacks[]) => {
    const swapType = (type: RoomType, target: ZoneId) => {
        for (const stack of stacks) {
            const from = zoneOfType(stack, type)
            if (from && from !== target) swapZones(stack, from, target)
        }
    }

    if (op === 'kitchen-ne') swapType('kitchen', 'NE')
    if (op === 'toilet-ne') {
        const stack = stacks.find(entry => zoneOfType(entry, 'toilet'))
        if (stack) {
            const from = zoneOfType(stack, 'toilet')
            if (from && from !== 'NE') swapZones(stack, from, 'NE')
        }
    }
    if (op === 'master-ne') swapType('master-bedroom', 'NE')
    if (op === 'kitchen-sw') swapType('kitchen', 'SW')
    if (op === 'puja-s') swapType('puja', 'S')
    if (op === 'stair-ne') swapType('staircase', 'NE')
    if (op === 'stair-c') swapType('staircase', 'C')
    if (op === 'toilet-c') {
        const stack = stacks.find(entry => zoneOfType(entry, 'toilet') && entry.C)
        if (stack) {
            const from = zoneOfType(stack, 'toilet')
            if (from && from !== 'C') swapZones(stack, from, 'C')
        }
    }
    if (op === 'store-ne') swapType('store', 'NE')
    if (op === 'cabin-ne') swapType('cabin', 'NE')
    if (op === 'generator-ne') swapType('generator', 'NE')
}

const proportions = (rng: Rng, count: 2 | 3): number[] => {
    if (count === 2) {
        const a = range(rng, 0.44, 0.56)
        return [a, 1 - a]
    }

    const a = range(rng, 0.29, 0.37)
    const c = range(rng, 0.29, 0.37)
    return [a, 1 - a - c, c]
}

const cellBoundaries = (start: number, size: number, shares: number[]): number[] => {
    const result = [start]
    let cursor = start
    for (const share of shares) {
        cursor += size * share
        result.push(Math.round(cursor / 10) * 10)
    }
    result[result.length - 1] = start + size
    return result
}

const compassZone = (centre: Vec2, point: Vec2, northAngle: number, isCentreCell: boolean): ZoneId => {
    if (isCentreCell) return 'C'
    const north = northVector(northAngle)
    const east = eastVector(northAngle)
    const d = sub(point, centre)
    const bearing = (Math.atan2(d.x * east.x + d.y * east.y, d.x * north.x + d.y * north.y) * 180) / Math.PI
    return direction8FromBearing(bearing)
}

const splitRect = (rect: Rect, types: RoomType[]): Rect[] => {
    if (types.length <= 1) return [rect]

    const weights = types.map(type => ROOM_WEIGHTS[type] ?? 1)
    const total = weights.reduce((sum, value) => sum + value, 0)
    const horizontal = rect.w >= rect.h
    const result: Rect[] = []
    let cursor = horizontal ? rect.x : rect.y

    types.forEach((_, index) => {
        const share = weights[index] / total
        const length = Math.round(((horizontal ? rect.w : rect.h) * share) / 10) * 10
        const isLast = index === types.length - 1
        const end = isLast ? (horizontal ? rect.x + rect.w : rect.y + rect.h) : cursor + length

        result.push(horizontal
            ? { x: cursor, y: rect.y, w: end - cursor, h: rect.h }
            : { x: rect.x, y: cursor, w: rect.w, h: end - cursor })

        cursor = end
    })

    return result
}

const rectCentre = (rect: Rect): Vec2 => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 })

const sharedEdge = (a: Rect, b: Rect): { a: Vec2, b: Vec2 } | null => {
    const tolerance = 2

    if (Math.abs(a.x + a.w - b.x) < tolerance || Math.abs(b.x + b.w - a.x) < tolerance) {
        const x = Math.abs(a.x + a.w - b.x) < tolerance ? b.x : a.x
        const y0 = Math.max(a.y, b.y)
        const y1 = Math.min(a.y + a.h, b.y + b.h)
        if (y1 - y0 >= 950) return { a: { x, y: y0 }, b: { x, y: y1 } }
    }

    if (Math.abs(a.y + a.h - b.y) < tolerance || Math.abs(b.y + b.h - a.y) < tolerance) {
        const y = Math.abs(a.y + a.h - b.y) < tolerance ? b.y : a.y
        const x0 = Math.max(a.x, b.x)
        const x1 = Math.min(a.x + a.w, b.x + b.w)
        if (x1 - x0 >= 950) return { a: { x: x0, y }, b: { x: x1, y } }
    }

    return null
}

const wallAt = (walls: Wall[], point: Vec2): Wall | null => {
    let best: { wall: Wall, d: number } | null = null

    for (const wall of walls) {
        if (wall.kind === 'compound') continue
        const t = projectParam(point, wall.a, wall.b)
        if (t < -0.001 || t > 1.001) continue
        const d = distanceToLine(point, wall.a, wall.b)
        if (d < 4 && (!best || d < best.d)) best = { wall, d }
    }

    return best?.wall ?? null
}

const addDoor = (floor: Floor, edge: { a: Vec2, b: Vec2 }, intoRoom: Vec2, kind: 'door' | 'opening', width: number, extra: Partial<Opening> = {}): Opening | null => {
    const middle = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
    const wall = wallAt(floor.walls, middle)
    if (!wall) return null

    const length = wallLength(wall)
    const edgeLength = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y)
    const doorWidth = Math.min(width, edgeLength - 300)
    if (doorWidth < 600) return null

    const rawOffset = projectParam(middle, wall.a, wall.b) * length
    const side: 'A' | 'B' = cross(wallDirection(wall), sub(intoRoom, wall.a)) >= 0 ? 'A' : 'B'
    const opening = createOpening(wall.id, kind, 0, { width: doorWidth, swing: side, hinge: 'start', ...extra })
    opening.offset = Math.round(clampOpeningOffset(wall, doorWidth, rawOffset))

    if (!openingFits(wall, floor.openings, opening)) return null

    floor.openings.push(opening)
    return opening
}

const CIRCULATION: RoomType[] = ['hall', 'passage', 'foyer', 'lobby', 'living', 'reception', 'workstations', 'courtyard', 'retail', 'production', 'dining']

const uniqueName = (taken: Set<string>, type: RoomType): string => {
    const base = getRoomTypeInfo(type).defaultName
    if (!taken.has(base)) {
        taken.add(base)
        return base
    }
    let index = 2
    while (taken.has(`${base} ${index}`)) index++
    const name = `${base} ${index}`
    taken.add(name)
    return name
}

interface FloorBuild {
    floor: Floor
    planned: PlannedRoom[]
    rooms: Array<{ room: Room, rect: Rect }>
}

const buildFloor = (level: number, stacks: ZoneStacks, cells: Array<{ rect: Rect, zone: ZoneId }>, outline: Vec2[], buildingRect: Rect, cutZone: ZoneId | null): FloorBuild => {
    const floor = createFloor(level)
    const planned: PlannedRoom[] = []

    for (const cell of cells) {
        if (cutZone && cell.zone === cutZone) continue
        const types = stacks[cell.zone]
        if (!types || !types.length) continue

        const rects = splitRect(cell.rect, types)
        rects.forEach((rect, index) => planned.push({ rect, type: types[index], zone: cell.zone }))
    }

    let merged = true
    while (merged) {
        merged = false
        outer: for (let i = 0; i < planned.length; i++) {
            for (let j = i + 1; j < planned.length; j++) {
                const a = planned[i]
                const b = planned[j]
                if (a.type !== b.type || !['retail', 'workstations', 'production', 'raw-material', 'courtyard'].includes(a.type)) continue

                const sameRow = Math.abs(a.rect.y - b.rect.y) < 2 && Math.abs(a.rect.h - b.rect.h) < 2 && (Math.abs(a.rect.x + a.rect.w - b.rect.x) < 2 || Math.abs(b.rect.x + b.rect.w - a.rect.x) < 2)
                const sameCol = Math.abs(a.rect.x - b.rect.x) < 2 && Math.abs(a.rect.w - b.rect.w) < 2 && (Math.abs(a.rect.y + a.rect.h - b.rect.y) < 2 || Math.abs(b.rect.y + b.rect.h - a.rect.y) < 2)

                if (!sameRow && !sameCol) continue

                const x = Math.min(a.rect.x, b.rect.x)
                const y = Math.min(a.rect.y, b.rect.y)
                const rect = sameRow
                    ? { x, y, w: a.rect.w + b.rect.w, h: a.rect.h }
                    : { x, y, w: a.rect.w, h: a.rect.h + b.rect.h }

                planned.splice(j, 1)
                planned[i] = { ...a, rect }
                merged = true
                break outer
            }
        }
    }

    floor.walls = wallsAlongPolygon([], outline, 'exterior')

    for (const room of planned) {
        floor.walls.push(...wallsAlongPolygon(floor.walls, rectPolygon(room.rect.x, room.rect.y, room.rect.w, room.rect.h), 'interior'))
    }

    const taken = new Set<string>()
    const rooms = planned.map(entry => {
        const room = createRoom(rectCentre(entry.rect), entry.type, uniqueName(taken, entry.type))
        return { room, rect: entry.rect }
    })

    floor.rooms = rooms.map(entry => entry.room)

    const hubIndex = (() => {
        for (const type of CIRCULATION) {
            const index = rooms.findIndex(entry => entry.room.type === type)
            if (index >= 0) return index
        }
        return 0
    })()

    const connected = new Set<number>([hubIndex])
    const queue = [hubIndex]

    while (queue.length) {
        const current = queue.shift()!
        const neighbours = rooms
            .map((entry, index) => ({ index, edge: sharedEdge(rooms[current].rect, entry.rect) }))
            .filter(entry => entry.index !== current && entry.edge && !connected.has(entry.index))
            .sort((a, b) => (CIRCULATION.includes(rooms[b.index].room.type) ? 1 : 0) - (CIRCULATION.includes(rooms[a.index].room.type) ? 1 : 0))

        for (const neighbour of neighbours) {
            const target = rooms[neighbour.index]
            const open = CIRCULATION.includes(target.room.type) && CIRCULATION.includes(rooms[current].room.type) && target.room.type !== 'retail'
            const wet = target.room.type === 'toilet' || target.room.type === 'bathroom'
            const door = addDoor(floor, neighbour.edge!, rectCentre(target.rect), open ? 'opening' : 'door', open ? 1500 : wet ? 750 : 900)

            if (door) {
                connected.add(neighbour.index)
                queue.push(neighbour.index)
            }
        }
    }

    for (let index = 0; index < rooms.length; index++) {
        if (connected.has(index)) continue

        for (const other of connected) {
            const edge = sharedEdge(rooms[index].rect, rooms[other].rect)
            if (!edge) continue
            const door = addDoor(floor, edge, rectCentre(rooms[index].rect), 'door', 800)
            if (door) {
                connected.add(index)
                break
            }
        }
    }

    for (const entry of rooms) {
        const info = getRoomTypeInfo(entry.room.type)
        if (!info.habitable && !info.wet && entry.room.type !== 'kitchen' && entry.room.type !== 'puja' && entry.room.type !== 'staircase') continue

        const edges = [
            { a: { x: entry.rect.x, y: entry.rect.y }, b: { x: entry.rect.x + entry.rect.w, y: entry.rect.y } },
            { a: { x: entry.rect.x + entry.rect.w, y: entry.rect.y }, b: { x: entry.rect.x + entry.rect.w, y: entry.rect.y + entry.rect.h } },
            { a: { x: entry.rect.x, y: entry.rect.y + entry.rect.h }, b: { x: entry.rect.x + entry.rect.w, y: entry.rect.y + entry.rect.h } },
            { a: { x: entry.rect.x, y: entry.rect.y }, b: { x: entry.rect.x, y: entry.rect.y + entry.rect.h } }
        ].filter(edge => {
            const middle = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
            return Math.abs(middle.x - buildingRect.x) < 3 || Math.abs(middle.x - (buildingRect.x + buildingRect.w)) < 3 || Math.abs(middle.y - buildingRect.y) < 3 || Math.abs(middle.y - (buildingRect.y + buildingRect.h)) < 3 || !pointInPolygon({ x: middle.x + 1, y: middle.y + 1 }, outline) || !pointInPolygon({ x: middle.x - 1, y: middle.y - 1 }, outline)
        }).sort((a, b) => Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y) - Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y))

        const edge = edges[0]
        if (!edge) continue

        const middle = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
        const wall = wallAt(floor.walls, middle)
        if (!wall) continue

        const edgeLength = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y)
        const wet = info.wet && entry.room.type !== 'kitchen'
        const width = wet ? 600 : Math.min(1500, Math.max(900, edgeLength - 900))
        if (edgeLength < width + 400) continue

        const window = createOpening(wall.id, 'window', 0, wet
            ? { style: 'ventilator', width, height: DEFAULTS.ventilatorHeight, sill: DEFAULTS.ventilatorSill }
            : { width })

        window.offset = Math.round(clampOpeningOffset(wall, width, projectParam(middle, wall.a, wall.b) * wallLength(wall)))
        if (openingFits(wall, floor.openings, window)) floor.openings.push(window)
    }

    return { floor, planned, rooms }
}

const outlineFor = (rect: Rect, cells: Array<{ rect: Rect, zone: ZoneId }>, cutZone: ZoneId | null): Vec2[] => {
    const full = rectPolygon(rect.x, rect.y, rect.w, rect.h)
    if (!cutZone) return full

    const cut = cells.find(cell => cell.zone === cutZone)
    if (!cut) return full

    const c = cut.rect
    const atLeft = Math.abs(c.x - rect.x) < 2
    const atTop = Math.abs(c.y - rect.y) < 2
    const x0 = rect.x
    const y0 = rect.y
    const x1 = rect.x + rect.w
    const y1 = rect.y + rect.h

    if (atLeft && atTop) return [{ x: c.x + c.w, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: c.y + c.h }, { x: c.x + c.w, y: c.y + c.h }]
    if (!atLeft && atTop) return [{ x: x0, y: y0 }, { x: c.x, y: y0 }, { x: c.x, y: c.y + c.h }, { x: x1, y: c.y + c.h }, { x: x1, y: y1 }, { x: x0, y: y1 }]
    if (atLeft && !atTop) return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: c.x + c.w, y: y1 }, { x: c.x + c.w, y: c.y }, { x: x0, y: c.y }]

    return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: c.y }, { x: c.x, y: c.y }, { x: c.x, y: y1 }, { x: x0, y: y1 }]
}

const directionVector = (bearing: number, northAngle: number): Vec2 => {
    const north = northVector(northAngle)
    const east = eastVector(northAngle)
    const r = (bearing * Math.PI) / 180
    return { x: north.x * Math.cos(r) + east.x * Math.sin(r), y: north.y * Math.cos(r) + east.y * Math.sin(r) }
}

const ZONE_BEARING: Record<Direction8, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 }

const placeSiteObject = (assetId: string, zone: ZoneId, plot: Rect, building: Rect, northAngle: number, rng: Rng): PlacedObject | null => {
    const asset = getAsset(assetId)
    if (!asset || zone === 'C') return null

    const centre = rectCentre(building)
    const direction = directionVector(ZONE_BEARING[zone as Direction8], northAngle)
    const size = { ...asset.size }

    if (assetId === 'lawn') {
        size.w = Math.max(1500, Math.min(4000, plot.w * 0.25))
        size.d = Math.max(1000, Math.min(2500, plot.h * 0.12))
    }

    const footprint = Math.max(size.w, size.d) / 2 + 250

    for (let step = 0; step < 40; step++) {
        const distance = step * 250
        const point = { x: centre.x + direction.x * distance, y: centre.y + direction.y * distance }
        const insideBuilding = point.x > building.x - footprint && point.x < building.x + building.w + footprint && point.y > building.y - footprint && point.y < building.y + building.h + footprint
        const insidePlot = point.x > plot.x + footprint && point.x < plot.x + plot.w - footprint && point.y > plot.y + footprint && point.y < plot.y + plot.h - footprint

        if (!insideBuilding && insidePlot) {
            return {
                id: uid('obj'),
                assetId,
                name: asset.name,
                position: { x: Math.round(point.x + (rng() - 0.5) * 200), y: Math.round(point.y + (rng() - 0.5) * 200) },
                elevation: 0,
                rotation: 0,
                size,
                materials: defaultMaterials(asset),
                wallId: null
            }
        }

        if (!insidePlot && distance > 0) break
    }

    return null
}

const roofObject = (assetId: string, zone: ZoneId, building: Rect, northAngle: number, floorHeight: number): PlacedObject | null => {
    const asset = getAsset(assetId)
    if (!asset || zone === 'C') return null

    const centre = rectCentre(building)
    const direction = directionVector(ZONE_BEARING[zone as Direction8], northAngle)
    const reach = Math.min(building.w, building.h) * 0.36

    return {
        id: uid('obj'),
        assetId,
        name: asset.name,
        position: { x: Math.round(centre.x + direction.x * reach), y: Math.round(centre.y + direction.y * reach) },
        elevation: floorHeight,
        rotation: 0,
        size: { ...asset.size },
        materials: defaultMaterials(asset),
        wallId: null
    }
}

const findRoom = (build: FloorBuild, types: RoomType[]): { room: Room, rect: Rect } | null => build.rooms.find(entry => types.includes(entry.room.type)) ?? null

const wallSidePlacement = (rect: Rect, inward: Vec2, objectDepth: number, objectWidth: number): Vec2 => {
    const centre = rectCentre(rect)
    const halfW = rect.w / 2 - 130 - objectDepth / 2
    const halfH = rect.h / 2 - 130 - objectDepth / 2
    void objectWidth
    return { x: centre.x - inward.x * halfW, y: centre.y - inward.y * halfH }
}

const sideFacing = (direction: Direction8, northAngle: number): Vec2 => {
    const vector = directionVector(ZONE_BEARING[direction], northAngle)
    const candidates = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]
    return candidates.reduce((best, candidate) => (candidate.x * vector.x + candidate.y * vector.y) > (best.x * vector.x + best.y * vector.y) ? candidate : best)
}

const objectDoshas = (ops: string[], project: Project, builds: FloorBuild[], northAngle: number, rng: Rng, style: FurnishStyle) => {
    const ground = builds[0]
    const groundFloor = ground.floor

    for (const op of ops) {
        if (op === 'heavy-ne') {
            const northEast = directionVector(45, northAngle)
            const minX = Math.min(...ground.rooms.map(entry => entry.rect.x))
            const maxX = Math.max(...ground.rooms.map(entry => entry.rect.x + entry.rect.w))
            const minY = Math.min(...ground.rooms.map(entry => entry.rect.y))
            const maxY = Math.max(...ground.rooms.map(entry => entry.rect.y + entry.rect.h))
            const buildingCentre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
            const target = ground.rooms
                .filter(entry => !['toilet', 'bathroom', 'staircase'].includes(entry.room.type))
                .sort((a, b) => {
                    const ca = rectCentre(a.rect)
                    const cb = rectCentre(b.rect)
                    return ((cb.x - buildingCentre.x) * northEast.x + (cb.y - buildingCentre.y) * northEast.y) - ((ca.x - buildingCentre.x) * northEast.x + (ca.y - buildingCentre.y) * northEast.y)
                })[0]
            const asset = getAsset('bookshelf')
            if (!target || !asset) continue

            const towardWall = sideFacing('NE', northAngle)
            const centre = rectCentre(target.rect)
            const half = { x: target.rect.w / 2 - 140 - asset.size.d / 2, y: target.rect.h / 2 - 140 - asset.size.d / 2 }
            const along = { x: -towardWall.y, y: towardWall.x }
            const slide = { x: target.rect.w / 2 - 160 - asset.size.w / 2, y: target.rect.h / 2 - 160 - asset.size.w / 2 }
            const sign = (along.x * northEast.x + along.y * northEast.y) >= 0 ? 1 : -1
            const position = {
                x: Math.round(centre.x + towardWall.x * half.x + along.x * slide.x * sign),
                y: Math.round(centre.y + towardWall.y * half.y + along.y * slide.y * sign)
            }

            groundFloor.objects.push({ id: uid('obj'), assetId: 'bookshelf', name: 'Heavy bookshelf', position, elevation: 0, rotation: rotationFacing({ x: -towardWall.x, y: -towardWall.y }), size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
            continue
        }

        if (op === 'bed-north' || op === 'stove-west' || op === 'safe-south') {
            const types: RoomType[] = op === 'stove-west' ? ['kitchen'] : op === 'safe-south' ? ['cabin', 'accounts', 'master-bedroom'] : ['master-bedroom', 'bedroom']
            const build = builds.find(entry => findRoom(entry, types)) ?? ground
            const target = findRoom(build, types)
            if (!target) continue

            const polygon = rectPolygon(target.rect.x, target.rect.y, target.rect.w, target.rect.h)
            build.floor.objects = build.floor.objects.filter(object => !pointInPolygon(object.position, polygon))
            const result = planFurnishing(project, build.floor, { style, budget: 'standard', vastu: 'violate', includeDecor: false, roomIds: [target.room.id], rng })
            build.floor.objects.push(...result.objects)

            if (op === 'safe-south' && !result.objects.some(object => object.assetId === 'cash-locker')) {
                const inward = sideFacing('N', northAngle)
                const asset = getAsset('cash-locker')!
                const position = wallSidePlacement(target.rect, inward, asset.size.d, asset.size.w)
                build.floor.objects.push({ id: uid('obj'), assetId: 'cash-locker', name: asset.name, position, elevation: 0, rotation: rotationFacing({ x: -inward.x, y: -inward.y }), size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
            }
            continue
        }

        if (op === 'fountain-se' || op === 'cactus-indoors') {
            const assetId = op === 'fountain-se' ? 'water-fountain' : 'cactus'
            const asset = getAsset(assetId)!
            const southEast = directionVector(135, northAngle)
            const buildingCentre = {
                x: (Math.min(...ground.rooms.map(entry => entry.rect.x)) + Math.max(...ground.rooms.map(entry => entry.rect.x + entry.rect.w))) / 2,
                y: (Math.min(...ground.rooms.map(entry => entry.rect.y)) + Math.max(...ground.rooms.map(entry => entry.rect.y + entry.rect.h))) / 2
            }
            const target = op === 'fountain-se'
                ? ground.rooms
                    .filter(entry => !['toilet', 'bathroom', 'store', 'staircase'].includes(entry.room.type))
                    .sort((a, b) => {
                        const ca = rectCentre(a.rect)
                        const cb = rectCentre(b.rect)
                        return ((cb.x - buildingCentre.x) * southEast.x + (cb.y - buildingCentre.y) * southEast.y) - ((ca.x - buildingCentre.x) * southEast.x + (ca.y - buildingCentre.y) * southEast.y)
                    })[0]
                : findRoom(ground, ['living', 'reception']) ?? ground.rooms[0]
            if (!target) continue

            const direction = op === 'fountain-se' ? directionVector(135, northAngle) : { x: 0, y: 0 }
            const centre = rectCentre(target.rect)
            const position = {
                x: Math.round(centre.x + direction.x * (target.rect.w / 2 - 450)),
                y: Math.round(centre.y + direction.y * (target.rect.h / 2 - 450))
            }

            groundFloor.objects.push({ id: uid('obj'), assetId, name: asset.name, position, elevation: 0, rotation: 0, size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
            continue
        }

        if (op === 'mirror-south' || op === 'horses-north') {
            const assetId = op === 'mirror-south' ? 'mirror' : 'seven-horse-painting'
            const types: RoomType[] = op === 'mirror-south' ? ['master-bedroom', 'bedroom'] : ['living', 'reception', 'dining']
            const build = builds.find(entry => findRoom(entry, types)) ?? ground
            const target = findRoom(build, types)
            const asset = getAsset(assetId)!
            if (!target) continue

            const wallSide = op === 'mirror-south' ? 'S' : 'N'
            const towardWall = sideFacing(wallSide, northAngle)
            const inward = { x: -towardWall.x, y: -towardWall.y }
            const centre = rectCentre(target.rect)
            const half = { x: target.rect.w / 2 - 60 - asset.size.d / 2, y: target.rect.h / 2 - 60 - asset.size.d / 2 }
            const position = { x: Math.round(centre.x + towardWall.x * half.x), y: Math.round(centre.y + towardWall.y * half.y) }

            build.floor.objects.push({ id: uid('obj'), assetId, name: asset.name, position, elevation: asset.elevation ?? 1200, rotation: rotationFacing(inward), size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
        }
    }
}

/**
 * Generates a valid, editable property from a template: rooms on a proportioned
 * grid rotated to a random North, shared walls, connected doors, windows on
 * outside walls, furniture and site services, with intentional doshas when asked.
 */
export const generateScenario = (options: GenerateOptions): GenerateResult => {
    const template = TEMPLATES[options.template]
    const [minTarget, maxTarget] = TARGETS[options.difficulty]
    let attempt = 0
    let best: GenerateResult | null = null
    let bestDistance = Infinity

    while (attempt < 4) {
        const seed = options.seed + attempt * 7919
        const result = generateOnce(template, options, seed)
        const analysis = analyseProject(result.project)
        const serious = analysis.findings.filter(finding => finding.severity !== 'minor').length

        if (options.intent !== 'doshas' && options.intent !== 'challenge') return result

        const distance = serious < minTarget ? minTarget - serious : serious > maxTarget + 3 ? serious - maxTarget : 0
        if (distance === 0) return result
        if (distance < bestDistance) {
            best = result
            bestDistance = distance
        }

        attempt++
    }

    return best ?? generateOnce(template, options, options.seed)
}

const generateOnce = (template: PropertyTemplate, options: GenerateOptions, seed: number): GenerateResult => {
    const rng = createRng(seed)

    let northAngle = options.northAngle ?? 0
    if (options.northAngle === null || options.northAngle === undefined) {
        if (options.difficulty === 'beginner') northAngle = 0
        else if (options.difficulty === 'intermediate') northAngle = pick(rng, [0, 90, 180, 270])
        else northAngle = (pick(rng, [0, 90, 180, 270]) + (rng() > 0.5 ? 1 : -1) * int(rng, 4, 10) + 360) % 360
    }

    const quarterTurns = ((Math.round(northAngle / 90) % 4) + 4) % 4
    const swapAxes = template.cols === 2 && quarterTurns % 2 === 1
    const widthRange = swapAxes ? template.plot.d : template.plot.w
    const depthRange = swapAxes ? template.plot.w : template.plot.d
    const plotW = Math.round((options.plotWidth ?? range(rng, widthRange[0], widthRange[1]) * MM_PER_FOOT) / 10) * 10
    const plotD = Math.round((options.plotDepth ?? range(rng, depthRange[0], depthRange[1]) * MM_PER_FOOT) / 10) * 10
    const cols = swapAxes ? 3 : template.cols
    const rows = swapAxes ? 2 : 3

    const s = template.setbacks
    const building: Rect = { x: s.left, y: s.top, w: plotW - s.left - s.right, h: plotD - s.top - s.bottom }
    const colShares = proportions(rng, cols as 2 | 3)
    const rowShares = proportions(rng, rows as 2 | 3)
    const xs = cellBoundaries(building.x, building.w, colShares)
    const ys = cellBoundaries(building.y, building.h, rowShares)
    const centre = rectCentre(building)
    const cells: Array<{ rect: Rect, zone: ZoneId }> = []

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const rect = { x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] }
            const isCentre = cols === 3 && rows === 3 && r === 1 && c === 1
            cells.push({ rect, zone: compassZone(centre, rectCentre(rect), northAngle, isCentre) })
        }
    }

    const seen = new Set<ZoneId>()
    for (const cell of cells) {
        if (seen.has(cell.zone)) {
            const missing = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as ZoneId[]).find(zone => !seen.has(zone) && !cells.some(other => other.zone === zone))
            if (missing) cell.zone = missing
        }
        seen.add(cell.zone)
    }

    const floorCount = Math.max(1, Math.min(options.floors ?? template.floors.length, 3))
    const stacks: ZoneStacks[] = Array.from({ length: floorCount }, (_, index) => JSON.parse(JSON.stringify(template.floors[Math.min(index, template.floors.length - 1)])) as ZoneStacks)

    const intended: string[] = []
    const wantsDoshas = options.intent === 'doshas' || options.intent === 'challenge'
    const chosenOps: DoshaOp[] = []

    if (wantsDoshas) {
        const [minTarget, maxTarget] = TARGETS[options.difficulty]
        const target = int(rng, minTarget, maxTarget)
        const candidates = shuffle(rng, DOSHA_OPS.filter(op => op.applies(template, stacks)))
        const layoutBudget = options.difficulty === 'beginner' ? 1 : options.difficulty === 'intermediate' ? 2 : 3
        let layoutUsed = 0

        for (const op of candidates) {
            if (chosenOps.length >= Math.ceil(target * 0.75)) break
            if (op.kind === 'layout') {
                if (layoutUsed >= layoutBudget) continue
                if (chosenOps.some(other => other.kind === 'layout' && other.id.split('-')[0] === op.id.split('-')[0])) continue
                if ((op.id === 'kitchen-sw' && chosenOps.some(other => other.id === 'master-ne')) || (op.id === 'master-ne' && chosenOps.some(other => other.id === 'kitchen-sw'))) continue
                layoutUsed++
            }
            chosenOps.push(op)
        }
    }

    for (const op of chosenOps) {
        if (op.kind === 'layout') applyLayoutOp(op.id, stacks)
        intended.push(op.label)
    }

    let cutZone: ZoneId | null = null
    if (template.cutCorner) {
        cutZone = wantsDoshas ? 'NE' : pick(rng, ['NW', 'SE'] as ZoneId[])
        if (wantsDoshas) intended.push('Missing North-East corner of the building')
    }

    const outline = outlineFor(building, cells, cutZone)
    const builds = stacks.map((stack, level) => buildFloor(level, stack, cells, outline, building, cutZone))

    const project = createProject({
        name: `${template.label} scenario ${seed}`,
        plotWidth: plotW,
        plotDepth: plotD,
        northAngle,
        propertyType: template.id,
        source: 'generated',
        scratch: true
    })

    project.floors = builds.map((build, index) => ({ ...build.floor, name: floorName(index) }))
    builds.forEach((build, index) => {
        build.floor = project.floors[index]
    })

    project.site.setbacks = { top: s.top, right: s.right, bottom: s.bottom, left: s.left }
    project.site.roofStyle = template.commercial ? 'parapet' : pick(rng, ['flat', 'parapet', 'hip'] as const)

    const ground = builds[0]
    const entranceWanted: ZoneId[] = chosenOps.some(op => op.id === 'entrance-sw') ? ['SW'] : shuffle(rng, ['NE', 'E', 'N'] as ZoneId[])

    let entrancePlaced = false
    for (const zone of entranceWanted) {
        const candidates = ground.rooms.filter(entry => cells.some(cell => cell.zone === zone && entry.rect.x >= cell.rect.x - 2 && entry.rect.y >= cell.rect.y - 2 && entry.rect.x + entry.rect.w <= cell.rect.x + cell.rect.w + 2 && entry.rect.y + entry.rect.h <= cell.rect.y + cell.rect.h + 2))
        const preferredDirections = zone.length === 2 ? [zone[0], zone[1]] : [zone]

        for (const entry of candidates) {
            const rect = entry.rect
            const edges = [
                { dir: { x: 0, y: -1 }, a: { x: rect.x, y: rect.y }, b: { x: rect.x + rect.w, y: rect.y } },
                { dir: { x: 1, y: 0 }, a: { x: rect.x + rect.w, y: rect.y }, b: { x: rect.x + rect.w, y: rect.y + rect.h } },
                { dir: { x: 0, y: 1 }, a: { x: rect.x, y: rect.y + rect.h }, b: { x: rect.x + rect.w, y: rect.y + rect.h } },
                { dir: { x: -1, y: 0 }, a: { x: rect.x, y: rect.y }, b: { x: rect.x, y: rect.y + rect.h } }
            ].filter(edge => {
                const middle = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
                return !pointInPolygon({ x: middle.x + edge.dir.x * 50, y: middle.y + edge.dir.y * 50 }, outline)
            })

            const scored = edges.map(edge => {
                const vector = edge.dir
                let score = 0
                for (const letter of preferredDirections) {
                    const target = directionVector(ZONE_BEARING[letter as Direction8], northAngle)
                    score = Math.max(score, vector.x * target.x + vector.y * target.y)
                }
                return { edge, score }
            }).sort((a, b) => b.score - a.score)

            for (const { edge } of scored) {
                const door = addDoor(ground.floor, edge, rectCentre(rect), 'door', 1100, { style: 'double', isMainEntrance: true, height: DEFAULTS.mainDoorHeight, frameColor: '#4a3020' })
                if (door) {
                    entrancePlaced = true
                    break
                }
            }

            if (entrancePlaced) break
        }

        if (entrancePlaced) break
    }

    if (options.furnish) {
        const style = options.style ?? pick(rng, ['modern', 'contemporary', 'traditional', 'minimalist'] as FurnishStyle[])
        for (const build of builds) {
            const result = planFurnishing(project, build.floor, { style, budget: 'standard', vastu: 'comply', includeDecor: true, rng })
            build.floor.objects.push(...result.objects)
        }

        objectDoshas(chosenOps.filter(op => op.kind === 'object').map(op => op.id), project, builds, northAngle, rng, style)
    }

    const plotRect: Rect = { x: 0, y: 0, w: plotW, h: plotD }
    const sumpToSw = chosenOps.some(op => op.id === 'sump-sw')
    const tankToNe = chosenOps.some(op => op.id === 'tank-ne')
    let sumpMoved = false

    for (const spec of template.siteObjects) {
        if (spec.roof) {
            const top = builds[builds.length - 1]
            const zone: ZoneId = spec.asset === 'overhead-tank' && tankToNe ? 'NE' : spec.zone
            const object = roofObject(spec.asset, zone, building, northAngle, top.floor.height)
            if (object) top.floor.objects.push(object)
            continue
        }

        let zone = spec.zone
        if (sumpToSw && !sumpMoved && (spec.asset === 'sump' || spec.asset === 'borewell')) {
            zone = 'SW'
            sumpMoved = true
        }

        const object = placeSiteObject(spec.asset, zone, plotRect, building, northAngle, rng)
        if (object) ground.floor.objects.push(object)
    }

    if (sumpToSw && !sumpMoved) {
        const object = placeSiteObject('sump', 'SW', plotRect, building, northAngle, rng)
        if (object) ground.floor.objects.push(object)
    }

    if (template.compound && s.left > 0) {
        const plot = project.site.plot
        const walls = plot.map((point, index) => createWall(point, plot[(index + 1) % plot.length], 'compound'))
        ground.floor.walls.push(...walls)

        const mainDoor = ground.floor.openings.find(opening => opening.isMainEntrance)
        const mainWall = mainDoor ? ground.floor.walls.find(wall => wall.id === mainDoor.wallId) : null
        let gateWall = walls[0]
        if (mainWall && mainDoor) {
            const doorPoint = { x: mainWall.a.x + wallDirection(mainWall).x * mainDoor.offset, y: mainWall.a.y + wallDirection(mainWall).y * mainDoor.offset }
            gateWall = walls.reduce((bestWall, wall) => distanceToLine(doorPoint, wall.a, wall.b) < distanceToLine(doorPoint, bestWall.a, bestWall.b) ? wall : bestWall)
            const offset = projectParam(doorPoint, gateWall.a, gateWall.b) * wallLength(gateWall)
            const gate = createOpening(gateWall.id, 'gate', Math.round(clampOpeningOffset(gateWall, DEFAULTS.gateWidth, offset)))
            ground.floor.openings.push(gate)
        }
        else {
            ground.floor.openings.push(createOpening(gateWall.id, 'gate', wallLength(gateWall) / 2))
        }
    }

    if (options.intent === 'remedies' || options.intent === 'challenge') {
        const remedyAssets = ['tortoise', 'pyramid', 'crystal', 'wind-chime', 'water-pot', 'elephant-statue', 'kubera-yantra']
        const count = options.intent === 'remedies' ? 4 : 2
        const hall = findRoom(ground, ['hall', 'living', 'reception', 'foyer']) ?? ground.rooms[0]

        for (const assetId of shuffle(rng, remedyAssets).slice(0, count)) {
            const asset = getAsset(assetId)
            if (!asset || !hall) continue
            const target = pick(rng, ground.rooms)
            const centre = rectCentre(target.rect)
            const position = { x: Math.round(centre.x + (rng() - 0.5) * target.rect.w * 0.5), y: Math.round(centre.y + (rng() - 0.5) * target.rect.h * 0.5) }

            if (asset.mount === 'wall') {
                const towardWall = pick(rng, [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }])
                const half = { x: target.rect.w / 2 - 60 - asset.size.d / 2, y: target.rect.h / 2 - 60 - asset.size.d / 2 }
                ground.floor.objects.push({ id: uid('obj'), assetId, name: asset.name, position: { x: Math.round(centre.x + towardWall.x * half.x), y: Math.round(centre.y + towardWall.y * half.y) }, elevation: asset.elevation ?? 1300, rotation: rotationFacing({ x: -towardWall.x, y: -towardWall.y }), size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
            }
            else {
                ground.floor.objects.push({ id: uid('obj'), assetId, name: asset.name, position, elevation: asset.mount === 'ceiling' ? asset.elevation ?? 1700 : 0, rotation: 0, size: { ...asset.size }, materials: defaultMaterials(asset), wallId: null })
            }
        }
    }

    project.meta.scenario = {
        seed,
        template: template.id,
        difficulty: options.difficulty,
        mode: options.intent,
        intendedDoshas: intended.length
    }

    return { project, intended, seed }
}

export const describeIntent = (intent: LayoutIntent): string => {
    if (intent === 'vastu') return 'Vastu-oriented layout'
    if (intent === 'doshas') return 'Layout with random doshas'
    if (intent === 'remedies') return 'Layout with random remedies'
    if (intent === 'challenge') return 'Advanced challenge'
    return 'Normal layout'
}
