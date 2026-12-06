import type { PlacedObject, Vec2 } from '@/studio/model/types'

import { pointInPolygon } from '@/studio/geometry/polygon'
import { distanceToSegment, segmentIntersection } from '@/studio/geometry/segment'
import {
    add,
    dot,
    rotate,
    sub
} from '@/studio/geometry/vec'

/** Corners of an object footprint in plan coordinates, clockwise from back-left. */
export const objectCorners = (object: Pick<PlacedObject, 'position' | 'rotation' | 'size'>, inflate = 0): Vec2[] => {
    const hw = object.size.w / 2 + inflate
    const hd = object.size.d / 2 + inflate
    const local: Vec2[] = [
        { x: -hw, y: -hd },
        { x: hw, y: -hd },
        { x: hw, y: hd },
        { x: -hw, y: hd }
    ]

    return local.map(p => add(object.position, rotate(p, object.rotation)))
}

/** Converts a plan point into the object's local frame (x along width, y along depth). */
export const toObjectLocal = (object: Pick<PlacedObject, 'position' | 'rotation'>, point: Vec2): Vec2 => rotate(sub(point, object.position), -object.rotation)

export const pointInObject = (object: Pick<PlacedObject, 'position' | 'rotation' | 'size'>, point: Vec2, tolerance = 0): boolean => {
    const local = toObjectLocal(object, point)
    return Math.abs(local.x) <= object.size.w / 2 + tolerance && Math.abs(local.y) <= object.size.d / 2 + tolerance
}

const project = (points: Vec2[], axis: Vec2): [number, number] => {
    let min = Infinity
    let max = -Infinity

    for (const p of points) {
        const value = dot(p, axis)
        if (value < min) min = value
        if (value > max) max = value
    }

    return [min, max]
}

/** Separating axis test for two convex polygons. Touching edges do not count. */
export const convexOverlap = (a: Vec2[], b: Vec2[], margin = 0): boolean => {
    for (const polygon of [a, b]) {
        for (let i = 0; i < polygon.length; i++) {
            const p = polygon[i]
            const q = polygon[(i + 1) % polygon.length]
            const axis = { x: -(q.y - p.y), y: q.x - p.x }
            const length = Math.hypot(axis.x, axis.y)

            if (length < 1e-9) continue

            const unit = { x: axis.x / length, y: axis.y / length }
            const [minA, maxA] = project(a, unit)
            const [minB, maxB] = project(b, unit)

            if (maxA <= minB + margin || maxB <= minA + margin) return false
        }
    }

    return true
}

export const objectsOverlap = (a: PlacedObject, b: PlacedObject, margin = 1): boolean => {
    const verticalOverlap = a.elevation < b.elevation + b.size.h && b.elevation < a.elevation + a.size.h
    if (!verticalOverlap) return false

    return convexOverlap(objectCorners(a), objectCorners(b), margin)
}

export const polygonInsidePolygon = (inner: Vec2[], outer: Vec2[]): boolean => {
    if (!inner.every(p => pointInPolygon(p, outer))) return false

    for (let i = 0; i < inner.length; i++) {
        const a = inner[i]
        const b = inner[(i + 1) % inner.length]

        for (let j = 0; j < outer.length; j++) {
            const c = outer[j]
            const d = outer[(j + 1) % outer.length]
            const hit = segmentIntersection(a, b, c, d)

            if (hit && hit.t > 1e-6 && hit.t < 1 - 1e-6 && hit.u > 1e-6 && hit.u < 1 - 1e-6) return false
        }
    }

    return true
}

/** True when a footprint stays clear of wall bodies by the given margin. */
export const clearOfWalls = (corners: Vec2[], walls: Array<{ a: Vec2, b: Vec2, thickness: number }>): boolean => {
    for (const wall of walls) {
        const half = wall.thickness / 2

        for (let i = 0; i < corners.length; i++) {
            const a = corners[i]
            const b = corners[(i + 1) % corners.length]

            if (segmentIntersection(a, b, wall.a, wall.b)) return false
            if (distanceToSegment(a, wall.a, wall.b) < half - 1) return false
        }
    }

    return true
}
