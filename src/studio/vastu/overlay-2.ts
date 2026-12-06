import type { Vec2, ZoneId, ZoneSystem } from '@/studio/model/types'
import type { VastuFrame } from '@/studio/vastu/frame'

import { centroid, clipPolygon } from '@/studio/geometry/polygon'
import { add, scale } from '@/studio/geometry/vec'
import {
    DIRECTIONS_16,
    DIRECTIONS_8,
    sectorColor,
    ZONE_INFO
} from '@/studio/vastu/directions'
import { brahmasthanPolygon, fromGridLocal } from '@/studio/vastu/frame'

export interface ZonePolygon {
    key: string
    label: string
    short: string
    zone: ZoneId | null
    polygon: Vec2[]
    labelAt: Vec2
    color: string
}

export const frameBoxPolygon = (frame: VastuFrame): Vec2[] => [
    fromGridLocal(frame, frame.box.minE, frame.box.maxN),
    fromGridLocal(frame, frame.box.maxE, frame.box.maxN),
    fromGridLocal(frame, frame.box.maxE, frame.box.minN),
    fromGridLocal(frame, frame.box.minE, frame.box.minN)
]

const directionAt = (frame: VastuFrame, bearing: number): Vec2 => {
    const r = bearing * Math.PI / 180
    return add(scale(frame.north, Math.cos(r)), scale(frame.east, Math.sin(r)))
}

export const radialZonePolygons = (frame: VastuFrame, system: ZoneSystem): ZonePolygon[] => {
    const box = frameBoxPolygon(frame)
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const radius = Math.hypot(width, height) * 2
    const step = 360 / system
    const result: ZonePolygon[] = []

    for (let i = 0; i < system; i++) {
        const middle = i * step
        const start = middle - step / 2
        const end = middle + step / 2
        const wedge: Vec2[] = [frame.centre]
        const segments = Math.max(1, Math.ceil(step / 15))

        for (let s = 0; s <= segments; s++) {
            const bearing = start + ((end - start) * s) / segments
            wedge.push(add(frame.centre, scale(directionAt(frame, bearing), radius)))
        }

        const clipped = clipPolygon(wedge, box)
        if (clipped.length < 3) continue

        const labelAt = centroid(clipped)

        if (system === 8) {
            const zone = DIRECTIONS_8[i]
            result.push({ key: zone, label: ZONE_INFO[zone].label, short: zone, zone, polygon: clipped, labelAt, color: ZONE_INFO[zone].color })
        }
        else if (system === 16) {
            const name = DIRECTIONS_16[i]
            result.push({ key: name, label: name, short: name, zone: null, polygon: clipped, labelAt, color: sectorColor(i, 16) })
        }
        else {
            result.push({ key: `S${i + 1}`, label: `Sector ${i + 1}`, short: `${i + 1}`, zone: null, polygon: clipped, labelAt, color: sectorColor(i, 32) })
        }
    }

    return result
}

const GRID_LAYOUT: ZoneId[][] = [
    ['NW', 'N', 'NE'],
    ['W', 'C', 'E'],
    ['SW', 'S', 'SE']
]

export const gridZonePolygons = (frame: VastuFrame): ZonePolygon[] => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const result: ZonePolygon[] = []

    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            const zone = GRID_LAYOUT[row][col]
            const e0 = frame.box.minE + (col / 3) * width
            const e1 = frame.box.minE + ((col + 1) / 3) * width
            const n0 = frame.box.maxN - (row / 3) * height
            const n1 = frame.box.maxN - ((row + 1) / 3) * height
            const polygon = [fromGridLocal(frame, e0, n0), fromGridLocal(frame, e1, n0), fromGridLocal(frame, e1, n1), fromGridLocal(frame, e0, n1)]

            result.push({ key: zone, label: ZONE_INFO[zone].label, short: zone === 'C' ? 'C' : zone, zone, polygon, labelAt: centroid(polygon), color: ZONE_INFO[zone].color })
        }
    }

    return result
}

export const zoneOverlay = (frame: VastuFrame): { zones: ZonePolygon[], brahmasthan: Vec2[] } => {
    const config = frame.config
    const zones = config.zoneMethod === 'grid' ? gridZonePolygons(frame) : radialZonePolygons(frame, config.zoneSystem)

    return { zones, brahmasthan: brahmasthanPolygon(frame) }
}
