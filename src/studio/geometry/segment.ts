import type { Vec2 } from '@/studio/model/types'

import { cross, dot, len, sub } from '@/studio/geometry/vec'

export interface Segment {
    a: Vec2
    b: Vec2
}

/** Parameter t of the projection of p onto the infinite line through a and b. */
export const projectParam = (p: Vec2, a: Vec2, b: Vec2): number => {
    const ab = sub(b, a)
    const l2 = dot(ab, ab)

    if (l2 < 1e-12) return 0

    return dot(sub(p, a), ab) / l2
}

export const pointAt = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export const closestPointOnSegment = (p: Vec2, a: Vec2, b: Vec2): { point: Vec2, t: number, distance: number } => {
    const t = Math.min(1, Math.max(0, projectParam(p, a, b)))
    const point = pointAt(a, b, t)

    return { point, t, distance: Math.hypot(p.x - point.x, p.y - point.y) }
}

export const distanceToSegment = (p: Vec2, a: Vec2, b: Vec2): number => closestPointOnSegment(p, a, b).distance

export const distanceToLine = (p: Vec2, a: Vec2, b: Vec2): number => {
    const ab = sub(b, a)
    const l = len(ab)

    if (l < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y)

    return Math.abs(cross(ab, sub(p, a))) / l
}

export interface Intersection {
    point: Vec2
    t: number
    u: number
}

/** Intersection of segment p1-p2 with segment q1-q2, with optional parameter slack. */
export const segmentIntersection = (p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2, slack = 0): Intersection | null => {
    const r = sub(p2, p1)
    const s = sub(q2, q1)
    const denom = cross(r, s)

    if (Math.abs(denom) < 1e-12) return null

    const qp = sub(q1, p1)
    const t = cross(qp, s) / denom
    const u = cross(qp, r) / denom

    if (t < -slack || t > 1 + slack || u < -slack || u > 1 + slack) return null

    return { point: pointAt(p1, p2, t), t, u }
}

/** Intersection of the infinite lines through p1-p2 and q1-q2. */
export const lineIntersection = (p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): Vec2 | null => {
    const r = sub(p2, p1)
    const s = sub(q2, q1)
    const denom = cross(r, s)

    if (Math.abs(denom) < 1e-12) return null

    const t = cross(sub(q1, p1), s) / denom

    return pointAt(p1, p2, t)
}

export const segmentLength = (segment: Segment): number => Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y)

/** True when two segments lie on the same line within a tolerance in millimetres. */
export const areCollinear = (s1: Segment, s2: Segment, tolerance = 2): boolean => {
    return distanceToLine(s2.a, s1.a, s1.b) <= tolerance && distanceToLine(s2.b, s1.a, s1.b) <= tolerance
}

/**
 * Subtracts intervals (in parameter space 0..1) from the unit interval and returns
 * the parts that remain uncovered.
 */
export const subtractIntervals = (covered: Array<[number, number]>, minLength = 0): Array<[number, number]> => {
    const sorted = covered
        .map(([s, e]) => [Math.max(0, Math.min(s, e)), Math.min(1, Math.max(s, e))] as [number, number])
        .filter(([s, e]) => e > s)
        .sort((a, b) => a[0] - b[0])

    const result: Array<[number, number]> = []
    let cursor = 0

    for (const [s, e] of sorted) {
        if (s > cursor + minLength) result.push([cursor, s])
        cursor = Math.max(cursor, e)
    }

    if (cursor < 1 - minLength) result.push([cursor, 1])

    return result
}
