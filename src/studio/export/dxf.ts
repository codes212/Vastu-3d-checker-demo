import type { Floor, Project, Vec2 } from '@/studio/model/types'

import { getAsset } from '@/studio/assets/catalog'
import { objectCorners } from '@/studio/geometry/collision'
import { getFloorGeometry, getWallsGeometry } from '@/studio/geometry/rooms'
import { pointOnWall, wallOutline } from '@/studio/geometry/walls'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'

/*
 * Minimal AutoCAD R12 ASCII DXF writer. Units are millimetres, Y is flipped so the
 * drawing reads the same way up as the studio plan.
 */

const LAYERS: Array<{ name: string, color: number }> = [
    { name: 'PLOT', color: 8 },
    { name: 'WALLS', color: 7 },
    { name: 'OPENINGS', color: 4 },
    { name: 'ROOMS', color: 3 },
    { name: 'ROOM-LABELS', color: 2 },
    { name: 'FURNITURE', color: 5 },
    { name: 'DIMENSIONS', color: 1 }
]

const fmt = (value: number) => (Math.round(value * 1000) / 1000).toString()

const polyline = (out: string[], layer: string, points: Vec2[], closed: boolean) => {
    out.push('0', 'POLYLINE', '8', layer, '66', '1', '70', closed ? '1' : '0')
    for (const point of points) out.push('0', 'VERTEX', '8', layer, '10', fmt(point.x), '20', fmt(-point.y), '30', '0')
    out.push('0', 'SEQEND', '8', layer)
}

const line = (out: string[], layer: string, a: Vec2, b: Vec2) => {
    out.push('0', 'LINE', '8', layer, '10', fmt(a.x), '20', fmt(-a.y), '30', '0', '11', fmt(b.x), '21', fmt(-b.y), '31', '0')
}

const text = (out: string[], layer: string, at: Vec2, height: number, value: string) => {
    const clean = value.replace(/[^\x20-\x7E]/g, '')
    out.push('0', 'TEXT', '8', layer, '10', fmt(at.x), '20', fmt(-at.y), '30', '0', '40', fmt(height), '1', clean, '72', '1', '11', fmt(at.x), '21', fmt(-at.y), '31', '0')
}

const floorEntities = (out: string[], project: Project, floor: Floor) => {
    polyline(out, 'PLOT', project.site.plot, true)

    const { extents } = getWallsGeometry(floor.walls)
    for (const wall of floor.walls) {
        if (wall.kind === 'separator') {
            line(out, 'ROOMS', wall.a, wall.b)
            continue
        }
        polyline(out, 'WALLS', wallOutline(wall, extents.get(wall.id)), true)
    }

    for (const opening of floor.openings) {
        const wall = floor.walls.find(entry => entry.id === opening.wallId)
        if (!wall) continue
        line(out, 'OPENINGS', pointOnWall(wall, opening.offset - opening.width / 2), pointOnWall(wall, opening.offset + opening.width / 2))
    }

    const geometry = getFloorGeometry(floor)
    for (const room of floor.rooms) {
        const polygon = geometry.rooms.get(room.id)?.polygon
        if (polygon) polyline(out, 'ROOMS', polygon, true)
        text(out, 'ROOM-LABELS', room.anchor, 220, `${room.name} (${getRoomTypeInfo(room.type).label})`)
    }

    for (const object of floor.objects) {
        if (object.hidden) continue
        polyline(out, 'FURNITURE', objectCorners(object), true)
        text(out, 'FURNITURE', object.position, 90, getAsset(object.assetId)?.name ?? object.name)
    }

    for (const dimension of floor.dimensions) {
        line(out, 'DIMENSIONS', dimension.a, dimension.b)
        const length = Math.round(Math.hypot(dimension.b.x - dimension.a.x, dimension.b.y - dimension.a.y))
        text(out, 'DIMENSIONS', { x: (dimension.a.x + dimension.b.x) / 2, y: (dimension.a.y + dimension.b.y) / 2 - 150 }, 120, `${length} mm`)
    }
}

export const projectToDxf = (project: Project, floor: Floor): string => {
    const out: string[] = []

    out.push('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC')
    out.push('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(LAYERS.length))
    for (const layer of LAYERS) out.push('0', 'LAYER', '2', layer.name, '70', '0', '62', String(layer.color), '6', 'CONTINUOUS')
    out.push('0', 'ENDTAB', '0', 'ENDSEC')
    out.push('0', 'SECTION', '2', 'ENTITIES')
    floorEntities(out, project, floor)
    out.push('0', 'ENDSEC', '0', 'EOF')

    return out.join('\r\n')
}

export interface DxfImport {
    segments: Array<[number, number, number, number]>
    unitScale: number
    unitLabel: string
    bounds: { minX: number, minY: number, maxX: number, maxY: number }
}

const UNIT_SCALES: Record<number, { scale: number, label: string }> = {
    1: { scale: 25.4, label: 'inches' },
    2: { scale: 304.8, label: 'feet' },
    4: { scale: 1, label: 'millimetres' },
    5: { scale: 10, label: 'centimetres' },
    6: { scale: 1000, label: 'metres' }
}

/**
 * Reads LINE, LWPOLYLINE, POLYLINE, CIRCLE and ARC entities from an ASCII DXF file
 * into plain segments (with Y flipped back to plan orientation).
 */
export const parseDxf = (content: string): DxfImport => {
    const lines = content.split(/\r?\n/)
    const pairs: Array<[number, string]> = []

    for (let i = 0; i + 1 < lines.length; i += 2) {
        const code = Number(lines[i].trim())
        if (!Number.isFinite(code)) {
            i -= 1
            continue
        }
        pairs.push([code, lines[i + 1].trim()])
    }

    let insUnits = 0
    const segments: Array<[number, number, number, number]> = []
    let index = 0
    let inEntities = false

    while (index < pairs.length) {
        const [code, value] = pairs[index]

        if (code === 9 && value === '$INSUNITS') {
            const next = pairs[index + 1]
            if (next && next[0] === 70) insUnits = Number(next[1])
        }

        if (code === 2 && value === 'ENTITIES') inEntities = true
        if (code === 0 && value === 'ENDSEC') inEntities = false

        if (!inEntities || code !== 0 || segments.length > 20000) {
            index++
            continue
        }

        const type = value
        const group: Array<[number, string]> = []
        index++

        while (index < pairs.length && pairs[index][0] !== 0) {
            group.push(pairs[index])
            index++
        }

        const num = (c: number, fallback = 0) => {
            const entry = group.find(pair => pair[0] === c)
            return entry ? Number(entry[1]) : fallback
        }

        if (type === 'LINE') {
            segments.push([num(10), -num(20), num(11), -num(21)])
            continue
        }

        if (type === 'LWPOLYLINE') {
            const points: Vec2[] = []
            let current: Partial<Vec2> = {}
            for (const [c, v] of group) {
                if (c === 10) {
                    if (current.x !== undefined && current.y !== undefined) points.push(current as Vec2)
                    current = { x: Number(v) }
                }
                if (c === 20) current.y = -Number(v)
            }
            if (current.x !== undefined && current.y !== undefined) points.push(current as Vec2)
            const closed = (num(70) & 1) === 1
            for (let i = 0; i + 1 < points.length; i++) segments.push([points[i].x, points[i].y, points[i + 1].x, points[i + 1].y])
            if (closed && points.length > 2) segments.push([points[points.length - 1].x, points[points.length - 1].y, points[0].x, points[0].y])
            continue
        }

        if (type === 'POLYLINE') {
            const closed = (num(70) & 1) === 1
            const points: Vec2[] = []
            while (index < pairs.length && !(pairs[index][0] === 0 && pairs[index][1] === 'SEQEND')) {
                if (pairs[index][0] === 0 && pairs[index][1] === 'VERTEX') {
                    index++
                    const vertex: Array<[number, string]> = []
                    while (index < pairs.length && pairs[index][0] !== 0) {
                        vertex.push(pairs[index])
                        index++
                    }
                    const vx = vertex.find(pair => pair[0] === 10)
                    const vy = vertex.find(pair => pair[0] === 20)
                    if (vx && vy) points.push({ x: Number(vx[1]), y: -Number(vy[1]) })
                    continue
                }
                index++
            }
            for (let i = 0; i + 1 < points.length; i++) segments.push([points[i].x, points[i].y, points[i + 1].x, points[i + 1].y])
            if (closed && points.length > 2) segments.push([points[points.length - 1].x, points[points.length - 1].y, points[0].x, points[0].y])
            continue
        }

        if (type === 'CIRCLE' || type === 'ARC') {
            const cx = num(10)
            const cy = -num(20)
            const r = num(40)
            const start = type === 'ARC' ? num(50) : 0
            let end = type === 'ARC' ? num(51) : 360
            if (end <= start) end += 360
            const steps = Math.max(8, Math.round((end - start) / 15))
            for (let i = 0; i < steps; i++) {
                const a0 = ((start + ((end - start) * i) / steps) * Math.PI) / 180
                const a1 = ((start + ((end - start) * (i + 1)) / steps) * Math.PI) / 180
                segments.push([cx + Math.cos(a0) * r, cy - Math.sin(a0) * r, cx + Math.cos(a1) * r, cy - Math.sin(a1) * r])
            }
        }
    }

    const finite = segments.filter(segment => segment.every(Number.isFinite))
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    for (const [x1, y1, x2, y2] of finite) {
        minX = Math.min(minX, x1, x2)
        minY = Math.min(minY, y1, y2)
        maxX = Math.max(maxX, x1, x2)
        maxY = Math.max(maxY, y1, y2)
    }

    const unit = UNIT_SCALES[insUnits] ?? { scale: 1, label: 'unknown units (assumed millimetres)' }

    return {
        segments: finite.map(([x1, y1, x2, y2]) => [x1 - minX, y1 - minY, x2 - minX, y2 - minY]),
        unitScale: unit.scale,
        unitLabel: unit.label,
        bounds: { minX: 0, minY: 0, maxX: maxX - minX, maxY: maxY - minY }
    }
}
