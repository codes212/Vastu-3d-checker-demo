import type {
    Direction8,
    Floor,
    PlacedObject,
    Project,
    RoomType,
    Vec2,
    ZoneId
} from '@/studio/model/types'
import type { Analysis, Finding } from '@/studio/vastu/engine'
import type { OrientKind } from '@/studio/sim/autofurnish'

import { produce } from 'immer'
import { defaultMaterials, getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox, centroid, pointInPolygon } from '@/studio/geometry/polygon'
import { closestPointOnSegment, distanceToSegment, projectParam } from '@/studio/geometry/segment'
import { cross, sub } from '@/studio/geometry/vec'
import { openingFits, wallDirection, wallLength, wallNormal } from '@/studio/geometry/walls'
import { uid } from '@/studio/model/factory'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { rotationFacing, snapToWall } from '@/studio/store/actions'
import { listZones, ZONE_INFO } from '@/studio/vastu/directions'
import { analyseProject } from '@/studio/vastu/engine'
import { bearingOfVector, classifyPoint, getFrame } from '@/studio/vastu/frame'
import { getRule, RULES } from '@/studio/vastu/rules'
import { placeSingleAsset, planFurnishing } from '@/studio/sim/autofurnish'
import { createRng } from '@/studio/sim/rng'

export type SuggestionKind = 'architectural' | 'relocate' | 'rotate' | 'object' | 'colour' | 'interior'

export interface RemedySuggestion {
    id: string
    findingId: string
    ruleName: string
    kind: SuggestionKind
    category: 'Architectural correction' | 'Rearrangement' | 'Traditional remedy'
    title: string
    description: string
    limits?: string
    apply: ((project: Project) => Project) | null
}

const PREFERRED_FOR: Partial<Record<RoomType, ZoneId[]>> = {}

for (const rule of RULES) {
    if (rule.subject.kind === 'room' && rule.check.type === 'zone-prefer') {
        for (const type of rule.subject.types) PREFERRED_FOR[type] = rule.check.zones
    }
}

const AVOID_FOR: Partial<Record<RoomType, ZoneId[]>> = {}

for (const rule of RULES) {
    if (rule.subject.kind === 'room' && rule.check.type === 'zone-avoid') {
        for (const type of rule.subject.types) AVOID_FOR[type] = [...(AVOID_FOR[type] ?? []), ...rule.check.zones]
    }
}

const zoneName = (zone: ZoneId) => zone === 'C' ? 'Brahmasthan' : ZONE_INFO[zone].label

const findFloor = (project: Project, floorId: string): Floor | undefined => project.floors.find(floor => floor.id === floorId)

const roomAcceptable = (type: RoomType, zone: ZoneId | null): boolean => {
    if (!zone) return false
    if (AVOID_FOR[type]?.includes(zone)) return false
    return true
}

const refurnishRooms = (project: Project, floorId: string, roomIds: string[]): Project => {
    const floor = findFloor(project, floorId)
    if (!floor) return project

    const geometry = getFloorGeometry(floor)
    const polygons = roomIds.map(id => geometry.rooms.get(id)?.polygon).filter((polygon): polygon is Vec2[] => Boolean(polygon))

    const cleared = produce(project, draft => {
        const target = draft.floors.find(entry => entry.id === floorId)
        if (!target) return
        target.objects = target.objects.filter(object => {
            const asset = getAsset(object.assetId)
            if (asset?.category === 'structure' || asset?.mount === 'outdoor' || asset?.mount === 'roof') return true
            return !polygons.some(polygon => pointInPolygon(object.position, polygon))
        })
    })

    const clearedFloor = findFloor(cleared, floorId)
    if (!clearedFloor) return cleared

    const result = planFurnishing(cleared, clearedFloor, { style: 'contemporary', budget: 'standard', vastu: 'comply', includeDecor: false, roomIds, rng: createRng(roomIds.join('').length * 31) })

    return produce(cleared, draft => {
        const target = draft.floors.find(entry => entry.id === floorId)
        if (target) target.objects.push(...result.objects)
    })
}

const swapSuggestion = (project: Project, analysis: Analysis, finding: Finding): RemedySuggestion | null => {
    const floor = findFloor(project, finding.floorId)
    const room = floor?.rooms.find(entry => entry.id === finding.subject.id)
    if (!floor || !room) return null

    const preferred = PREFERRED_FOR[room.type]
    if (!preferred?.length) return null

    const currentZone = analysis.rooms[room.id]?.zone ?? null
    const candidates = floor.rooms
        .filter(other => other.id !== room.id && analysis.rooms[other.id]?.enclosed)
        .map(other => ({ other, zone: analysis.rooms[other.id]?.zone ?? null }))
        .filter(entry => entry.zone && preferred.includes(entry.zone) && roomAcceptable(entry.other.type, currentZone))
        .sort((a, b) => preferred.indexOf(a.zone!) - preferred.indexOf(b.zone!))

    const target = candidates[0]
    if (!target) return null

    return {
        id: `swap:${finding.id}`,
        findingId: finding.id,
        ruleName: finding.ruleName,
        kind: 'relocate',
        category: 'Architectural correction',
        title: `Swap ${room.name} with ${target.other.name}`,
        description: `${room.name} moves to the ${zoneName(target.zone!)} and ${target.other.name} takes the ${currentZone ? zoneName(currentZone) : 'current room'}. Room functions are exchanged and both rooms are refurnished.`,
        apply: input => {
            const swapped = produce(input, draft => {
                const draftFloor = draft.floors.find(entry => entry.id === floor.id)
                const a = draftFloor?.rooms.find(entry => entry.id === room.id)
                const b = draftFloor?.rooms.find(entry => entry.id === target.other.id)
                if (!a || !b) return
                const typeA = a.type
                const nameA = a.name
                const floorA = a.floorMaterial
                a.type = b.type
                a.name = b.name
                a.floorMaterial = b.floorMaterial
                b.type = typeA
                b.name = nameA
                b.floorMaterial = floorA
            })
            return refurnishRooms(swapped, floor.id, [room.id, target.other.id])
        }
    }
}

const zoneTarget = (project: Project, floor: Floor, zones: ZoneId[], within: Vec2[] | null, avoid: Vec2): Vec2 | null => {
    const frame = getFrame(project, floor)
    const area = within ?? frame.polygon
    const box = bbox(area)
    const step = Math.max(250, Math.min(box.maxX - box.minX, box.maxY - box.minY) / 12)
    let best: { point: Vec2, score: number } | null = null

    for (let y = box.minY + step / 2; y < box.maxY; y += step) {
        for (let x = box.minX + step / 2; x < box.maxX; x += step) {
            const point = { x, y }
            if (!pointInPolygon(point, area)) continue

            const zone = classifyPoint(frame, point)
            if (!zones.includes(zone)) continue

            const edgeDistance = Math.min(...area.map((p, index) => distanceToSegment(point, p, area[(index + 1) % area.length])))
            const score = Math.min(edgeDistance, 1200) - Math.hypot(point.x - avoid.x, point.y - avoid.y) * 0.02
            if (!best || score > best.score) best = { point, score }
        }
    }

    return best?.point ?? null
}

const relocateObjectSuggestion = (project: Project, finding: Finding): RemedySuggestion | null => {
    const floor = findFloor(project, finding.floorId)
    const object = floor?.objects.find(entry => entry.id === finding.subject.id)
    const asset = object ? getAsset(object.assetId) : null
    if (!floor || !object || !asset) return null

    const rule = getRule(finding.ruleId)
    let zones: ZoneId[] = []

    if (rule?.check.type === 'zone-prefer') zones = rule.check.zones
    else if (rule?.check.type === 'zone-avoid') zones = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as ZoneId[]).filter(zone => !(rule.check as { zones: ZoneId[] }).zones.includes(zone))
    else if (rule?.check.type === 'centre-clear') zones = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    else if (rule?.check.type === 'guidance' && asset.vastu) zones = (asset.vastu.preferred?.length ? asset.vastu.preferred : (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as Direction8[]).filter(zone => !asset.vastu?.avoid?.includes(zone)))
    else if (rule?.check.type === 'indoors') return {
        id: `relocate:${finding.id}`,
        findingId: finding.id,
        ruleName: finding.ruleName,
        kind: 'relocate',
        category: 'Rearrangement',
        title: `Take ${object.name} outdoors`,
        description: 'Remove it from the room; thorny plants are commonly kept outside in the South or West garden.',
        apply: input => produce(input, draft => {
            const target = draft.floors.find(entry => entry.id === floor.id)
            if (target) target.objects = target.objects.filter(entry => entry.id !== object.id)
        })
    }

    if (!zones.length) return null

    const scope = rule?.check.type === 'guidance' ? asset.vastu?.scope ?? (asset.mount === 'wall' ? 'wall' : 'building') : 'building'

    if (scope === 'wall') {
        const geometry = getFloorGeometry(floor)
        const room = floor.rooms.find(entry => {
            const polygon = geometry.rooms.get(entry.id)?.polygon
            return polygon && pointInPolygon(object.position, polygon)
        })
        const polygon = room ? geometry.rooms.get(room.id)?.polygon : null
        if (!polygon) return null

        const frame = getFrame(project, floor)
        const centre = centroid(polygon)
        const sides = polygon.map((p, index) => ({ a: p, b: polygon[(index + 1) % polygon.length] }))
        const match = sides
            .map(side => {
                const mid = { x: (side.a.x + side.b.x) / 2, y: (side.a.y + side.b.y) / 2 }
                const towardWall = { x: mid.x - centre.x, y: mid.y - centre.y }
                const bearing = bearingOfVector(frame, towardWall)
                const direction = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as Direction8[])[Math.floor((((bearing % 360) + 360) % 360 + 22.5) / 45) % 8]
                return { side, mid, direction, length: Math.hypot(side.b.x - side.a.x, side.b.y - side.a.y) }
            })
            .filter(entry => zones.includes(entry.direction) && entry.length > asset.size.w + 300)
            .sort((a, b) => b.length - a.length)[0]

        if (!match) return null

        return {
            id: `relocate:${finding.id}`,
            findingId: finding.id,
            ruleName: finding.ruleName,
            kind: 'relocate',
            category: 'Rearrangement',
            title: `Hang ${object.name} on the ${ZONE_INFO[match.direction].label} wall`,
            description: `Moves it to the ${ZONE_INFO[match.direction].label} wall of the same room, as the object guidance suggests (${listZones(zones)}).`,
            apply: input => produce(input, draft => {
                const target = draft.floors.find(entry => entry.id === floor.id)
                const entry = target?.objects.find(candidate => candidate.id === object.id)
                if (!target || !entry) return
                const snap = snapToWall(target as unknown as Floor, match.mid, entry.size.d, 1500)
                if (snap) {
                    entry.position = snap.position
                    entry.rotation = snap.rotation
                    entry.wallId = snap.wall.id
                }
            })
        }
    }

    let within: Vec2[] | null = null
    if (scope === 'room') {
        const geometry = getFloorGeometry(floor)
        for (const room of floor.rooms) {
            const polygon = geometry.rooms.get(room.id)?.polygon
            if (polygon && pointInPolygon(object.position, polygon)) within = polygon
        }
    }
    else if (asset.mount === 'outdoor') {
        within = project.site.plot
    }

    const target = scope === 'room' && within
        ? zoneTarget(produce(project, draft => {
            draft.vastu.reference = 'building'
        }), floor, zones, within, object.position)
        : zoneTarget(project, floor, zones, within, object.position)

    if (!target) return null

    const frame = getFrame(project, floor)
    const newZone = classifyPoint(frame, target)

    return {
        id: `relocate:${finding.id}`,
        findingId: finding.id,
        ruleName: finding.ruleName,
        kind: 'relocate',
        category: 'Rearrangement',
        title: `Move ${object.name} to the ${zoneName(newZone)}`,
        description: `Places it at a clear spot in the ${zoneName(newZone)}${scope === 'room' ? ' of its room' : ''}. Check that the new spot suits furniture and circulation.`,
        apply: input => produce(input, draft => {
            const targetFloor = draft.floors.find(entry => entry.id === floor.id)
            const entry = targetFloor?.objects.find(candidate => candidate.id === object.id)
            if (entry) entry.position = { x: Math.round(target.x), y: Math.round(target.y) }
        })
    }
}

const rotateSuggestion = (project: Project, finding: Finding): RemedySuggestion | null => {
    const floor = findFloor(project, finding.floorId)
    const object = floor?.objects.find(entry => entry.id === finding.subject.id)
    const asset = object ? getAsset(object.assetId) : null
    if (!floor || !object || !asset) return null

    const geometry = getFloorGeometry(floor)
    const room = floor.rooms.find(entry => {
        const polygon = geometry.rooms.get(entry.id)?.polygon
        return polygon && pointInPolygon(object.position, polygon)
    })
    if (!room) return null

    const orient: OrientKind = asset.tags.includes('bed') ? 'bed' : asset.tags.includes('stove') ? 'stove' : asset.tags.includes('safe') ? (asset.id === 'cash-counter' ? 'cashier' : 'safe') : asset.tags.includes('mandir') ? 'mandir' : 'desk'
    const placed = placeSingleAsset(project, floor, room.id, object.assetId, orient, 'comply', [object.id])
    if (!placed) return null

    return {
        id: `rotate:${finding.id}`,
        findingId: finding.id,
        ruleName: finding.ruleName,
        kind: 'rotate',
        category: 'Rearrangement',
        title: `Re-seat ${object.name} against another wall`,
        description: `Moves it within ${room.name} so it meets the orientation rule, keeping clear of doors and other furniture.`,
        apply: input => produce(input, draft => {
            const targetFloor = draft.floors.find(entry => entry.id === floor.id)
            const entry = targetFloor?.objects.find(candidate => candidate.id === object.id)
            if (!entry) return
            entry.position = placed.position
            entry.rotation = placed.rotation
        })
    }
}

const entranceSuggestion = (project: Project, analysis: Analysis, finding: Finding): RemedySuggestion | null => {
    const floor = findFloor(project, finding.floorId)
    const opening = floor?.openings.find(entry => entry.id === finding.subject.id)
    if (!floor || !opening) return null

    const geometry = getFloorGeometry(floor)
    const footprint = geometry.footprint
    if (!footprint) return null

    const frame = getFrame(project, floor)
    const options: Array<{ wallId: string, offset: number, zone: ZoneId }> = []

    for (const wall of floor.walls) {
        if (wall.kind !== 'exterior') continue
        const length = wallLength(wall)
        for (let offset = 700; offset < length - 700; offset += 300) {
            const point = { x: wall.a.x + wallDirection(wall).x * offset, y: wall.a.y + wallDirection(wall).y * offset }
            const zone = classifyPoint(frame, point)
            if (!['N', 'NE', 'E'].includes(zone)) continue
            if (!openingFits(wall, floor.openings, { offset, width: opening.width, id: opening.id })) continue
            options.push({ wallId: wall.id, offset, zone })
        }
    }

    const best = options.sort((a, b) => ['NE', 'E', 'N'].indexOf(a.zone) - ['NE', 'E', 'N'].indexOf(b.zone))[0]
    if (!best) return null

    void analysis

    return {
        id: `entrance:${finding.id}`,
        findingId: finding.id,
        ruleName: finding.ruleName,
        kind: 'architectural',
        category: 'Architectural correction',
        title: `Move the main door to the ${zoneName(best.zone)}`,
        description: 'Relocates the main entrance opening to an outside wall in a favoured zone. This is a construction change: check structure, steps and access.',
        apply: input => produce(input, draft => {
            const targetFloor = draft.floors.find(entry => entry.id === floor.id)
            const entry = targetFloor?.openings.find(candidate => candidate.id === opening.id)
            const wall = targetFloor?.walls.find(candidate => candidate.id === best.wallId)
            if (!entry || !wall) return
            entry.wallId = best.wallId
            entry.offset = best.offset
            const inside = { x: wall.a.x + wallDirection(wall as never).x * best.offset + wallNormal(wall as never).x * 400, y: wall.a.y + wallDirection(wall as never).y * best.offset + wallNormal(wall as never).y * 400 }
            entry.swing = pointInPolygon(inside, footprint) ? 'A' : 'B'
        })
    }
}

const remedyObjectSuggestions = (project: Project, analysis: Analysis, finding: Finding): RemedySuggestion[] => {
    const rule = getRule(finding.ruleId)
    const floor = findFloor(project, finding.floorId)
    if (!rule || !floor) return []

    const suggestions: RemedySuggestion[] = []

    for (const remedy of rule.remedies) {
        if (remedy.kind === 'colour' && remedy.colors?.length && finding.subject.kind === 'room') {
            const color = remedy.colors[0]
            suggestions.push({
                id: `colour:${finding.id}`,
                findingId: finding.id,
                ruleName: finding.ruleName,
                kind: 'colour',
                category: 'Traditional remedy',
                title: `Repaint ${finding.subject.name}`,
                description: remedy.text,
                limits: remedy.limits,
                apply: input => {
                    const targetFloor = findFloor(input, floor.id)
                    const polygon = targetFloor ? getFloorGeometry(targetFloor).rooms.get(finding.subject.id)?.polygon : null
                    if (!targetFloor || !polygon) return input
                    const inside = centroid(polygon)
                    return produce(input, draft => {
                        const draftFloor = draft.floors.find(entry => entry.id === floor.id)
                        if (!draftFloor) return
                        for (const wall of draftFloor.walls) {
                            const bounds = polygon.some((p, index) => {
                                const q = polygon[(index + 1) % polygon.length]
                                return distanceToSegment({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, wall.a, wall.b) <= 3
                            })
                            if (!bounds) continue
                            const side = cross(wallDirection(wall as never), sub(inside, wall.a)) >= 0 ? 'sideA' : 'sideB'
                            wall[side] = { color, materialId: null }
                        }
                    })
                }
            })
            continue
        }

        if (!remedy.assetId) {
            if (remedy.kind === 'interior') {
                suggestions.push({ id: `note:${finding.id}:${remedy.text.length}`, findingId: finding.id, ruleName: finding.ruleName, kind: 'interior', category: 'Traditional remedy', title: remedy.text, description: 'Practical upkeep suggested alongside the rule.', limits: remedy.limits, apply: null })
            }
            continue
        }

        const asset = getAsset(remedy.assetId)
        if (!asset) continue

        let target: Vec2 | null = null
        let rotation = 0
        let wallId: string | null = null
        const geometry = getFloorGeometry(floor)

        if (finding.subject.kind === 'room') {
            const polygon = geometry.rooms.get(finding.subject.id)?.polygon
            if (polygon) target = centroid(polygon)
        }
        else if (finding.subject.kind === 'opening') {
            const opening = floor.openings.find(entry => entry.id === finding.subject.id)
            const wall = opening ? floor.walls.find(entry => entry.id === opening.wallId) : null
            if (opening && wall) {
                const s = opening.swing === 'A' ? 1 : -1
                const n = wallNormal(wall)
                const along = opening.offset + opening.width / 2 + asset.size.w / 2 + 120
                const base = { x: wall.a.x + wallDirection(wall).x * along, y: wall.a.y + wallDirection(wall).y * along }
                if (asset.mount === 'wall') {
                    target = { x: base.x + n.x * s * (wall.thickness / 2 + asset.size.d / 2 + 2), y: base.y + n.y * s * (wall.thickness / 2 + asset.size.d / 2 + 2) }
                    rotation = rotationFacing({ x: n.x * s, y: n.y * s })
                    wallId = wall.id
                }
                else {
                    target = { x: base.x + n.x * s * 500, y: base.y + n.y * s * 500 }
                }
            }
        }
        else if (finding.zone && finding.zone !== 'C') {
            target = zoneTarget(project, floor, [finding.zone], null, { x: 0, y: 0 })
        }

        if (!target) continue

        if (asset.mount === 'wall' && !wallId) {
            const snap = snapToWall(floor, target, asset.size.d, 4000)
            if (snap) {
                target = snap.position
                rotation = snap.rotation
                wallId = snap.wall.id
            }
        }

        const placedAt = target
        const object: PlacedObject = {
            id: uid('obj'),
            assetId: asset.id,
            name: asset.name,
            position: { x: Math.round(placedAt.x), y: Math.round(placedAt.y) },
            elevation: asset.elevation ?? 0,
            rotation,
            size: { ...asset.size },
            materials: defaultMaterials(asset),
            wallId
        }

        suggestions.push({
            id: `object:${finding.id}:${asset.id}`,
            findingId: finding.id,
            ruleName: finding.ruleName,
            kind: 'object',
            category: 'Traditional remedy',
            title: `Place ${asset.name}${finding.zone ? ` in the ${zoneName(finding.zone)}` : ''}`,
            description: remedy.text,
            limits: remedy.limits ?? 'A remedial object does not change the architecture or remove the underlying defect.',
            apply: input => produce(input, draft => {
                const draftFloor = draft.floors.find(entry => entry.id === floor.id)
                if (draftFloor) draftFloor.objects.push({ ...object, id: uid('obj') })
            })
        })
    }

    void analysis
    return suggestions
}

/**
 * Builds concrete, previewable suggestions for each current finding, keeping
 * architectural corrections separate from traditional remedial suggestions.
 */
export const suggestRemedies = (project: Project): RemedySuggestion[] => {
    const analysis = analyseProject(project)
    const suggestions: RemedySuggestion[] = []

    for (const finding of analysis.findings) {
        const rule = getRule(finding.ruleId)
        if (!rule) continue

        if (finding.subject.kind === 'room' && (rule.check.type === 'zone-avoid' || rule.check.type === 'zone-prefer' || rule.check.type === 'centre-clear')) {
            const swap = swapSuggestion(project, analysis, finding)
            if (swap) suggestions.push(swap)
        }

        if (finding.subject.kind === 'object') {
            if (rule.check.type === 'facing-avoid' || rule.check.type === 'facing-prefer') {
                const rotate = rotateSuggestion(project, finding)
                if (rotate) suggestions.push(rotate)
            }
            else {
                const relocate = relocateObjectSuggestion(project, finding)
                if (relocate) suggestions.push(relocate)
            }
        }

        if (finding.subject.kind === 'opening') {
            const entrance = entranceSuggestion(project, analysis, finding)
            if (entrance) suggestions.push(entrance)
        }

        if (finding.subject.kind === 'building' || (finding.subject.kind === 'room' && rule.corrections.length)) {
            suggestions.push({
                id: `advice:${finding.id}`,
                findingId: finding.id,
                ruleName: finding.ruleName,
                kind: 'architectural',
                category: 'Architectural correction',
                title: rule.corrections[0] ?? 'Architectural change',
                description: rule.corrections.slice(1).join(' ') || 'Discuss this construction change with an architect.',
                apply: null
            })
        }

        suggestions.push(...remedyObjectSuggestions(project, analysis, finding))
    }

    const seen = new Set<string>()
    return suggestions.filter(suggestion => {
        if (seen.has(suggestion.id)) return false
        seen.add(suggestion.id)
        return true
    })
}

export const applySuggestions = (project: Project, suggestions: RemedySuggestion[]): Project => suggestions.reduce((current, suggestion) => suggestion.apply ? suggestion.apply(current) : current, project)

export const roomTypeLabel = (type: RoomType) => getRoomTypeInfo(type).label

export const nearestWallPoint = (floor: Floor, point: Vec2): Vec2 | null => {
    let best: { point: Vec2, d: number } | null = null
    for (const wall of floor.walls) {
        const hit = closestPointOnSegment(point, wall.a, wall.b)
        if (!best || hit.distance < best.d) best = { point: hit.point, d: hit.distance }
    }
    void projectParam
    return best?.point ?? null
}
