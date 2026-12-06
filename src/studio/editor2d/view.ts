import type { Floor, Project, Vec2 } from '@/studio/model/types'
import type { BBox } from '@/studio/geometry/polygon'

import { bbox, bboxUnion } from '@/studio/geometry/polygon'
import { MM_PER_FOOT, isImperial } from '@/studio/model/units'

export interface View2D {
    x: number
    y: number
    k: number
}

export const MIN_ZOOM = 0.004
export const MAX_ZOOM = 1.2

export const screenToWorld = (view: View2D, sx: number, sy: number): Vec2 => ({ x: (sx - view.x) / view.k, y: (sy - view.y) / view.k })

export const worldToScreen = (view: View2D, p: Vec2): Vec2 => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y })

export const clampZoom = (k: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))

export const zoomAround = (view: View2D, sx: number, sy: number, factor: number): View2D => {
    const k = clampZoom(view.k * factor)
    const ratio = k / view.k

    return { k, x: sx - (sx - view.x) * ratio, y: sy - (sy - view.y) * ratio }
}

export const contentBounds = (project: Project, floor: Floor): BBox => {
    const boxes: BBox[] = [bbox(project.site.plot)]

    if (floor.walls.length) boxes.push(bbox(floor.walls.flatMap(wall => [wall.a, wall.b])))
    if (floor.objects.length) boxes.push(bbox(floor.objects.map(object => object.position)))

    if (floor.underlay?.visible && floor.underlay.kind === 'image') {
        const u = floor.underlay
        boxes.push({ minX: u.position.x, minY: u.position.y, maxX: u.position.x + u.naturalWidth * u.scale, maxY: u.position.y + u.naturalHeight * u.scale })
    }

    return bboxUnion(boxes) ?? { minX: 0, minY: 0, maxX: 10000, maxY: 10000 }
}

export const fitView = (box: BBox, width: number, height: number, padding = 64): View2D => {
    const w = Math.max(1000, box.maxX - box.minX)
    const h = Math.max(1000, box.maxY - box.minY)
    const k = clampZoom(Math.min((width - padding * 2) / w, (height - padding * 2) / h))
    const cx = (box.minX + box.maxX) / 2
    const cy = (box.minY + box.maxY) / 2

    return { k, x: width / 2 - cx * k, y: height / 2 - cy * k }
}

export interface GridLevels {
    minor: number
    major: number
}

export const gridLevels = (gridSize: number, k: number, unit: Project['units']): GridLevels => {
    let minor = gridSize
    const multipliers = [2, 2.5, 2]
    let index = 0

    while (minor * k < 9 && minor < 1e6) {
        minor *= multipliers[index % multipliers.length]
        index++
    }

    let major: number

    if (isImperial(unit)) {
        major = minor < MM_PER_FOOT ? MM_PER_FOOT : minor * 5
        while (major * k < 40) major *= 5
    }
    else {
        major = minor < 1000 ? 1000 : minor * 5
        while (major * k < 40) major *= 5
    }

    return { minor, major }
}

/** Architectural scale (1:n) for a zoom level, assuming 96 CSS pixels per inch. */
export const scaleRatio = (k: number): number => Math.max(1, Math.round(96 / (25.4 * k)))
