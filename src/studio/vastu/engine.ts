import type {
    AnalysisSnapshot,
    Direction8,
    Floor,
    PlacedObject,
    Project,
    ZoneId
} from '@/studio/model/types'
import type { AssetDef } from '@/studio/assets/types'
import type { PadaLocation } from '@/studio/vastu/mandala'
import type { RuleCheck, RuleDef, Severity } from '@/studio/vastu/rules'
import type { VastuFrame } from '@/studio/vastu/frame'

import { getAsset } from '@/studio/assets/catalog'
import { objectCorners } from '@/studio/geometry/collision'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { pointInPolygon, samplePolygon } from '@/studio/geometry/polygon'
import { rotate } from '@/studio/geometry/vec'
import { pointOnWall } from '@/studio/geometry/walls'
import { nowIso } from '@/studio/model/factory'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import {
    direction16FromBearing,
    direction8FromBearing,
    listZones,
    sector32FromBearing,
    ZONE_INFO,
    zoneLabel
} from '@/studio/vastu/directions'
import {
    bearingFromCentre,
    bearingOfVector,
    classifyPoint,
    footprintCuts,
    getFrame,
    inBrahmasthan,
    roomFrame
} from '@/studio/vastu/frame'
import { outerPadaAt } from '@/studio/vastu/mandala'
import { RULE_SET_NAME, RULE_SET_VERSION, RULES } from '@/studio/vastu/rules'

export interface FindingSubject {
    kind: 'room' | 'object' | 'opening' | 'building'
    id: string
    name: string
}

export interface Finding {
    id: string
    ruleId: string
    ruleName: string
    severity: Severity
    floorId: string
    floorName: string
    subject: FindingSubject
    zone: ZoneId | null
    direction?: Direction8
    message: string
}

export interface RoomZone {
    roomId: string
    floorId: string
    zone: ZoneId | null
    distribution: Array<{ zone: ZoneId, share: number }>
    bearing: number | null
    direction16: string | null
    sector32: number | null
    centreShare: number
    enclosed: boolean
}

export interface ObjectZone {
    objectId: string
    floorId: string
    zone: ZoneId
    bearing: number
    roomId: string | null
    roomZone: ZoneId | null
    front: Direction8
    back: Direction8
    frontBearing: number
    inCentre: boolean
}

export interface EntranceInfo {
    openingId: string
    floorId: string
    zone: ZoneId
    direction: Direction8
    bearing: number
    pada: PadaLocation | null
}

export interface Analysis {
    ruleSetId: string
    ruleSetName: string
    ruleSetVersion: string
    findings: Finding[]
    passed: number
    applicable: number
    passedChecks: Array<{ ruleId: string, subjectId: string }>
    rooms: Record<string, RoomZone>
    objects: Record<string, ObjectZone>
    entrances: EntranceInfo[]
    cuts: Record<string, Record<'NE' | 'SE' | 'SW' | 'NW', number>>
    notices: string[]
    counts: Record<Severity, number>
    frames: Record<string, VastuFrame>
}

const cache = new WeakMap<Project, Analysis>()

const facingPhrase = (object: PlacedObject, asset: AssetDef | null, vector: 'front' | 'back', direction: Direction8): string => {
    const label = ZONE_INFO[direction].label
    const tags = asset?.tags ?? []

    if (vector === 'back' && tags.includes('bed')) return `The head of ${object.name} points ${label}.`
    if (vector === 'back' && tags.includes('stove')) return `The cook at ${object.name} faces ${label}.`
    if (vector === 'back' && (object.assetId === 'study-table' || object.assetId === 'office-desk')) return `A person seated at ${object.name} faces ${label}.`
    if (vector === 'back') return `${object.name} backs onto the ${label}.`

    return `${object.name} faces ${label}.`
}

const objectMatches = (rule: RuleDef, asset: AssetDef | null, object: PlacedObject): boolean => {
    if (rule.subject.kind !== 'object' || !asset) return false

    const subject = rule.subject

    if (subject.excludeCategories?.includes(asset.category)) return false
    if (subject.assetIds && subject.assetIds.includes(object.assetId)) return true
    if (subject.tags && subject.tags.some(tag => asset.tags.includes(tag))) return true

    return false
}

const zoneViolates = (check: RuleCheck, zone: ZoneId | null): boolean | null => {
    if (!zone) return null
    if (check.type === 'zone-avoid') return check.zones.includes(zone)
    if (check.type === 'zone-prefer') return !check.zones.includes(zone)
    return null
}

export const analyseProject = (project: Project): Analysis => {
    const cached = cache.get(project)
    if (cached) return cached

    const disabled = new Set(project.vastu.disabledRules)
    const rules = RULES.filter(rule => !disabled.has(rule.id))
    const findings: Finding[] = []
    const passedChecks: Array<{ ruleId: string, subjectId: string }> = []
    const rooms: Record<string, RoomZone> = {}
    const objects: Record<string, ObjectZone> = {}
    const entrances: EntranceInfo[] = []
    const cuts: Analysis['cuts'] = {}
    const notices: string[] = []
    const frames: Record<string, VastuFrame> = {}
    let applicable = 0

    const floorData = project.floors.map(floor => {
        const frame = getFrame(project, floor)
        const geometry = getFloorGeometry(floor)
        frames[floor.id] = frame

        for (const room of floor.rooms) {
            const roomGeometry = geometry.rooms.get(room.id)
            const polygon = roomGeometry?.polygon ?? null

            if (!polygon) {
                const zone = classifyPoint(frame, room.anchor)
                const bearing = bearingFromCentre(frame, room.anchor)

                rooms[room.id] = {
                    roomId: room.id,
                    floorId: floor.id,
                    zone,
                    distribution: [{ zone, share: 1 }],
                    bearing,
                    direction16: direction16FromBearing(bearing),
                    sector32: sector32FromBearing(bearing),
                    centreShare: zone === 'C' ? 1 : 0,
                    enclosed: false
                }

                notices.push(`${room.name} on the ${floor.name.toLowerCase()} is not enclosed by walls, so its zone is estimated from its label.`)
                continue
            }

            const samples = samplePolygon(polygon, 320)
            const counts = new Map<ZoneId, number>()
            let centreCount = 0

            for (const sample of samples) {
                const zone = classifyPoint(frame, sample)
                counts.set(zone, (counts.get(zone) ?? 0) + 1)
                if (frame.config.zoneMethod === 'grid' ? zone === 'C' : inBrahmasthan(frame, sample)) centreCount++
            }

            const total = Math.max(1, samples.length)
            const distribution = Array.from(counts.entries())
                .map(([zone, count]) => ({ zone, share: count / total }))
                .sort((a, b) => b.share - a.share)

            const centroidZone = classifyPoint(frame, roomGeometry!.centroid)
            const zone = project.vastu.assignment === 'majority' && distribution.length ? distribution[0].zone : centroidZone
            const bearing = bearingFromCentre(frame, roomGeometry!.centroid)

            rooms[room.id] = {
                roomId: room.id,
                floorId: floor.id,
                zone,
                distribution,
                bearing,
                direction16: direction16FromBearing(bearing),
                sector32: sector32FromBearing(bearing),
                centreShare: centreCount / total,
                enclosed: true
            }
        }

        for (const object of floor.objects) {
            if (object.hidden) continue

            const zone = classifyPoint(frame, object.position)
            const bearing = bearingFromCentre(frame, object.position)
            const frontVector = rotate({ x: 0, y: 1 }, object.rotation)
            const frontBearing = bearingOfVector(frame, frontVector)
            const corners = objectCorners(object)
            const inCentre = [object.position, ...corners].some(point => inBrahmasthan(frame, point))

            let roomId: string | null = null
            let roomZone: ZoneId | null = null

            for (const room of floor.rooms) {
                const polygon = geometry.rooms.get(room.id)?.polygon
                if (polygon && pointInPolygon(object.position, polygon)) {
                    roomId = room.id
                    roomZone = classifyPoint(roomFrame(frame, polygon), object.position)
                    break
                }
            }

            objects[object.id] = {
                objectId: object.id,
                floorId: floor.id,
                zone,
                bearing,
                roomId,
                roomZone,
                front: direction8FromBearing(frontBearing),
                back: direction8FromBearing(frontBearing + 180),
                frontBearing,
                inCentre
            }
        }

        for (const opening of floor.openings) {
            if (!opening.isMainEntrance) continue

            const wall = floor.walls.find(entry => entry.id === opening.wallId)
            if (!wall) continue

            const point = pointOnWall(wall, opening.offset)
            const bearing = bearingFromCentre(frame, point)

            entrances.push({
                openingId: opening.id,
                floorId: floor.id,
                zone: classifyPoint(frame, point),
                direction: direction8FromBearing(bearing),
                bearing,
                pada: outerPadaAt(frame, point)
            })
        }

        if (frame.boundary === 'building' && geometry.footprint) cuts[floor.id] = footprintCuts(frame, geometry.footprint)

        return { floor, frame }
    })

    const floorById = new Map<string, Floor>(project.floors.map(floor => [floor.id, floor]))

    const record = (rule: RuleDef, subjectId: string, violation: { message: string, subject: FindingSubject, zone: ZoneId | null, floorId: string, direction?: Direction8, severity?: Severity } | null) => {
        applicable++

        if (!violation) {
            passedChecks.push({ ruleId: rule.id, subjectId })
            return
        }

        findings.push({
            id: `${rule.id}:${subjectId}`,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: violation.severity ?? rule.severity,
            floorId: violation.floorId,
            floorName: floorById.get(violation.floorId)?.name ?? '',
            subject: violation.subject,
            zone: violation.zone,
            direction: violation.direction,
            message: violation.message
        })
    }

    const coveredTags = new Set<string>()

    for (const rule of rules) {
        if (rule.subject.kind === 'object' && (rule.check.type === 'zone-avoid' || rule.check.type === 'zone-prefer') && rule.subject.tags) {
            for (const tag of rule.subject.tags) {
                if (['underground-water', 'overhead-tank', 'water-body', 'septic'].includes(tag)) coveredTags.add(tag)
            }
        }
    }

    let entranceNoticeAdded = false

    for (const rule of rules) {
        const subject = rule.subject
        const check = rule.check

        if (subject.kind === 'room') {
            for (const { floor } of floorData) {
                for (const room of floor.rooms) {
                    if (!subject.types.includes(room.type)) continue

                    const info = rooms[room.id]
                    if (!info) continue

                    const roomSubject: FindingSubject = { kind: 'room', id: room.id, name: room.name }

                    if (check.type === 'centre-clear') {
                        const share = info.centreShare
                        const violated = check.minShare > 0 ? share >= check.minShare : share > 0
                        record(rule, room.id, violated ? {
                            message: `${room.name} covers about ${Math.round(share * 100)}% of the Brahmasthan.`,
                            subject: roomSubject,
                            zone: 'C',
                            floorId: floor.id
                        } : null)
                        continue
                    }

                    const violated = zoneViolates(check, info.zone)
                    if (violated === null) continue

                    const label = getRoomTypeInfo(room.type).label.toLowerCase()
                    const message = check.type === 'zone-prefer'
                        ? `${room.name} (${label}) is in the ${zoneLabel(info.zone)}; this rule set prefers the ${listZones(check.zones)}.`
                        : `${room.name} (${label}) is in the ${zoneLabel(info.zone)}.`

                    record(rule, room.id, violated ? { message, subject: roomSubject, zone: info.zone, floorId: floor.id } : null)
                }
            }

            continue
        }

        if (subject.kind === 'object') {
            for (const { floor } of floorData) {
                for (const object of floor.objects) {
                    if (object.hidden) continue

                    const asset = getAsset(object.assetId)
                    if (!objectMatches(rule, asset, object)) continue

                    const info = objects[object.id]
                    if (!info) continue

                    const objectSubject: FindingSubject = { kind: 'object', id: object.id, name: object.name }

                    if (check.type === 'centre-clear') {
                        record(rule, object.id, info.inCentre ? {
                            message: `${object.name} stands on the Brahmasthan.`,
                            subject: objectSubject,
                            zone: 'C',
                            floorId: floor.id
                        } : null)
                        continue
                    }

                    if (check.type === 'indoors') {
                        record(rule, object.id, info.roomId ? {
                            message: `${object.name} is placed indoors.`,
                            subject: objectSubject,
                            zone: info.zone,
                            floorId: floor.id
                        } : null)
                        continue
                    }

                    if (check.type === 'facing-avoid' || check.type === 'facing-prefer') {
                        const direction = check.vector === 'front' ? info.front : info.back
                        const violated = check.type === 'facing-avoid' ? check.directions.includes(direction) : !check.directions.includes(direction)

                        record(rule, object.id, violated ? {
                            message: check.type === 'facing-prefer'
                                ? `${facingPhrase(object, asset, check.vector, direction)} Preferred: ${listZones(check.directions)}.`
                                : facingPhrase(object, asset, check.vector, direction),
                            subject: objectSubject,
                            zone: info.zone,
                            direction,
                            floorId: floor.id
                        } : null)
                        continue
                    }

                    const violated = zoneViolates(check, info.zone)
                    if (violated === null) continue

                    const message = check.type === 'zone-prefer'
                        ? `${object.name} is in the ${zoneLabel(info.zone)}; this rule set prefers the ${listZones(check.zones)}.`
                        : `${object.name} is in the ${zoneLabel(info.zone)}.`

                    record(rule, object.id, violated ? { message, subject: objectSubject, zone: info.zone, floorId: floor.id } : null)
                }
            }

            continue
        }

        if (subject.kind === 'entrance') {
            if (!entrances.length) {
                if (!entranceNoticeAdded) {
                    notices.push('No door is marked as the main entrance, so entrance rules were not evaluated. Select a door and turn on "Main entrance".')
                    entranceNoticeAdded = true
                }
                continue
            }

            for (const entrance of entrances) {
                const violated = zoneViolates(check, entrance.zone)
                if (violated === null) continue

                const pada = entrance.pada ? ` (pada ${entrance.pada.side}${entrance.pada.index}, ${entrance.pada.name})` : ''
                const message = check.type === 'zone-prefer'
                    ? `The main entrance is in the ${zoneLabel(entrance.zone)}${pada}; this rule set prefers the ${listZones(check.zones)}.`
                    : `The main entrance is in the ${zoneLabel(entrance.zone)}${pada}.`

                record(rule, entrance.openingId, violated ? {
                    message,
                    subject: { kind: 'opening', id: entrance.openingId, name: 'Main entrance' },
                    zone: entrance.zone,
                    floorId: entrance.floorId
                } : null)
            }

            continue
        }

        if (subject.kind === 'footprint' && check.type === 'corner-cut') {
            const groundFloor = [...floorData].filter(entry => cuts[entry.floor.id]).sort((a, b) => Math.abs(a.floor.level) - Math.abs(b.floor.level))[0]
            if (!groundFloor) continue

            const missing = cuts[groundFloor.floor.id][check.corner]
            const subjectId = `${groundFloor.floor.id}-footprint`

            record(rule, subjectId, missing > check.maxMissing ? {
                message: `About ${Math.round(missing * 100)}% of the ${ZONE_INFO[check.corner].label} corner is missing from the ${groundFloor.floor.name.toLowerCase()} footprint.`,
                subject: { kind: 'building', id: subjectId, name: 'Building footprint' },
                zone: check.corner,
                floorId: groundFloor.floor.id
            } : null)

            continue
        }

        if (subject.kind === 'object-guidance') {
            for (const { floor } of floorData) {
                for (const object of floor.objects) {
                    if (object.hidden) continue

                    const asset = getAsset(object.assetId)
                    const vastu = asset?.vastu
                    if (!asset || !vastu || (!vastu.preferred?.length && !vastu.avoid?.length)) continue
                    if (asset.tags.some(tag => coveredTags.has(tag))) continue

                    const info = objects[object.id]
                    if (!info) continue

                    const scope = vastu.scope ?? (asset.mount === 'wall' ? 'wall' : 'building')
                    const measured: ZoneId = scope === 'wall' ? info.back : scope === 'room' ? info.roomZone ?? info.zone : info.zone
                    const avoidHit = vastu.avoid?.includes(measured as Direction8) ?? false
                    const preferMiss = vastu.preferred?.length ? !vastu.preferred.includes(measured as Direction8) : false

                    const where = scope === 'wall'
                        ? `hangs on the ${zoneLabel(measured)} wall`
                        : scope === 'room'
                            ? `is in the ${zoneLabel(measured)} of ${info.roomId ? 'its room' : 'the home'}`
                            : `is in the ${zoneLabel(measured)}`

                    const violation = avoidHit || preferMiss
                        ? {
                            message: `${object.name} ${where}. Guidance: ${vastu.guidance}`,
                            subject: { kind: 'object' as const, id: object.id, name: object.name },
                            zone: info.zone,
                            floorId: floor.id,
                            severity: (avoidHit ? 'moderate' : 'minor') as Severity
                        }
                        : null

                    record(rule, object.id, violation)
                }
            }
        }
    }

    const counts: Record<Severity, number> = { major: 0, moderate: 0, minor: 0 }
    for (const finding of findings) counts[finding.severity]++

    const severityOrder: Record<Severity, number> = { major: 0, moderate: 1, minor: 2 }
    findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])

    const analysis: Analysis = {
        ruleSetId: project.vastu.ruleSetId,
        ruleSetName: RULE_SET_NAME,
        ruleSetVersion: RULE_SET_VERSION,
        findings,
        passed: passedChecks.length,
        applicable,
        passedChecks,
        rooms,
        objects,
        entrances,
        cuts,
        notices: Array.from(new Set(notices)),
        counts,
        frames
    }

    cache.set(project, analysis)

    return analysis
}

export const analysisSnapshot = (analysis: Analysis): AnalysisSnapshot => ({
    at: nowIso(),
    ruleSetId: analysis.ruleSetId,
    ruleSetVersion: analysis.ruleSetVersion,
    applicable: analysis.applicable,
    passed: analysis.passed,
    findings: analysis.findings.map(finding => ({ id: finding.id, ruleId: finding.ruleId, severity: finding.severity }))
})

export interface FindingDiff {
    resolved: string[]
    remaining: string[]
    introduced: string[]
}

export const diffFindings = (initialIds: string[], current: Finding[]): FindingDiff => {
    const initial = new Set(initialIds)
    const now = new Set(current.map(finding => finding.id))

    return {
        resolved: initialIds.filter(id => !now.has(id)),
        remaining: initialIds.filter(id => now.has(id)),
        introduced: current.filter(finding => !initial.has(finding.id)).map(finding => finding.id)
    }
}

export const complianceShare = (analysis: Pick<Analysis, 'passed' | 'applicable'>): number => analysis.applicable ? analysis.passed / analysis.applicable : 1
