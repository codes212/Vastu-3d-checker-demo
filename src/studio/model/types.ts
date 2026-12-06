/**
 * Core data model for Vastu Interactive Studio.
 * All lengths are millimetres in plan space (x to the right, y downward) unless noted.
 */

// ---------- Primitives ----------

export interface Vec2 {
    x: number
    y: number
}

export type LengthUnit = 'ft-in' | 'ft' | 'm' | 'cm' | 'mm'

// ---------- Vastu ----------

export type Direction8 = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'

export type ZoneId = Direction8 | 'C'

export type ZoneSystem = 8 | 16 | 32

export interface VastuConfig {
    zoneSystem: ZoneSystem
    zoneMethod: 'radial' | 'grid'
    mandala: '81' | '64' | 'none'
    reference: 'building' | 'plot'
    centreMethod: 'bbox' | 'centroid'
    assignment: 'centroid' | 'majority'
    gridAlignment: 'north' | 'plan'
    ruleSetId: string
    disabledRules: string[]
}

// ---------- Surfaces ----------

export interface SurfaceFinish {
    color: string
    materialId: string | null
}

// ---------- Walls and openings ----------

export type WallKind = 'exterior' | 'interior' | 'partition' | 'compound' | 'parapet' | 'separator'

export interface Wall {
    id: string
    a: Vec2
    b: Vec2
    thickness: number
    /** Explicit height in mm, or null to follow the floor height. */
    height: number | null
    kind: WallKind
    sideA: SurfaceFinish
    sideB: SurfaceFinish
    hidden?: boolean
    locked?: boolean
}

export type OpeningKind = 'door' | 'window' | 'opening' | 'gate'

export type OpeningStyle =
    | 'single' | 'double' | 'french' | 'sliding'
    | 'casement' | 'fixed' | 'ventilator'
    | 'arch' | 'gate-double'

export interface Opening {
    id: string
    wallId: string
    kind: OpeningKind
    style: OpeningStyle
    /** Distance of the opening centre from wall end A, in mm. */
    offset: number
    width: number
    height: number
    sill: number
    hinge: 'start' | 'end'
    swing: 'A' | 'B'
    frameColor: string
    isMainEntrance?: boolean
    locked?: boolean
}

// ---------- Rooms ----------

export type RoomType =
    | 'living' | 'kitchen' | 'dining' | 'master-bedroom' | 'bedroom' | 'kids-bedroom' | 'guest-bedroom'
    | 'toilet' | 'bathroom' | 'puja' | 'study' | 'store' | 'utility' | 'staircase' | 'balcony'
    | 'foyer' | 'passage' | 'hall' | 'garage' | 'courtyard' | 'garden' | 'pantry'
    | 'reception' | 'cabin' | 'workstations' | 'conference' | 'accounts' | 'lobby' | 'retail' | 'server' | 'security'
    | 'production' | 'raw-material' | 'finished-goods' | 'generator'
    | 'other'

export interface Room {
    id: string
    name: string
    type: RoomType
    /** A point inside the room; the room polygon is detected from surrounding walls. */
    anchor: Vec2
    floorMaterial: SurfaceFinish
    ceilingColor: string
    ceilingType: 'flat' | 'false-ceiling' | 'none'
    wallFinish?: SurfaceFinish
    locked?: boolean
}

// ---------- Furniture and objects ----------

export interface ObjectSize {
    w: number
    d: number
    h: number
}

export interface PlacedObject {
    id: string
    assetId: string
    name: string
    position: Vec2
    /** Height of the object base above the floor, in mm. */
    elevation: number
    /** Rotation in degrees. */
    rotation: number
    size: ObjectSize
    materials: Record<string, string>
    wallId?: string | null
    groupId?: string | null
    hidden?: boolean
    locked?: boolean
}

// ---------- Annotations ----------

export interface Dimension {
    id: string
    a: Vec2
    b: Vec2
    offset: number
    label?: string
}

export interface Underlay {
    kind: 'image' | 'pdf' | 'vector'
    /** Image data URL, or null when it could not be kept (see localOnly). */
    src: string | null
    fileName: string
    naturalWidth: number
    naturalHeight: number
    position: Vec2
    /** Millimetres per image pixel. */
    scale: number
    rotation: number
    opacity: number
    visible: boolean
    locked: boolean
    calibrated: boolean
    /** True when the image is too large to persist and only lives in this browser session. */
    localOnly?: boolean
    /** Detected wall line segments in image pixels: [x1, y1, x2, y2]. */
    segments?: Array<[number, number, number, number]>
}

// ---------- Floors and project ----------

export interface Floor {
    id: string
    name: string
    level: number
    height: number
    slabThickness: number
    walls: Wall[]
    openings: Opening[]
    rooms: Room[]
    objects: PlacedObject[]
    dimensions: Dimension[]
    underlay: Underlay | null
}

export interface Setbacks {
    top: number
    right: number
    bottom: number
    left: number
}

export type PropertyType =
    | 'custom' | '1bhk' | '2bhk' | '3bhk' | '4bhk' | 'house' | 'villa' | 'apartment'
    | 'office' | 'shop' | 'commercial' | 'industrial' | 'irregular'

export type ProjectSource = 'blank' | 'import' | 'template' | 'generator' | 'challenge' | 'upload' | 'sample' | 'duplicate' | 'generated'

export interface AnalysisSnapshot {
    at: string
    ruleSetId: string
    ruleSetVersion: string
    applicable: number
    passed: number
    findings: Array<{ id: string, ruleId: string, severity: 'major' | 'moderate' | 'minor' }>
}

export interface ProjectScenario {
    seed: number
    template: PropertyType
    difficulty: string
    mode: string
    intendedDoshas: number
}

export interface SimulationRecord {
    id: string
    at: string
    mode: string
    difficulty: string
    seed: number
    initialFindings: number
    resolved: number
    introduced: number
    remaining: number
    moves: number
    hintsUsed: number
    completed: boolean
}

export interface Project {
    schemaVersion: 1
    id: string | null
    name: string
    propertyType: PropertyType
    units: LengthUnit
    site: {
        plot: Vec2[]
        /** Bearing of true North, in degrees clockwise from plan-up. */
        northAngle: number
        setbacks: Setbacks
        latitude: number
        roofStyle: 'flat' | 'gable' | 'hip' | 'parapet'
        roofColor: string
        groundColor: string
    }
    floors: Floor[]
    vastu: VastuConfig
    meta: {
        createdAt: string
        updatedAt: string
        source: ProjectSource
        scratch: boolean
        scenario: ProjectScenario | null
        lastAnalysis: AnalysisSnapshot | null
    }
    simulationHistory: SimulationRecord[]
}

// ---------- Editor selection ----------

export interface SelectionItem {
    kind: 'wall' | 'opening' | 'room' | 'object' | 'dimension'
    id: string
}
