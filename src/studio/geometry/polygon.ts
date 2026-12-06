import type { Vec2 } from '@/studio/model/types'

import { cross, sub } from '@/studio/geometry/vec'

export interface BBox {
    minX: number
    minY: number
    maxX: number
    maxY: number
}

/** Signed area with the shoelace formula. Positive for clockwise-on-screen loops (y down). */
export const signedArea = (points: Vec2[]): number => {
    let total = 0

    for (let i = 0; i < points.length; i++) {
        const a = points[i]
        const b = points[(i + 1) % points.length]
        total += a.x * b.y - b.x * a.y
    }

    return total / 2
}

export const area = (points: Vec2[]): number => Math.abs(signedArea(points))

export const perimeter = (points: Vec2[]): number => {
    let total = 0

    for (let i = 0; i < points.length; i++) {
        const a = points[i]
        const b = points[(i + 1) % points.length]
        total += Math.hypot(b.x - a.x, b.y - a.y)
    }

    return total
}

export const centroid = (points: Vec2[]): Vec2 => {
    const a = signedArea(points)

    if (Math.abs(a) < 1e-6) {
        const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
        return { x: sum.x / Math.max(1, points.length), y: sum.y / Math.max(1, points.length) }
    }

    let cx = 0
    let cy = 0

    for (let i = 0; i < points.length; i++) {
        const p = points[i]
        const q = points[(i + 1) % points.length]
        const f = p.x * q.y - q.x * p.y
        cx += (p.x + q.x) * f
        cy += (p.y + q.y) * f
    }

    return { x: cx / (6 * a), y: cy / (6 * a) }
}

export const bbox = (points: Vec2[]): BBox => {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    for (const p of points) {
        if (p.x < minX) minX = p.x
        if (p.y < minY) minY = p.y
        if (p.x > maxX) maxX = p.x
        if (p.y > maxY) maxY = p.y
    }

    if (!points.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }

    return { minX, minY, maxX, maxY }
}

export const bboxUnion = (boxes: BBox[]): BBox | null => {
    if (!boxes.length) return null

    return boxes.reduce((acc, box) => ({
        minX: Math.min(acc.minX, box.minX),
        minY: Math.min(acc.minY, box.minY),
        maxX: Math.max(acc.maxX, box.maxX),
        maxY: Math.max(acc.maxY, box.maxY)
    }))
}

export const bboxCentre = (box: BBox): Vec2 => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 })

export const bboxSize = (box: BBox): { w: number, h: number } => ({ w: box.maxX - box.minX, h: box.maxY - box.minY })

export const bboxContains = (box: BBox, p: Vec2, margin = 0): boolean => p.x >= box.minX - margin && p.x <= box.maxX + margin && p.y >= box.minY - margin && p.y <= box.maxY + margin

export const bboxIntersects = (a: BBox, b: BBox): boolean => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY

export const pointInPolygon = (p: Vec2, points: Vec2[]): boolean => {
    let inside = false

    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i]
        const b = points[j]
        const intersects = ((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / ((b.y - a.y) || 1e-12) + a.x)

        if (intersects) inside = !inside
    }

    return inside
}

/** Sutherland-Hodgman clipping of any polygon against a convex clip polygon. */
export const clipPolygon = (subject: Vec2[], clip: Vec2[]): Vec2[] => {
    if (subject.length < 3 || clip.length < 3) return []

    const orientation = signedArea(clip) >= 0 ? 1 : -1
    let output = subject

    for (let i = 0; i < clip.length; i++) {
        const a = clip[i]
        const b = clip[(i + 1) % clip.length]
        const input = output
        output = []

        if (!input.length) break

        const inside = (p: Vec2) => orientation * cross(sub(b, a), sub(p, a)) >= -1e-9

        const intersect = (p: Vec2, q: Vec2): Vec2 => {
            const r = sub(q, p)
            const s = sub(b, a)
            const denom = cross(r, s)

            if (Math.abs(denom) < 1e-12) return q

            const t = cross(sub(a, p), s) / denom

            return { x: p.x + r.x * t, y: p.y + r.y * t }
        }

        for (let j = 0; j < input.length; j++) {
            const current = input[j]
            const previous = input[(j + input.length - 1) % input.length]
            const currentInside = inside(current)
            const previousInside = inside(previous)

            if (currentInside) {
                if (!previousInside) output.push(intersect(previous, current))
                output.push(current)
            }
            else if (previousInside) {
                output.push(intersect(previous, current))
            }
        }
    }

    return output
}

/** Evenly spaced sample points that fall inside a polygon, used for zone distribution. */
export const samplePolygon = (points: Vec2[], target = 400): Vec2[] => {
    const box = bbox(points)
    const w = box.maxX - box.minX
    const h = box.maxY - box.minY

    if (w <= 0 || h <= 0) return []

    const step = Math.sqrt((w * h) / target)
    const samples: Vec2[] = []

    for (let y = box.minY + step / 2; y < box.maxY; y += step) {
        for (let x = box.minX + step / 2; x < box.maxX; x += step) {
            const p = { x, y }
            if (pointInPolygon(p, points)) samples.push(p)
        }
    }

    return samples
}

export const translatePolygon = (points: Vec2[], dx: number, dy: number): Vec2[] => points.map(p => ({ x: p.x + dx, y: p.y + dy }))

export const isRectilinearRect = (points: Vec2[], tolerance = 1): boolean => {
    if (points.length !== 4) return false

    for (let i = 0; i < 4; i++) {
        const a = points[i]
        const b = points[(i + 1) % 4]
        if (Math.abs(a.x - b.x) > tolerance && Math.abs(a.y - b.y) > tolerance) return false
    }

    return true
}
