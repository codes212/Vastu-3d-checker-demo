import type {
    Opening,
    Vec2,
    Wall,
    WallKind
} from '@/studio/model/types'

import { createWall } from '@/studio/model/factory'
import { distanceToLine, projectParam, subtractIntervals } from '@/studio/geometry/segment'
import {
    add,
    dist,
    normalize,
    perp,
    scale,
    sub
} from '@/studio/geometry/vec'

export const JOIN_TOLERANCE = 3

export const wallLength = (wall: Pick<Wall, 'a' | 'b'>): number => Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y)

export const wallDirection = (wall: Pick<Wall, 'a' | 'b'>): Vec2 => normalize(sub(wall.b, wall.a))

/** Unit normal pointing to side A of the wall. */
export const wallNormal = (wall: Pick<Wall, 'a' | 'b'>): Vec2 => perp(wallDirection(wall))

export const wallAngle = (wall: Pick<Wall, 'a' | 'b'>): number => Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x)

export const pointOnWall = (wall: Pick<Wall, 'a' | 'b'>, offset: number): Vec2 => add(wall.a, scale(wallDirection(wall), offset))

export const isSolidWall = (wall: Wall): boolean => wall.kind !== 'separator'

export interface WallExtents {
    start: number
    end: number
}

/**
 * Works out how far each wall should extend past (positive) or stop short of
 * (negative) its centreline endpoints so corners and T-junctions close cleanly
 * without overlapping faces.
 */
export const computeWallExtents = (walls: Wall[]): Map<string, WallExtents> => {
    const solid = walls.filter(isSolidWall)
    const result = new Map<string, WallExtents>()

    const extentAt = (wall: Wall, point: Vec2): number => {
        const group: Wall[] = []

        for (const other of solid) {
            if (other.id === wall.id) continue
            if (dist(other.a, point) <= JOIN_TOLERANCE || dist(other.b, point) <= JOIN_TOLERANCE) group.push(other)
        }

        let teeShorten = 0

        for (const other of solid) {
            if (other.id === wall.id) continue
            if (dist(other.a, point) <= JOIN_TOLERANCE || dist(other.b, point) <= JOIN_TOLERANCE) continue

            const t = projectParam(point, other.a, other.b)
            const length = wallLength(other)

            if (t * length > JOIN_TOLERANCE && (1 - t) * length > JOIN_TOLERANCE && distanceToLine(point, other.a, other.b) <= JOIN_TOLERANCE) {
                teeShorten = Math.max(teeShorten, other.thickness / 2)
            }
        }

        if (teeShorten > 0) return -teeShorten
        if (!group.length) return 0

        const all = [wall, ...group]
        const primary = all.reduce((best, candidate) => {
            if (candidate.thickness > best.thickness + 0.5) return candidate
            if (Math.abs(candidate.thickness - best.thickness) <= 0.5 && candidate.id < best.id) return candidate
            return best
        })

        if (primary.id === wall.id) return Math.max(...group.map(other => other.thickness / 2))

        return -primary.thickness / 2
    }

    for (const wall of solid) {
        result.set(wall.id, { start: extentAt(wall, wall.a), end: extentAt(wall, wall.b) })
    }

    return result
}

/** The four corners of a wall drawn as a rectangle, including corner extents. */
export const wallOutline = (wall: Wall, extents?: WallExtents): Vec2[] => {
    const dir = wallDirection(wall)
    const n = perp(dir)
    const half = wall.thickness / 2
    const start = sub(wall.a, scale(dir, extents?.start ?? 0))
    const end = add(wall.b, scale(dir, extents?.end ?? 0))

    return [
        add(start, scale(n, half)),
        add(end, scale(n, half)),
        sub(end, scale(n, half)),
        sub(start, scale(n, half))
    ]
}

export interface OpeningSpan {
    opening: Opening
    start: number
    end: number
}

export const openingSpans = (wall: Wall, openings: Opening[]): OpeningSpan[] => {
    const length = wallLength(wall)

    return openings
        .filter(opening => opening.wallId === wall.id)
        .map(opening => ({
            opening,
            start: Math.max(0, opening.offset - opening.width / 2),
            end: Math.min(length, opening.offset + opening.width / 2)
        }))
        .filter(span => span.end > span.start)
        .sort((a, b) => a.start - b.start)
}

export const clampOpeningOffset = (wall: Wall, width: number, offset: number, margin = 50): number => {
    const length = wallLength(wall)
    const min = width / 2 + margin
    const max = length - width / 2 - margin

    if (max < min) return length / 2

    return Math.min(max, Math.max(min, offset))
}

export const openingFits = (wall: Wall, openings: Opening[], candidate: { offset: number, width: number, id?: string }, margin = 30): boolean => {
    const length = wallLength(wall)
    const start = candidate.offset - candidate.width / 2
    const end = candidate.offset + candidate.width / 2

    if (start < margin || end > length - margin) return false

    return openings
        .filter(opening => opening.wallId === wall.id && opening.id !== candidate.id)
        .every(opening => end + margin <= opening.offset - opening.width / 2 || start - margin >= opening.offset + opening.width / 2)
}

/**
 * Adds walls along the edges of a polygon, skipping the parts already covered by
 * existing collinear walls so neighbouring rooms share a single wall.
 */
export const wallsAlongPolygon = (existing: Wall[], polygon: Vec2[], kind: WallKind, thickness?: number): Wall[] => {
    const created: Wall[] = []
    const pool = [...existing]

    for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i]
        const b = polygon[(i + 1) % polygon.length]
        const length = dist(a, b)

        if (length < 10) continue

        const covered: Array<[number, number]> = []

        for (const wall of pool) {
            if (wall.kind === 'compound') continue
            if (distanceToLine(wall.a, a, b) > JOIN_TOLERANCE || distanceToLine(wall.b, a, b) > JOIN_TOLERANCE) continue

            const ta = projectParam(wall.a, a, b)
            const tb = projectParam(wall.b, a, b)
            covered.push([Math.min(ta, tb), Math.max(ta, tb)])
        }

        const free = subtractIntervals(covered, 20 / length)

        for (const [s, e] of free) {
            const pa = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }
            const pb = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }
            const wall = createWall(pa, pb, kind, thickness ? { thickness } : {})

            created.push(wall)
            pool.push(wall)
        }
    }

    return created
}

export interface EndpointRef {
    wallId: string
    end: 'a' | 'b'
}

export const endpointsAt = (walls: Wall[], point: Vec2, tolerance = JOIN_TOLERANCE): EndpointRef[] => {
    const refs: EndpointRef[] = []

    for (const wall of walls) {
        if (dist(wall.a, point) <= tolerance) refs.push({ wallId: wall.id, end: 'a' })
        if (dist(wall.b, point) <= tolerance) refs.push({ wallId: wall.id, end: 'b' })
    }

    return refs
}

/** Walls whose endpoint sits on the body of the given wall (T-junction stems). */
export const teeStems = (walls: Wall[], wall: Wall): EndpointRef[] => {
    const refs: EndpointRef[] = []
    const length = wallLength(wall)

    for (const other of walls) {
        if (other.id === wall.id) continue

        for (const end of ['a', 'b'] as const) {
            const p = other[end]
            if (dist(p, wall.a) <= JOIN_TOLERANCE || dist(p, wall.b) <= JOIN_TOLERANCE) continue

            const t = projectParam(p, wall.a, wall.b)

            if (t * length > JOIN_TOLERANCE && (1 - t) * length > JOIN_TOLERANCE && distanceToLine(p, wall.a, wall.b) <= JOIN_TOLERANCE) {
                refs.push({ wallId: other.id, end })
            }
        }
    }

    return refs
}

/** Splits a wall at an offset, moving openings to the piece that contains them. */
export const splitWall = (wall: Wall, offset: number, openings: Opening[]): { first: Wall, second: Wall, openings: Opening[] } | null => {
    const length = wallLength(wall)

    if (offset < 20 || offset > length - 20) return null

    const point = pointOnWall(wall, offset)
    const first: Wall = { ...wall, b: { x: Math.round(point.x), y: Math.round(point.y) } }
    const second: Wall = { ...createWall(point, wall.b, wall.kind), thickness: wall.thickness, height: wall.height, sideA: wall.sideA, sideB: wall.sideB }

    const moved = openings.map(opening => {
        if (opening.wallId !== wall.id) return opening
        if (opening.offset <= offset) return opening

        return { ...opening, wallId: second.id, offset: opening.offset - offset }
    })

    return { first, second, openings: moved }
}

export const wallMidpoint = (wall: Pick<Wall, 'a' | 'b'>): Vec2 => ({ x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 })
