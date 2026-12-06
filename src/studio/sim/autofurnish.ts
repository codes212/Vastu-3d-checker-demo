import type {
    Direction8,
    Floor,
    PlacedObject,
    Project,
    RoomType,
    Vec2
} from '@/studio/model/types'
import type { Rng } from '@/studio/sim/rng'

import { defaultMaterials, getAsset } from '@/studio/assets/catalog'
import { convexOverlap, objectCorners } from '@/studio/geometry/collision'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox, pointInPolygon } from '@/studio/geometry/polygon'
import { distanceToSegment } from '@/studio/geometry/segment'
import { add, rotate } from '@/studio/geometry/vec'
import { pointOnWall, wallNormal } from '@/studio/geometry/walls'
import { uid } from '@/studio/model/factory'
import { rotationFacing } from '@/studio/store/actions'
import { direction8FromBearing } from '@/studio/vastu/directions'
import { bearingOfVector, eastVector, northVector } from '@/studio/vastu/frame'
import { createRng } from '@/studio/sim/rng'

export type FurnishStyle = 'modern' | 'minimalist' | 'traditional' | 'contemporary' | 'luxury' | 'scandinavian' | 'classic'

export type FurnishBudget = 'basic' | 'standard' | 'premium'

export type VastuIntent = 'comply' | 'ignore' | 'violate'

export interface FurnishOptions {
    style: FurnishStyle
    budget: FurnishBudget
    vastu: VastuIntent
    includeDecor: boolean
    roomIds?: string[]
    rng?: Rng
}

export interface FurnishResult {
    objects: PlacedObject[]
    skipped: Array<{ room: string, item: string, reason: string }>
}

export const STYLE_PALETTES: Record<FurnishStyle, { label: string, wood: string, fabric: string, accent: string }> = {
    modern: { label: 'Modern', wood: '#5e4632', fabric: '#9aa0a3', accent: '#c8892b' },
    minimalist: { label: 'Minimalist', wood: '#d2b993', fabric: '#e8e4dc', accent: '#9aa79a' },
    traditional: { label: 'Traditional Indian', wood: '#5a3a22', fabric: '#a8643f', accent: '#c9a050' },
    contemporary: { label: 'Contemporary', wood: '#7a5537', fabric: '#c7b49a', accent: '#4f7a7a' },
    luxury: { label: 'Luxury', wood: '#3d2a1e', fabric: '#2f3b4c', accent: '#c9a050' },
    scandinavian: { label: 'Scandinavian', wood: '#d8c3a0', fabric: '#d9d6cf', accent: '#8fa3b5' },
    classic: { label: 'Classic', wood: '#6e4b33', fabric: '#b39c7d', accent: '#7a2e2e' }
}

type Placement = 'wall' | 'corner' | 'centre' | 'beside-bed' | 'front-of-sofa' | 'opposite-sofa' | 'wall-mounted' | 'grid' | 'wall-repeat' | 'stairs'

type Orient = 'bed' | 'stove' | 'desk' | 'safe' | 'mandir' | 'cashier' | 'painting-south' | 'painting-east' | 'mirror' | null

interface FurnishItem {
    asset: string
    placement: Placement
    orient?: Orient
    alternatives?: string[]
    tier?: FurnishBudget
    decor?: boolean
    count?: number
    preferZones?: Direction8[]
}

const PLANS: Partial<Record<RoomType, FurnishItem[]>> = {
    'master-bedroom': [
        { asset: 'bed-king', placement: 'wall', orient: 'bed', alternatives: ['bed-double', 'bed-single'] },
        { asset: 'side-table', placement: 'beside-bed', count: 2, tier: 'standard' },
        { asset: 'wardrobe', placement: 'corner', preferZones: ['SW', 'S', 'W'] },
        { asset: 'dressing-table', placement: 'wall', tier: 'standard' },
        { asset: 'rug', placement: 'centre', tier: 'premium', decor: true },
        { asset: 'mountain-painting', placement: 'wall-mounted', orient: 'painting-south', decor: true, tier: 'premium' }
    ],
    bedroom: [
        { asset: 'bed-double', placement: 'wall', orient: 'bed', alternatives: ['bed-single'] },
        { asset: 'side-table', placement: 'beside-bed', count: 1, tier: 'standard' },
        { asset: 'wardrobe', placement: 'corner', preferZones: ['SW', 'S', 'W'], alternatives: ['cabinet'] },
        { asset: 'study-table', placement: 'wall', orient: 'desk', tier: 'premium' }
    ],
    'guest-bedroom': [
        { asset: 'bed-double', placement: 'wall', orient: 'bed', alternatives: ['bed-single'] },
        { asset: 'side-table', placement: 'beside-bed', count: 1, tier: 'standard' },
        { asset: 'wardrobe', placement: 'corner', alternatives: ['cabinet'] }
    ],
    'kids-bedroom': [
        { asset: 'bed-single', placement: 'wall', orient: 'bed' },
        { asset: 'study-table', placement: 'wall', orient: 'desk' },
        { asset: 'wardrobe', placement: 'corner', alternatives: ['cabinet'] },
        { asset: 'bookshelf', placement: 'wall', tier: 'standard' }
    ],
    living: [
        { asset: 'sofa-l', placement: 'wall', alternatives: ['sofa-3', 'armchair'], tier: 'premium' },
        { asset: 'sofa-3', placement: 'wall', alternatives: ['armchair'] },
        { asset: 'coffee-table', placement: 'front-of-sofa' },
        { asset: 'tv-unit', placement: 'opposite-sofa', tier: 'standard' },
        { asset: 'armchair', placement: 'corner', tier: 'standard' },
        { asset: 'rug', placement: 'centre', decor: true, tier: 'standard' },
        { asset: 'indoor-plant', placement: 'corner', decor: true, preferZones: ['N', 'E', 'NE'] },
        { asset: 'seven-horse-painting', placement: 'wall-mounted', orient: 'painting-south', decor: true, tier: 'premium' }
    ],
    dining: [
        { asset: 'dining-6', placement: 'centre', alternatives: ['dining-4'] },
        { asset: 'cabinet', placement: 'wall', tier: 'standard' }
    ],
    kitchen: [
        { asset: 'kitchen-counter-l', placement: 'corner', alternatives: ['kitchen-counter'], preferZones: ['SE', 'S', 'E'] },
        { asset: 'hob', placement: 'wall', orient: 'stove' },
        { asset: 'sink', placement: 'wall', preferZones: ['NE', 'N', 'E'] },
        { asset: 'refrigerator', placement: 'corner', preferZones: ['SW', 'NW', 'S', 'W'] }
    ],
    toilet: [
        { asset: 'wc', placement: 'corner' },
        { asset: 'basin', placement: 'wall' },
        { asset: 'shower', placement: 'corner', tier: 'standard' }
    ],
    bathroom: [
        { asset: 'wc', placement: 'corner' },
        { asset: 'basin', placement: 'wall' },
        { asset: 'bathtub', placement: 'wall', alternatives: ['shower'] }
    ],
    puja: [
        { asset: 'puja-mandir', placement: 'wall', orient: 'mandir' },
        { asset: 'diya', placement: 'corner', tier: 'standard', preferZones: ['SE', 'E'] },
        { asset: 'om-symbol', placement: 'wall-mounted', orient: 'painting-east', decor: true }
    ],
    study: [
        { asset: 'study-table', placement: 'wall', orient: 'desk' },
        { asset: 'office-chair', placement: 'centre', tier: 'standard' },
        { asset: 'bookshelf', placement: 'wall' }
    ],
    store: [
        { asset: 'bookshelf', placement: 'wall-repeat', count: 2, alternatives: ['cabinet'] }
    ],
    utility: [
        { asset: 'washing-machine', placement: 'wall' },
        { asset: 'cabinet', placement: 'wall', tier: 'standard' }
    ],
    foyer: [
        { asset: 'shoe-rack', placement: 'wall' },
        { asset: 'small-plant', placement: 'corner', decor: true }
    ],
    hall: [
        { asset: 'small-plant', placement: 'corner', decor: true, tier: 'standard' }
    ],
    balcony: [
        { asset: 'small-plant', placement: 'corner', decor: true, count: 2 },
        { asset: 'garden-bench', placement: 'wall', tier: 'premium' }
    ],
    garage: [
        { asset: 'car', placement: 'centre' }
    ],
    courtyard: [
        { asset: 'tulsi', placement: 'centre' },
        { asset: 'small-plant', placement: 'corner', decor: true, count: 2 }
    ],
    reception: [
        { asset: 'reception-desk', placement: 'wall' },
        { asset: 'armchair', placement: 'corner', count: 2, tier: 'standard' },
        { asset: 'indoor-plant', placement: 'corner', decor: true }
    ],
    lobby: [
        { asset: 'armchair', placement: 'corner', count: 2 },
        { asset: 'indoor-plant', placement: 'corner', decor: true }
    ],
    cabin: [
        { asset: 'office-desk', placement: 'wall', orient: 'desk' },
        { asset: 'office-chair', placement: 'centre' },
        { asset: 'cash-locker', placement: 'corner', orient: 'safe', preferZones: ['SW', 'S', 'W'] },
        { asset: 'bookshelf', placement: 'wall', tier: 'standard' }
    ],
    workstations: [
        { asset: 'workstation', placement: 'grid', count: 6 }
    ],
    conference: [
        { asset: 'conference-table', placement: 'centre', alternatives: ['dining-6', 'dining-4'] }
    ],
    pantry: [
        { asset: 'kitchen-counter', placement: 'wall' },
        { asset: 'refrigerator', placement: 'corner' }
    ],
    accounts: [
        { asset: 'office-desk', placement: 'wall', orient: 'desk' },
        { asset: 'cash-locker', placement: 'corner', orient: 'safe', preferZones: ['SW', 'S', 'W'] }
    ],
    server: [
        { asset: 'cabinet', placement: 'wall-repeat', count: 2 }
    ],
    retail: [
        { asset: 'display-rack', placement: 'wall-repeat', count: 4 },
        { asset: 'cash-counter', placement: 'corner', orient: 'cashier', preferZones: ['SW', 'S', 'W'] },
        { asset: 'indoor-plant', placement: 'corner', decor: true }
    ],
    production: [
        { asset: 'machine', placement: 'grid', count: 4 }
    ],
    'raw-material': [
        { asset: 'pallet-rack', placement: 'wall-repeat', count: 4 }
    ],
    'finished-goods': [
        { asset: 'pallet-rack', placement: 'wall-repeat', count: 3 }
    ],
    generator: [
        { asset: 'generator', placement: 'centre' }
    ],
    staircase: [
        { asset: 'stairs-straight', placement: 'stairs' }
    ]
}

const TIER_ORDER: Record<FurnishBudget, number> = { basic: 0, standard: 1, premium: 2 }

interface Side {
    a: Vec2
    b: Vec2
    inward: Vec2
    length: number
    wallId: string | null
}

interface RoomContext {
    floor: Floor
    polygon: Vec2[]
    inner: { minX: number, minY: number, maxX: number, maxY: number }
    sides: Side[]
    keepOut: Vec2[][]
    placed: PlacedObject[]
    north: Vec2
    east: Vec2
    frame: { north: Vec2, east: Vec2 }
    centre: Vec2
}

const directionOf = (ctx: RoomContext, vector: Vec2): Direction8 => direction8FromBearing(bearingOfVector(ctx.frame, vector))

const zoneOfPointInRoom = (ctx: RoomContext, point: Vec2): Direction8 | 'C' => {
    const w = ctx.inner.maxX - ctx.inner.minX
    const h = ctx.inner.maxY - ctx.inner.minY
    const dx = point.x - ctx.centre.x
    const dy = point.y - ctx.centre.y
    if (Math.abs(dx) < w / 6 && Math.abs(dy) < h / 6) return 'C'
    return directionOf(ctx, { x: dx, y: dy })
}

const preferredFor = (orient: Orient, intent: VastuIntent): Direction8[] | null => {
    if (intent === 'ignore' || !orient) return null

    const comply: Record<Exclude<Orient, null>, Direction8[]> = {
        bed: ['S', 'E', 'SE', 'SW'],
        stove: ['E'],
        desk: ['N', 'E', 'NE'],
        safe: ['N', 'E', 'NE'],
        mandir: ['E', 'W'],
        cashier: ['N', 'E', 'NE'],
        'painting-south': ['S'],
        'painting-east': ['E', 'NE'],
        mirror: ['N', 'E']
    }

    const violate: Record<Exclude<Orient, null>, Direction8[]> = {
        bed: ['N'],
        stove: ['W', 'S'],
        desk: ['S', 'W'],
        safe: ['S', 'W'],
        mandir: ['S', 'N'],
        cashier: ['S', 'W'],
        'painting-south': ['N'],
        'painting-east': ['W', 'SW'],
        mirror: ['S', 'W']
    }

    return intent === 'comply' ? comply[orient] : violate[orient]
}

/** The direction an orientation rule measures for an object placed against a side. */
const measuredDirection = (ctx: RoomContext, side: Side, orient: Orient): Direction8 => {
    const towardWall = { x: -side.inward.x, y: -side.inward.y }

    if (orient === 'safe' || orient === 'mandir' || orient === 'cashier') return directionOf(ctx, side.inward)

    return directionOf(ctx, towardWall)
}

const fitsRoom = (ctx: RoomContext, object: PlacedObject, margin = 20): boolean => {
    const corners = objectCorners(object)

    for (const corner of corners) {
        if (corner.x < ctx.inner.minX - 1 || corner.x > ctx.inner.maxX + 1 || corner.y < ctx.inner.minY - 1 || corner.y > ctx.inner.maxY + 1) return false
        if (!pointInPolygon(corner, ctx.polygon)) return false
    }

    for (const other of ctx.placed) {
        const asset = getAsset(other.assetId)
        if (asset?.plan === 'rug' || getAsset(object.assetId)?.plan === 'rug') continue
        if (asset?.mount === 'wall' || getAsset(object.assetId)?.mount === 'wall') continue
        if (convexOverlap(corners, objectCorners(other), -margin)) return false
    }

    if (getAsset(object.assetId)?.plan !== 'rug') {
        for (const zone of ctx.keepOut) {
            if (convexOverlap(corners, zone, 0)) return false
        }
    }

    return true
}

const makeObject = (assetId: string, position: Vec2, rotation: number, palette: { wood: string, fabric: string, accent: string }, overrides: Partial<PlacedObject> = {}): PlacedObject | null => {
    const asset = getAsset(assetId)
    if (!asset) return null

    const materials = defaultMaterials(asset)
    if (materials.wood && asset.category !== 'vastu' && asset.category !== 'kitchen') materials.wood = palette.wood
    if (materials.fabric) materials.fabric = palette.fabric
    if (materials.accent && asset.category !== 'vastu') materials.accent = palette.accent

    return {
        id: uid('obj'),
        assetId,
        name: asset.name,
        position: { x: Math.round(position.x), y: Math.round(position.y) },
        elevation: asset.elevation ?? 0,
        rotation: Math.round(((rotation % 360) + 360) % 360 * 10) / 10,
        size: { ...asset.size },
        materials,
        wallId: null,
        ...overrides
    }
}

const sidePositions = (side: Side, length: number, corner: boolean): number[] => {
    const usable = side.length - length
    if (usable < 0) return []
    if (corner) return [0, usable]
    return [usable / 2, usable * 0.25, usable * 0.75, usable * 0.1, usable * 0.9, 0, usable]
}

const placeAgainstSide = (ctx: RoomContext, side: Side, assetId: string, offset: number, palette: FurnishPalette, depthOverride?: number): PlacedObject | null => {
    const asset = getAsset(assetId)
    if (!asset) return null

    const depth = depthOverride ?? asset.size.d
    const direction = { x: (side.b.x - side.a.x) / side.length, y: (side.b.y - side.a.y) / side.length }
    const along = add(side.a, { x: direction.x * (offset + asset.size.w / 2), y: direction.y * (offset + asset.size.w / 2) })
    const position = add(along, { x: side.inward.x * (depth / 2 + 10), y: side.inward.y * (depth / 2 + 10) })

    return makeObject(assetId, position, rotationFacing(side.inward), palette)
}

type FurnishPalette = { wood: string, fabric: string, accent: string }

const roomContext = (project: Project, floor: Floor, roomId: string, existing: PlacedObject[]): RoomContext | null => {
    const geometry = getFloorGeometry(floor)
    const polygon = geometry.rooms.get(roomId)?.polygon
    if (!polygon) return null

    const box = bbox(polygon)
    let maxHalfWall = 60

    for (const wall of floor.walls) {
        if (wall.kind === 'separator') continue
        for (let i = 0; i < polygon.length; i++) {
            const p = polygon[i]
            const q = polygon[(i + 1) % polygon.length]
            const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
            if (distanceToSegment(mid, wall.a, wall.b) < 3) maxHalfWall = Math.max(maxHalfWall, wall.thickness / 2)
        }
    }

    const inset = maxHalfWall + 15
    const inner = { minX: box.minX + inset, minY: box.minY + inset, maxX: box.maxX - inset, maxY: box.maxY - inset }

    if (inner.maxX - inner.minX < 400 || inner.maxY - inner.minY < 400) return null

    const findWall = (a: Vec2, b: Vec2): string | null => {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        let best: { id: string, d: number } | null = null
        for (const wall of floor.walls) {
            if (wall.kind === 'separator') continue
            const d = distanceToSegment(mid, wall.a, wall.b)
            if (d < inset + 40 && (!best || d < best.d)) best = { id: wall.id, d }
        }
        return best?.id ?? null
    }

    const corners = [
        { x: inner.minX, y: inner.minY },
        { x: inner.maxX, y: inner.minY },
        { x: inner.maxX, y: inner.maxY },
        { x: inner.minX, y: inner.maxY }
    ]

    const inwards = [{ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }]
    const sides: Side[] = corners.map((a, index) => {
        const b = corners[(index + 1) % 4]
        return { a, b, inward: inwards[index], length: Math.hypot(b.x - a.x, b.y - a.y), wallId: findWall(a, b) }
    })

    const keepOut: Vec2[][] = []

    for (const opening of floor.openings) {
        if (opening.kind === 'window') continue
        const wall = floor.walls.find(entry => entry.id === opening.wallId)
        if (!wall) continue

        const centre = pointOnWall(wall, opening.offset)

        let onBoundary = false
        for (let i = 0; i < polygon.length; i++) {
            if (distanceToSegment(centre, polygon[i], polygon[(i + 1) % polygon.length]) < 5) onBoundary = true
        }
        if (!onBoundary) continue

        const n = wallNormal(wall)
        const depth = opening.width + 200
        const half = (opening.width + 200) / 2
        const dir = { x: -n.y, y: n.x }

        keepOut.push([
            { x: centre.x + dir.x * half + n.x * depth, y: centre.y + dir.y * half + n.y * depth },
            { x: centre.x - dir.x * half + n.x * depth, y: centre.y - dir.y * half + n.y * depth },
            { x: centre.x - dir.x * half - n.x * depth, y: centre.y - dir.y * half - n.y * depth },
            { x: centre.x + dir.x * half - n.x * depth, y: centre.y + dir.y * half - n.y * depth }
        ])
    }

    const placed = existing.filter(object => pointInPolygon(object.position, polygon))
    const north = northVector(project.site.northAngle)
    const east = eastVector(project.site.northAngle)

    return {
        floor,
        polygon,
        inner,
        sides,
        keepOut,
        placed,
        north,
        east,
        frame: { north, east },
        centre: { x: (inner.minX + inner.maxX) / 2, y: (inner.minY + inner.maxY) / 2 }
    }
}

const tryWall = (ctx: RoomContext, item: FurnishItem, assetId: string, intent: VastuIntent, palette: FurnishPalette, corner: boolean, rng: Rng): PlacedObject | null => {
    const asset = getAsset(assetId)
    if (!asset) return null

    const preferred = preferredFor(item.orient ?? null, intent)
    const scored = ctx.sides.map((side, index) => {
        let score = side.length / 1000
        if (preferred) score += preferred.includes(measuredDirection(ctx, side, item.orient ?? null)) ? 100 : 0
        score += rng() * 0.5
        return { side, index, score }
    }).sort((a, b) => b.score - a.score)

    for (const { side } of scored) {
        const offsets = sidePositions(side, asset.size.w, corner)
        const ranked = item.preferZones && intent !== 'ignore'
            ? offsets.map(offset => {
                const candidate = placeAgainstSide(ctx, side, assetId, offset, palette)
                const zone = candidate ? zoneOfPointInRoom(ctx, candidate.position) : 'C'
                const wanted = intent === 'violate' ? ['NE', 'N', 'E'] : item.preferZones!
                return { offset, score: wanted.includes(zone as Direction8) ? 1 : 0 }
            }).sort((a, b) => b.score - a.score).map(entry => entry.offset)
            : offsets

        for (const offset of ranked) {
            const candidate = placeAgainstSide(ctx, side, assetId, offset, palette)
            if (candidate && fitsRoom(ctx, candidate)) return candidate
        }
    }

    return null
}

const placeItem = (ctx: RoomContext, item: FurnishItem, intent: VastuIntent, palette: FurnishPalette, rng: Rng): PlacedObject[] => {
    const candidates = [item.asset, ...(item.alternatives ?? [])]

    for (const assetId of candidates) {
        const asset = getAsset(assetId)
        if (!asset) continue

        if (item.placement === 'wall' || item.placement === 'corner') {
            const result = tryWall(ctx, item, assetId, intent, palette, item.placement === 'corner', rng)
            if (result) return [result]
            continue
        }

        if (item.placement === 'centre') {
            const centre = ctx.centre
            const rotations = (ctx.inner.maxX - ctx.inner.minX) >= (ctx.inner.maxY - ctx.inner.minY) ? [0, 90] : [90, 0]
            for (const rotation of rotations) {
                const candidate = makeObject(assetId, centre, rotation, palette)
                if (candidate && fitsRoom(ctx, candidate)) return [candidate]
            }
            continue
        }

        if (item.placement === 'beside-bed') {
            const bed = ctx.placed.find(object => getAsset(object.assetId)?.tags.includes('bed'))
            if (!bed) return []
            const results: PlacedObject[] = []
            for (const side of [-1, 1].slice(0, item.count ?? 2)) {
                const local = { x: side * (bed.size.w / 2 + asset.size.w / 2 + 40), y: -bed.size.d / 2 + asset.size.d / 2 + 20 }
                const position = add(bed.position, rotate(local, bed.rotation))
                const candidate = makeObject(assetId, position, bed.rotation, palette)
                if (candidate && fitsRoom(ctx, candidate)) {
                    results.push(candidate)
                    ctx.placed.push(candidate)
                }
            }
            results.forEach(() => ctx.placed.pop())
            return results
        }

        if (item.placement === 'front-of-sofa' || item.placement === 'opposite-sofa') {
            const sofa = ctx.placed.find(object => getAsset(object.assetId)?.plan === 'sofa' || getAsset(object.assetId)?.plan === 'sofa-l' || getAsset(object.assetId)?.plan === 'armchair')
            if (!sofa) {
                const result = tryWall(ctx, item, assetId, intent, palette, false, rng)
                return result ? [result] : []
            }

            if (item.placement === 'front-of-sofa') {
                const local = { x: getAsset(sofa.assetId)?.plan === 'sofa-l' ? -sofa.size.w * 0.12 : 0, y: Math.min(sofa.size.d, 950) / 2 + 420 + asset.size.d / 2 - (getAsset(sofa.assetId)?.plan === 'sofa-l' ? (sofa.size.d - 950) / 2 : 0) }
                const position = add(sofa.position, rotate(local, sofa.rotation))
                const candidate = makeObject(assetId, position, sofa.rotation, palette)
                if (candidate && fitsRoom(ctx, candidate)) return [candidate]
                continue
            }

            const facing = rotate({ x: 0, y: 1 }, sofa.rotation)
            const opposite = ctx.sides.find(side => side.inward.x * facing.x + side.inward.y * facing.y < -0.9)
            if (opposite) {
                for (const offset of sidePositions(opposite, asset.size.w, false)) {
                    const candidate = placeAgainstSide(ctx, opposite, assetId, offset, palette)
                    if (candidate && fitsRoom(ctx, candidate)) return [candidate]
                }
            }
            continue
        }

        if (item.placement === 'wall-mounted') {
            const preferred = preferredFor(item.orient ?? null, intent)
            const sides = [...ctx.sides].sort((a, b) => {
                const da = preferred?.includes(directionOf(ctx, { x: -a.inward.x, y: -a.inward.y })) ? 1 : 0
                const db = preferred?.includes(directionOf(ctx, { x: -b.inward.x, y: -b.inward.y })) ? 1 : 0
                return db - da || b.length - a.length
            })

            for (const side of sides) {
                if (side.length < asset.size.w + 200) continue
                const offset = (side.length - asset.size.w) / 2
                const direction = { x: (side.b.x - side.a.x) / side.length, y: (side.b.y - side.a.y) / side.length }
                const along = add(side.a, { x: direction.x * (offset + asset.size.w / 2), y: direction.y * (offset + asset.size.w / 2) })
                const position = add(along, { x: side.inward.x * (asset.size.d / 2 - 5), y: side.inward.y * (asset.size.d / 2 - 5) })
                const candidate = makeObject(assetId, position, rotationFacing(side.inward), palette, { wallId: side.wallId })
                if (candidate) return [candidate]
            }
            continue
        }

        if (item.placement === 'wall-repeat') {
            const results: PlacedObject[] = []
            const sides = [...ctx.sides].sort((a, b) => b.length - a.length)
            for (const side of sides) {
                for (let offset = 50; offset + asset.size.w <= side.length - 50; offset += asset.size.w + 120) {
                    if (results.length >= (item.count ?? 3)) break
                    const candidate = placeAgainstSide(ctx, side, assetId, offset, palette)
                    if (candidate && fitsRoom(ctx, { ...candidate })) {
                        results.push(candidate)
                        ctx.placed.push(candidate)
                    }
                }
            }
            results.forEach(() => ctx.placed.pop())
            if (results.length) return results
            continue
        }

        if (item.placement === 'grid') {
            const results: PlacedObject[] = []
            const aisle = 1100
            const stepX = asset.size.w + aisle
            const stepY = asset.size.d + aisle
            for (let y = ctx.inner.minY + aisle * 0.6 + asset.size.d / 2; y + asset.size.d / 2 <= ctx.inner.maxY - aisle * 0.4; y += stepY) {
                for (let x = ctx.inner.minX + aisle * 0.6 + asset.size.w / 2; x + asset.size.w / 2 <= ctx.inner.maxX - aisle * 0.4; x += stepX) {
                    if (results.length >= (item.count ?? 4)) break
                    const candidate = makeObject(assetId, { x, y }, 0, palette)
                    if (candidate && fitsRoom(ctx, candidate)) {
                        results.push(candidate)
                        ctx.placed.push(candidate)
                    }
                }
            }
            results.forEach(() => ctx.placed.pop())
            if (results.length) return results
            continue
        }

        if (item.placement === 'stairs') {
            const w = ctx.inner.maxX - ctx.inner.minX
            const h = ctx.inner.maxY - ctx.inner.minY
            const long = Math.max(w, h)
            const short = Math.min(w, h)
            const squarish = long / short < 1.5 && short > 1900
            const stairAsset = squarish ? 'stairs-l' : 'stairs-straight'
            const stair = getAsset(stairAsset)
            if (!stair) return []
            const size = squarish
                ? { w: Math.min(w - 50, 2600), d: Math.min(h - 50, 3000), h: ctx.floor.height }
                : { w: Math.min(short - 80, 1100), d: Math.min(long - 100, 4500), h: ctx.floor.height }
            const rotation = !squarish && w > h ? 90 : 0
            const candidate = makeObject(stairAsset, ctx.centre, rotation, palette, { size })
            if (candidate) return [candidate]
        }
    }

    return []
}

/**
 * Places one asset against the best wall of a room for the given orientation rule,
 * used by the remedy engine to re-seat a bed, stove, desk or safe correctly.
 */
export const placeSingleAsset = (project: Project, floor: Floor, roomId: string, assetId: string, orient: Orient, intent: VastuIntent, ignoreIds: string[] = []): PlacedObject | null => {
    const others = floor.objects.filter(object => !ignoreIds.includes(object.id))
    const ctx = roomContext(project, floor, roomId, others)
    if (!ctx) return null

    const palette = STYLE_PALETTES.contemporary
    const item: FurnishItem = { asset: assetId, placement: 'wall', orient }
    const rng = createRng(roomId.length * 97 + assetId.length)

    return tryWall(ctx, item, assetId, intent, palette, false, rng)
}

export type OrientKind = Orient

/**
 * Plans furniture for the rooms of a floor: items go against walls, into corners or
 * the room centre, stay clear of door swings and of each other, and orientation
 * sensitive items (beds, stoves, desks, safes) follow the chosen Vastu intent.
 */
export const planFurnishing = (project: Project, floor: Floor, options: FurnishOptions): FurnishResult => {
    const rng = options.rng ?? createRng(Date.now() % 100000)
    const palette = STYLE_PALETTES[options.style]
    const objects: PlacedObject[] = []
    const skipped: FurnishResult['skipped'] = []
    const existing = [...floor.objects]

    for (const room of floor.rooms) {
        if (options.roomIds && !options.roomIds.includes(room.id)) continue

        const plan = PLANS[room.type]
        if (!plan) continue

        const ctx = roomContext(project, floor, room.id, existing)
        if (!ctx) {
            skipped.push({ room: room.name, item: 'all furniture', reason: 'the room is not enclosed or is too small' })
            continue
        }

        let hasSofa = false

        for (const item of plan) {
            if (item.tier && TIER_ORDER[item.tier] > TIER_ORDER[options.budget]) continue
            if (item.decor && !options.includeDecor) continue
            if (item.asset === 'sofa-3' && hasSofa) continue

            const count = item.placement === 'beside-bed' || item.placement === 'wall-repeat' || item.placement === 'grid' ? 1 : item.count ?? 1

            for (let i = 0; i < count; i++) {
                const placed = placeItem(ctx, item, options.vastu, palette, rng)

                if (!placed.length) {
                    if (!(item.asset === 'sofa-l')) skipped.push({ room: room.name, item: getAsset(item.asset)?.name ?? item.asset, reason: 'no clear space' })
                    break
                }

                for (const object of placed) {
                    ctx.placed.push(object)
                    existing.push(object)
                    objects.push(object)
                    const plan2d = getAsset(object.assetId)?.plan
                    if (plan2d === 'sofa' || plan2d === 'sofa-l') hasSofa = true
                }
            }
        }
    }

    return { objects, skipped }
}
