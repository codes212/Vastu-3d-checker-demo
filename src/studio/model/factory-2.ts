import type {
    Floor,
    LengthUnit,
    Opening,
    OpeningKind,
    Project,
    ProjectSource,
    PropertyType,
    Room,
    RoomType,
    Vec2,
    VastuConfig,
    Wall,
    WallKind
} from '@/studio/model/types'

import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { MM_PER_FOOT } from '@/studio/model/units'

export const RULE_SET_ID = 'contemporary-directional-v1'

export const DEFAULTS = {
    exteriorWall: 230,
    interiorWall: 115,
    partitionWall: 75,
    compoundWall: 230,
    parapetWall: 115,
    separatorWall: 10,
    floorHeight: 3000,
    slabThickness: 150,
    doorWidth: 900,
    doorHeight: 2100,
    mainDoorWidth: 1050,
    mainDoorHeight: 2250,
    windowWidth: 1200,
    windowHeight: 1200,
    windowSill: 900,
    ventilatorWidth: 600,
    ventilatorHeight: 450,
    ventilatorSill: 1800,
    compoundHeight: 1500,
    parapetHeight: 1000,
    gateWidth: 3000,
    gateHeight: 1500
}

export const WALL_FINISH = {
    interior: '#f2ead9',
    exterior: '#e9dcc4',
    compound: '#d9cdb8',
    ceiling: '#f7f3ea'
}

export const nowIso = (): string => new Date().toISOString()

export const uid = (prefix = 'id'): string => {
    const cryptoRef = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined

    if (cryptoRef && typeof cryptoRef.getRandomValues === 'function') {
        const bytes = new Uint8Array(6)
        cryptoRef.getRandomValues(bytes)

        return `${prefix}_${Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')}`
    }

    return `${prefix}_${Math.random().toString(16).slice(2, 14)}`
}

export const wallThicknessFor = (kind: WallKind): number => {
    if (kind === 'exterior') return DEFAULTS.exteriorWall
    if (kind === 'partition') return DEFAULTS.partitionWall
    if (kind === 'compound') return DEFAULTS.compoundWall
    if (kind === 'parapet') return DEFAULTS.parapetWall
    if (kind === 'separator') return DEFAULTS.separatorWall

    return DEFAULTS.interiorWall
}

export const wallHeightFor = (kind: WallKind): number | null => {
    if (kind === 'compound') return DEFAULTS.compoundHeight
    if (kind === 'parapet') return DEFAULTS.parapetHeight

    return null
}

const roundPoint = (point: Vec2): Vec2 => ({ x: Math.round(point.x), y: Math.round(point.y) })

export const createWall = (a: Vec2, b: Vec2, kind: WallKind = 'interior', overrides: Partial<Wall> = {}): Wall => {
    const color = kind === 'exterior' ? WALL_FINISH.exterior : kind === 'compound' ? WALL_FINISH.compound : WALL_FINISH.interior

    return {
        id: uid('wall'),
        a: roundPoint(a),
        b: roundPoint(b),
        thickness: wallThicknessFor(kind),
        height: wallHeightFor(kind),
        kind,
        sideA: { color, materialId: null },
        sideB: { color, materialId: null },
        ...overrides
    }
}

export const createOpening = (wallId: string, kind: OpeningKind, offset: number, overrides: Partial<Opening> = {}): Opening => {
    const base: Opening = kind === 'window'
        ? {
            id: uid('open'),
            wallId,
            kind,
            style: 'casement',
            offset,
            width: DEFAULTS.windowWidth,
            height: DEFAULTS.windowHeight,
            sill: DEFAULTS.windowSill,
            hinge: 'start',
            swing: 'A',
            frameColor: '#5b4a3a'
        }
        : kind === 'gate'
            ? {
                id: uid('open'),
                wallId,
                kind,
                style: 'gate-double',
                offset,
                width: DEFAULTS.gateWidth,
                height: DEFAULTS.gateHeight,
                sill: 0,
                hinge: 'start',
                swing: 'A',
                frameColor: '#3d3a36'
            }
            : {
                id: uid('open'),
                wallId,
                kind,
                style: kind === 'opening' ? 'arch' : 'single',
                offset,
                width: DEFAULTS.doorWidth,
                height: DEFAULTS.doorHeight,
                sill: 0,
                hinge: 'start',
                swing: 'A',
                frameColor: '#6b4b31'
            }

    return { ...base, ...overrides }
}

export const createRoom = (anchor: Vec2, type: RoomType, name?: string, overrides: Partial<Room> = {}): Room => {
    const info = getRoomTypeInfo(type)

    return {
        id: uid('room'),
        name: name ?? info.defaultName,
        type,
        anchor: roundPoint(anchor),
        floorMaterial: { color: '#cbb58f', materialId: info.floorMaterial },
        ceilingColor: WALL_FINISH.ceiling,
        ceilingType: 'flat',
        ...overrides
    }
}

export const floorName = (level: number): string => {
    if (level === 0) return 'Ground floor'
    if (level < 0) return `Basement ${Math.abs(level)}`
    if (level === 1) return 'First floor'
    if (level === 2) return 'Second floor'
    if (level === 3) return 'Third floor'

    return `Floor ${level}`
}

export const createFloor = (level: number, overrides: Partial<Floor> = {}): Floor => ({
    id: uid('floor'),
    name: floorName(level),
    level,
    height: DEFAULTS.floorHeight,
    slabThickness: DEFAULTS.slabThickness,
    walls: [],
    openings: [],
    rooms: [],
    objects: [],
    dimensions: [],
    underlay: null,
    ...overrides
})

export const defaultVastuConfig = (): VastuConfig => ({
    zoneSystem: 8,
    zoneMethod: 'radial',
    mandala: '81',
    reference: 'building',
    centreMethod: 'bbox',
    assignment: 'centroid',
    gridAlignment: 'north',
    ruleSetId: RULE_SET_ID,
    disabledRules: []
})

export const rectPolygon = (x: number, y: number, w: number, h: number): Vec2[] => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
]

export interface CreateProjectOptions {
    name?: string
    plotWidth?: number
    plotDepth?: number
    northAngle?: number
    units?: LengthUnit
    propertyType?: PropertyType
    source?: ProjectSource
    scratch?: boolean
}

export const createProject = (options: CreateProjectOptions = {}): Project => {
    const {
        name = 'Untitled design',
        plotWidth = 30 * MM_PER_FOOT,
        plotDepth = 40 * MM_PER_FOOT,
        northAngle = 0,
        units = 'ft-in',
        propertyType = 'custom',
        source = 'blank',
        scratch = false
    } = options

    const createdAt = nowIso()

    return {
        schemaVersion: 1,
        id: null,
        name,
        propertyType,
        units,
        site: {
            plot: rectPolygon(0, 0, Math.round(plotWidth), Math.round(plotDepth)),
            northAngle,
            setbacks: { top: 0, right: 0, bottom: 0, left: 0 },
            latitude: 20,
            roofStyle: 'flat',
            roofColor: '#9c8f7e',
            groundColor: '#8fa77a'
        },
        floors: [createFloor(0)],
        vastu: defaultVastuConfig(),
        meta: {
            createdAt,
            updatedAt: createdAt,
            source,
            scratch,
            scenario: null,
            lastAnalysis: null
        },
        simulationHistory: []
    }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const asNumber = (value: unknown, fallback: number): number => typeof value === 'number' && Number.isFinite(value) ? value : fallback

const asPoint = (value: unknown, fallback: Vec2 = { x: 0, y: 0 }): Vec2 => {
    if (!isRecord(value)) return fallback
    return { x: asNumber(value.x, fallback.x), y: asNumber(value.y, fallback.y) }
}

/**
 * Normalises project JSON loaded from storage or an import file. Missing fields are
 * filled with defaults so older saves and hand-edited files keep loading.
 */
export const normalizeProject = (raw: unknown): Project => {
    const base = createProject()

    if (!isRecord(raw)) return base

    const site = isRecord(raw.site) ? raw.site : {}
    const plot = Array.isArray(site.plot) && site.plot.length >= 3 ? site.plot.map(point => asPoint(point)) : base.site.plot
    const setbacks = isRecord(site.setbacks) ? site.setbacks : {}

    const floors: Floor[] = Array.isArray(raw.floors) && raw.floors.length
        ? raw.floors.map((entry, index) => {
            const floor = isRecord(entry) ? entry : {}
            const fallback = createFloor(index)

            return {
                id: typeof floor.id === 'string' ? floor.id : fallback.id,
                name: typeof floor.name === 'string' ? floor.name : fallback.name,
                level: asNumber(floor.level, index),
                height: asNumber(floor.height, DEFAULTS.floorHeight),
                slabThickness: asNumber(floor.slabThickness, DEFAULTS.slabThickness),
                walls: Array.isArray(floor.walls) ? (floor.walls as Wall[]).filter(wall => isRecord(wall) && isRecord(wall.a) && isRecord(wall.b)).map(wall => ({
                    ...createWall(wall.a, wall.b, wall.kind ?? 'interior'),
                    ...wall
                })) : [],
                openings: Array.isArray(floor.openings) ? (floor.openings as Opening[]).filter(isRecord) : [],
                rooms: Array.isArray(floor.rooms) ? (floor.rooms as Room[]).filter(room => isRecord(room) && isRecord(room.anchor)).map(room => ({
                    ...createRoom(room.anchor, room.type ?? 'other'),
                    ...room
                })) : [],
                objects: Array.isArray(floor.objects) ? (floor.objects as Floor['objects']).filter(item => isRecord(item) && typeof item.assetId === 'string').map(item => ({
                    ...item,
                    materials: isRecord(item.materials) ? item.materials : {},
                    elevation: asNumber(item.elevation, 0),
                    rotation: asNumber(item.rotation, 0)
                })) : [],
                dimensions: Array.isArray(floor.dimensions) ? (floor.dimensions as Floor['dimensions']).filter(isRecord) : [],
                underlay: isRecord(floor.underlay) ? floor.underlay as unknown as Floor['underlay'] : null
            }
        })
        : base.floors

    const vastu = isRecord(raw.vastu) ? raw.vastu : {}
    const meta = isRecord(raw.meta) ? raw.meta : {}

    return {
        schemaVersion: 1,
        id: typeof raw.id === 'string' ? raw.id : null,
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : base.name,
        propertyType: typeof raw.propertyType === 'string' ? raw.propertyType as PropertyType : 'custom',
        units: typeof raw.units === 'string' ? raw.units as LengthUnit : base.units,
        site: {
            plot,
            northAngle: asNumber(site.northAngle, 0),
            setbacks: {
                top: asNumber(setbacks.top, 0),
                right: asNumber(setbacks.right, 0),
                bottom: asNumber(setbacks.bottom, 0),
                left: asNumber(setbacks.left, 0)
            },
            latitude: asNumber(site.latitude, 20),
            roofStyle: typeof site.roofStyle === 'string' ? site.roofStyle as Project['site']['roofStyle'] : 'flat',
            roofColor: typeof site.roofColor === 'string' ? site.roofColor : base.site.roofColor,
            groundColor: typeof site.groundColor === 'string' ? site.groundColor : base.site.groundColor
        },
        floors,
        vastu: {
            ...base.vastu,
            ...(vastu as Partial<VastuConfig>),
            disabledRules: Array.isArray(vastu.disabledRules) ? (vastu.disabledRules as unknown[]).filter((id): id is string => typeof id === 'string') : []
        },
        meta: {
            createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : base.meta.createdAt,
            updatedAt: typeof meta.updatedAt === 'string' ? meta.updatedAt : base.meta.updatedAt,
            source: typeof meta.source === 'string' ? meta.source as ProjectSource : 'import',
            scratch: meta.scratch === true,
            scenario: isRecord(meta.scenario) ? meta.scenario as unknown as Project['meta']['scenario'] : null,
            lastAnalysis: isRecord(meta.lastAnalysis) ? meta.lastAnalysis as unknown as Project['meta']['lastAnalysis'] : null
        },
        simulationHistory: Array.isArray(raw.simulationHistory) ? raw.simulationHistory as Project['simulationHistory'] : []
    }
}

export const floorElevations = (project: Project): number[] => {
    const sorted = [...project.floors].sort((a, b) => a.level - b.level)
    const elevations = new Map<string, number>()
    let current = 0

    const groundIndex = sorted.findIndex(floor => floor.level >= 0)
    const above = groundIndex === -1 ? [] : sorted.slice(groundIndex)
    const below = groundIndex === -1 ? sorted : sorted.slice(0, groundIndex)

    for (const floor of above) {
        elevations.set(floor.id, current)
        current += floor.height
    }

    current = 0

    for (const floor of [...below].reverse()) {
        current -= floor.height
        elevations.set(floor.id, current)
    }

    return project.floors.map(floor => elevations.get(floor.id) ?? 0)
}
