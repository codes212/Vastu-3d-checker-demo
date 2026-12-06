import type { Vec2 } from '@/studio/model/types'

export const EPS = 1e-9

export const v = (x: number, y: number): Vec2 => ({ x, y })

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })

export const scale = (a: Vec2, k: number): Vec2 => ({ x: a.x * k, y: a.y * k })

export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y

export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x

export const len = (a: Vec2): number => Math.hypot(a.x, a.y)

export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)

export const dist2 = (a: Vec2, b: Vec2): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

export const normalize = (a: Vec2): Vec2 => {
    const length = len(a)
    if (length < EPS) return { x: 0, y: 0 }
    return { x: a.x / length, y: a.y / length }
}

export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x })

export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export const equals = (a: Vec2, b: Vec2, tolerance = 0.5): boolean => Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance

export const toRad = (degrees: number): number => degrees * Math.PI / 180

export const toDeg = (radians: number): number => radians * 180 / Math.PI

export const normDeg = (degrees: number): number => ((degrees % 360) + 360) % 360

/** Rotates a vector clockwise (as seen in plan view, y down) by the given degrees. */
export const rotate = (a: Vec2, degrees: number): Vec2 => {
    const r = toRad(degrees)
    const c = Math.cos(r)
    const s = Math.sin(r)

    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }
}

export const rotateAround = (point: Vec2, centre: Vec2, degrees: number): Vec2 => add(centre, rotate(sub(point, centre), degrees))

/** Angle of a vector in plan degrees, 0 along +x and growing clockwise. */
export const angleOf = (a: Vec2): number => normDeg(toDeg(Math.atan2(a.y, a.x)))

export const roundPoint = (a: Vec2, step = 1): Vec2 => ({ x: Math.round(a.x / step) * step, y: Math.round(a.y / step) * step })

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
