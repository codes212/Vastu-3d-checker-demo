import type {
    Direction8,
    Floor,
    Project,
    Vec2,
    VastuConfig,
    ZoneId
} from '@/studio/model/types'

import { getWallsGeometry } from '@/studio/geometry/rooms'
import { centroid, pointInPolygon } from '@/studio/geometry/polygon'
import { add, dot, scale, sub } from '@/studio/geometry/vec'
import { direction16FromBearing, direction8FromBearing, normBearing, sector32FromBearing } from '@/studio/vastu/directions'

/**
 * A Vastu reference frame: the boundary the zones are measured against, its centre
 * (Brahmasthan) and the compass axes. "Local" coordinates are (e, n): e grows to the
 * East and n grows to the North, measured from the frame centre.
 */
export interface VastuFrame {
    boundary: 'plot' | 'building'
    polygon: Vec2[]
    northAngle: number
    gridAngle: number
    north: Vec2
    east: Vec2
    gridNorth: Vec2
    gridEast: Vec2
    origin: Vec2
    centre: Vec2
    box: { minE: number, maxE: number, minN: number, maxN: number }
    brahmaFraction: number
    config: VastuConfig
}

export const northVector = (northAngle: number): Vec2 => {
    const r = northAngle * Math.PI / 180
    return { x: Math.sin(r), y: -Math.cos(r) }
}

export const eastVector = (northAngle: number): Vec2 => {
    const r = northAngle * Math.PI / 180
    return { x: Math.cos(r), y: Math.sin(r) }
}

const brahmaFractionFor = (config: VastuConfig): number => config.mandala === '64' ? 0.25 : 1 / 3

const boundaryPolygon = (project: Project, floor: Floor, config: VastuConfig): { polygon: Vec2[], boundary: 'plot' | 'building' } => {
    if (config.reference === 'building') {
        const geometry = getWallsGeometry(floor.walls)

        if (geometry.footprint && geometry.footprint.length >= 3) return { polygon: geometry.footprint, boundary: 'building' }

        const ground = [...project.floors].sort((a, b) => Math.abs(a.level) - Math.abs(b.level))[0]

        if (ground && ground.id !== floor.id) {
            const groundGeometry = getWallsGeometry(ground.walls)
            if (groundGeometry.footprint && groundGeometry.footprint.length >= 3) return { polygon: groundGeometry.footprint, boundary: 'building' }
        }
    }

    return { polygon: project.site.plot, boundary: 'plot' }
}

const frameCache = new WeakMap<Floor, Map<string, VastuFrame>>()

export const getFrame = (project: Project, floor: Floor): VastuFrame => {
    const config = project.vastu
    const key = `${project.site.northAngle}|${config.reference}|${config.centreMethod}|${config.mandala}|${config.gridAlignment}|${config.zoneMethod}|${JSON.stringify(project.site.plot)}`
    const cached = frameCache.get(floor)?.get(key)

    if (cached) return cached

    const { polygon, boundary } = boundaryPolygon(project, floor, config)
    const northAngle = project.site.northAngle
    const gridAngle = config.gridAlignment === 'plan' ? Math.round(northAngle / 90) * 90 : northAngle
    const gridNorth = northVector(gridAngle)
    const gridEast = eastVector(gridAngle)
    const origin = centroid(polygon)

    let minE = Infinity
    let maxE = -Infinity
    let minN = Infinity
    let maxN = -Infinity

    for (const p of polygon) {
        const d = sub(p, origin)
        const e = dot(d, gridEast)
        const n = dot(d, gridNorth)

        minE = Math.min(minE, e)
        maxE = Math.max(maxE, e)
        minN = Math.min(minN, n)
        maxN = Math.max(maxN, n)
    }

    const boxCentre = add(origin, add(scale(gridEast, (minE + maxE) / 2), scale(gridNorth, (minN + maxN) / 2)))
    const centre = config.centreMethod === 'centroid' ? origin : boxCentre

    const frame: VastuFrame = {
        boundary,
        polygon,
        northAngle,
        gridAngle,
        north: northVector(northAngle),
        east: eastVector(northAngle),
        gridNorth,
        gridEast,
        origin,
        centre,
        box: { minE, maxE, minN, maxN },
        brahmaFraction: brahmaFractionFor(config),
        config
    }

    if (!frameCache.has(floor)) frameCache.set(floor, new Map())
    frameCache.get(floor)!.set(key, frame)

    return frame
}

/** Compass bearing (0 = North, 90 = East) of a point seen from the frame centre. */
export const bearingFromCentre = (frame: VastuFrame, point: Vec2): number => {
    const d = sub(point, frame.centre)
    return normBearing(Math.atan2(dot(d, frame.east), dot(d, frame.north)) * 180 / Math.PI)
}

/** Compass bearing of a direction vector given in plan coordinates. */
export const bearingOfVector = (frame: Pick<VastuFrame, 'north' | 'east'>, vector: Vec2): number => normBearing(Math.atan2(dot(vector, frame.east), dot(vector, frame.north)) * 180 / Math.PI)

/** Grid-frame coordinates relative to the frame origin. */
export const toGridLocal = (frame: VastuFrame, point: Vec2): { e: number, n: number } => {
    const d = sub(point, frame.origin)
    return { e: dot(d, frame.gridEast), n: dot(d, frame.gridNorth) }
}

export const fromGridLocal = (frame: VastuFrame, e: number, n: number): Vec2 => add(frame.origin, add(scale(frame.gridEast, e), scale(frame.gridNorth, n)))

export const brahmasthanPolygon = (frame: VastuFrame): Vec2[] => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const centreLocal = toGridLocal(frame, frame.centre)
    const halfE = (width * frame.brahmaFraction) / 2
    const halfN = (height * frame.brahmaFraction) / 2

    return [
        fromGridLocal(frame, centreLocal.e - halfE, centreLocal.n + halfN),
        fromGridLocal(frame, centreLocal.e + halfE, centreLocal.n + halfN),
        fromGridLocal(frame, centreLocal.e + halfE, centreLocal.n - halfN),
        fromGridLocal(frame, centreLocal.e - halfE, centreLocal.n - halfN)
    ]
}

export const inBrahmasthan = (frame: VastuFrame, point: Vec2): boolean => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const local = toGridLocal(frame, point)
    const centreLocal = toGridLocal(frame, frame.centre)

    return Math.abs(local.e - centreLocal.e) <= (width * frame.brahmaFraction) / 2 && Math.abs(local.n - centreLocal.n) <= (height * frame.brahmaFraction) / 2
}

const GRID_ZONES: ZoneId[][] = [
    ['NW', 'N', 'NE'],
    ['W', 'C', 'E'],
    ['SW', 'S', 'SE']
]

const gridCell = (frame: VastuFrame, point: Vec2): { row: number, col: number } => {
    const { e, n } = toGridLocal(frame, point)
    const width = frame.box.maxE - frame.box.minE || 1
    const height = frame.box.maxN - frame.box.minN || 1
    const col = Math.min(2, Math.max(0, Math.floor(((e - frame.box.minE) / width) * 3)))
    const row = Math.min(2, Math.max(0, Math.floor(((frame.box.maxN - n) / height) * 3)))

    return { row, col }
}

/** Classifies a point into one of the eight directions or the centre. */
export const classifyPoint = (frame: VastuFrame, point: Vec2): ZoneId => {
    if (frame.config.zoneMethod === 'grid') {
        const { row, col } = gridCell(frame, point)
        return GRID_ZONES[row][col]
    }

    if (inBrahmasthan(frame, point)) return 'C'

    return direction8FromBearing(bearingFromCentre(frame, point))
}

export interface ZoneDescription {
    zone: ZoneId
    bearing: number
    direction8: Direction8
    direction16: string
    sector32: number
}

export const describePoint = (frame: VastuFrame, point: Vec2): ZoneDescription => {
    const bearing = bearingFromCentre(frame, point)

    return {
        zone: classifyPoint(frame, point),
        bearing,
        direction8: direction8FromBearing(bearing),
        direction16: direction16FromBearing(bearing),
        sector32: sector32FromBearing(bearing)
    }
}

/** A light-weight frame for one room, used for guidance that applies inside a room. */
export const roomFrame = (frame: VastuFrame, polygon: Vec2[]): VastuFrame => {
    const origin = centroid(polygon)
    let minE = Infinity
    let maxE = -Infinity
    let minN = Infinity
    let maxN = -Infinity

    for (const p of polygon) {
        const d = sub(p, origin)
        const e = dot(d, frame.gridEast)
        const n = dot(d, frame.gridNorth)
        minE = Math.min(minE, e)
        maxE = Math.max(maxE, e)
        minN = Math.min(minN, n)
        maxN = Math.max(maxN, n)
    }

    const centre = add(origin, add(scale(frame.gridEast, (minE + maxE) / 2), scale(frame.gridNorth, (minN + maxN) / 2)))

    return {
        ...frame,
        polygon,
        origin,
        centre,
        box: { minE, maxE, minN, maxN },
        brahmaFraction: 1 / 3
    }
}

export const pointInFramePolygon = (frame: VastuFrame, point: Vec2): boolean => pointInPolygon(point, frame.polygon)

/** Corner cells of the 3 by 3 grid with the share of each cell missing from the footprint. */
export const footprintCuts = (frame: VastuFrame, footprint: Vec2[]): Record<'NE' | 'SE' | 'SW' | 'NW', number> => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const result = { NE: 0, SE: 0, SW: 0, NW: 0 }

    if (width <= 0 || height <= 0) return result

    const cells: Record<'NE' | 'SE' | 'SW' | 'NW', { e0: number, n0: number }> = {
        NW: { e0: frame.box.minE, n0: frame.box.maxN - height / 3 },
        NE: { e0: frame.box.maxE - width / 3, n0: frame.box.maxN - height / 3 },
        SW: { e0: frame.box.minE, n0: frame.box.minN },
        SE: { e0: frame.box.maxE - width / 3, n0: frame.box.minN }
    }

    const steps = 12

    for (const key of Object.keys(cells) as Array<keyof typeof cells>) {
        const { e0, n0 } = cells[key]
        let inside = 0

        for (let i = 0; i < steps; i++) {
            for (let j = 0; j < steps; j++) {
                const e = e0 + ((i + 0.5) / steps) * (width / 3)
                const n = n0 + ((j + 0.5) / steps) * (height / 3)
                if (pointInPolygon(fromGridLocal(frame, e, n), footprint)) inside++
            }
        }

        result[key] = 1 - inside / (steps * steps)
    }

    return result
}
