import type { Floor, SelectionItem, Vec2 } from '@/studio/model/types'

import { pointInObject } from '@/studio/geometry/collision'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { area, pointInPolygon } from '@/studio/geometry/polygon'
import { closestPointOnSegment, distanceToSegment } from '@/studio/geometry/segment'
import { add, dist, perp, scale, sub, normalize } from '@/studio/geometry/vec'
import { pointOnWall } from '@/studio/geometry/walls'

export interface HitResult {
    item: SelectionItem
    part: 'body' | 'label' | 'floor'
}

export interface HitOptions {
    tolerance: number
    labelRadius: number
    objects: boolean
    dimensions: boolean
}

export const dimensionLine = (a: Vec2, b: Vec2, offset: number): { a: Vec2, b: Vec2 } => {
    const n = perp(normalize(sub(b, a)))
    return { a: add(a, scale(n, offset)), b: add(b, scale(n, offset)) }
}

export const hitTest = (floor: Floor, p: Vec2, options: HitOptions): HitResult | null => {
    const { tolerance, labelRadius } = options

    if (options.objects) {
        const candidates = floor.objects.filter(object => !object.hidden && pointInObject(object, p, tolerance * 0.5))

        if (candidates.length) {
            const best = candidates.reduce((winner, candidate) => {
                const winnerArea = winner.size.w * winner.size.d
                const candidateArea = candidate.size.w * candidate.size.d
                if (candidate.elevation > winner.elevation + 200) return candidate
                return candidateArea < winnerArea ? candidate : winner
            })

            return { item: { kind: 'object', id: best.id }, part: 'body' }
        }
    }

    for (const opening of floor.openings) {
        const wall = floor.walls.find(entry => entry.id === opening.wallId)
        if (!wall) continue

        const start = pointOnWall(wall, opening.offset - opening.width / 2)
        const end = pointOnWall(wall, opening.offset + opening.width / 2)

        if (distanceToSegment(p, start, end) <= wall.thickness / 2 + tolerance) return { item: { kind: 'opening', id: opening.id }, part: 'body' }
    }

    if (options.dimensions) {
        for (const dimension of floor.dimensions) {
            const line = dimensionLine(dimension.a, dimension.b, dimension.offset)
            if (distanceToSegment(p, line.a, line.b) <= tolerance) return { item: { kind: 'dimension', id: dimension.id }, part: 'body' }
        }
    }

    let bestWall: { id: string, distance: number } | null = null

    for (const wall of floor.walls) {
        if (wall.hidden) continue

        const distance = closestPointOnSegment(p, wall.a, wall.b).distance
        const reach = wall.thickness / 2 + tolerance

        if (distance <= reach && (!bestWall || distance < bestWall.distance)) bestWall = { id: wall.id, distance }
    }

    if (bestWall) return { item: { kind: 'wall', id: bestWall.id }, part: 'body' }

    for (const room of floor.rooms) {
        if (dist(room.anchor, p) <= labelRadius) return { item: { kind: 'room', id: room.id }, part: 'label' }
    }

    const geometry = getFloorGeometry(floor)
    let bestRoom: { id: string, area: number } | null = null

    for (const room of floor.rooms) {
        const polygon = geometry.rooms.get(room.id)?.polygon
        if (!polygon || !pointInPolygon(p, polygon)) continue

        const roomArea = area(polygon)
        if (!bestRoom || roomArea < bestRoom.area) bestRoom = { id: room.id, area: roomArea }
    }

    if (bestRoom) return { item: { kind: 'room', id: bestRoom.id }, part: 'floor' }

    return null
}

export const itemsInRect = (floor: Floor, a: Vec2, b: Vec2): SelectionItem[] => {
    const minX = Math.min(a.x, b.x)
    const maxX = Math.max(a.x, b.x)
    const minY = Math.min(a.y, b.y)
    const maxY = Math.max(a.y, b.y)
    const inside = (p: Vec2) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
    const items: SelectionItem[] = []

    for (const object of floor.objects) {
        if (!object.hidden && inside(object.position)) items.push({ kind: 'object', id: object.id })
    }

    for (const wall of floor.walls) {
        if (!wall.hidden && inside(wall.a) && inside(wall.b)) items.push({ kind: 'wall', id: wall.id })
    }

    for (const room of floor.rooms) {
        if (inside(room.anchor)) items.push({ kind: 'room', id: room.id })
    }

    for (const opening of floor.openings) {
        const wall = floor.walls.find(entry => entry.id === opening.wallId)
        if (wall && inside(pointOnWall(wall, opening.offset))) items.push({ kind: 'opening', id: opening.id })
    }

    return items
}

/** Expands a selection so every member of a selected object's group is included. */
export const expandGroups = (floor: Floor, items: SelectionItem[]): SelectionItem[] => {
    const result = [...items]
    const groups = new Set<string>()

    for (const item of items) {
        if (item.kind !== 'object') continue
        const object = floor.objects.find(entry => entry.id === item.id)
        if (object?.groupId) groups.add(object.groupId)
    }

    if (!groups.size) return result

    for (const object of floor.objects) {
        if (object.groupId && groups.has(object.groupId) && !result.some(item => item.kind === 'object' && item.id === object.id)) {
            result.push({ kind: 'object', id: object.id })
        }
    }

    return result
}
