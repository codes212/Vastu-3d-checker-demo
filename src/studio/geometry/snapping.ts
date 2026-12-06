import type { Vec2, Wall } from '@/studio/model/types'

import { closestPointOnSegment, lineIntersection } from '@/studio/geometry/segment'
import {
    add,
    dist,
    len,
    mid,
    scale,
    sub,
    toDeg,
    toRad
} from '@/studio/geometry/vec'

export type SnapKind = 'endpoint' | 'midpoint' | 'wall' | 'intersection' | 'angle' | 'grid' | 'align' | 'none'

export interface SnapGuide {
    a: Vec2
    b: Vec2
}

export interface SnapResult {
    point: Vec2
    kind: SnapKind
    wallId?: string
    guides: SnapGuide[]
}

export interface SnapOptions {
    grid: number | null
    walls: Wall[]
    points?: Vec2[]
    tolerance: number
    from?: Vec2 | null
    angleSnap?: boolean
    angleStep?: number
    snapToGeometry?: boolean
}

const roundTo = (value: number, step: number): number => Math.round(value / step) * step

export const snapToGrid = (p: Vec2, grid: number | null): Vec2 => {
    if (!grid) return { x: Math.round(p.x), y: Math.round(p.y) }
    return { x: roundTo(p.x, grid), y: roundTo(p.y, grid) }
}

export const snapPoint = (raw: Vec2, options: SnapOptions): SnapResult => {
    const {
        grid,
        walls,
        points = [],
        tolerance,
        from = null,
        angleSnap = true,
        angleStep = 15,
        snapToGeometry = true
    } = options

    if (snapToGeometry) {
        let bestPoint: Vec2 | null = null
        let bestDistance = tolerance
        let bestWall: string | undefined

        for (const wall of walls) {
            for (const p of [wall.a, wall.b]) {
                const d = dist(raw, p)
                if (d < bestDistance) {
                    bestDistance = d
                    bestPoint = p
                    bestWall = wall.id
                }
            }
        }

        for (const p of points) {
            const d = dist(raw, p)
            if (d < bestDistance) {
                bestDistance = d
                bestPoint = p
                bestWall = undefined
            }
        }

        if (bestPoint) return { point: { ...bestPoint }, kind: 'endpoint', wallId: bestWall, guides: [] }

        for (const wall of walls) {
            const m = mid(wall.a, wall.b)
            if (dist(raw, m) < tolerance * 0.7) return { point: { x: Math.round(m.x), y: Math.round(m.y) }, kind: 'midpoint', wallId: wall.id, guides: [] }
        }
    }

    let candidate = { ...raw }
    let kind: SnapKind = 'none'
    let direction: Vec2 | null = null

    if (from && angleSnap) {
        const delta = sub(raw, from)
        const length = len(delta)

        if (length > 1) {
            const angle = toDeg(Math.atan2(delta.y, delta.x))
            const snappedAngle = Math.round(angle / angleStep) * angleStep

            if (Math.abs(angle - snappedAngle) < 7) {
                direction = { x: Math.cos(toRad(snappedAngle)), y: Math.sin(toRad(snappedAngle)) }
                const snappedLength = grid ? Math.max(grid, roundTo(length, grid)) : Math.round(length)
                candidate = add(from, scale(direction, snappedLength))
                kind = 'angle'
            }
        }
    }

    if (snapToGeometry) {
        let bestWall: Wall | null = null
        let bestDistance = tolerance

        for (const wall of walls) {
            const hit = closestPointOnSegment(candidate, wall.a, wall.b)
            if (hit.distance < bestDistance) {
                bestDistance = hit.distance
                bestWall = wall
            }
        }

        if (bestWall) {
            if (direction && from) {
                const crossing = lineIntersection(from, add(from, direction), bestWall.a, bestWall.b)
                if (crossing && dist(crossing, candidate) < tolerance * 1.5) {
                    return { point: { x: Math.round(crossing.x), y: Math.round(crossing.y) }, kind: 'intersection', wallId: bestWall.id, guides: [] }
                }
            }

            const projected = closestPointOnSegment(candidate, bestWall.a, bestWall.b).point

            return { point: { x: Math.round(projected.x), y: Math.round(projected.y) }, kind: 'wall', wallId: bestWall.id, guides: [] }
        }
    }

    const guides: SnapGuide[] = []

    if (snapToGeometry && kind !== 'angle') {
        const references = [...points, ...walls.flatMap(wall => [wall.a, wall.b])]
        let alignX: Vec2 | null = null
        let alignY: Vec2 | null = null
        let dx = tolerance * 0.6
        let dy = tolerance * 0.6

        for (const p of references) {
            if (Math.abs(p.x - candidate.x) < dx) {
                dx = Math.abs(p.x - candidate.x)
                alignX = p
            }
            if (Math.abs(p.y - candidate.y) < dy) {
                dy = Math.abs(p.y - candidate.y)
                alignY = p
            }
        }

        if (alignX || alignY) {
            const snapped = snapToGrid(candidate, grid)
            const result = { x: alignX ? alignX.x : snapped.x, y: alignY ? alignY.y : snapped.y }

            if (alignX) guides.push({ a: alignX, b: result })
            if (alignY) guides.push({ a: alignY, b: result })

            return { point: result, kind: 'align', guides }
        }
    }

    if (kind === 'angle') return { point: { x: Math.round(candidate.x), y: Math.round(candidate.y) }, kind, guides }

    if (grid) return { point: snapToGrid(candidate, grid), kind: 'grid', guides }

    return { point: { x: Math.round(candidate.x), y: Math.round(candidate.y) }, kind: 'none', guides }
}
