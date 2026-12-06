import type {
    Project,
    RoomType,
    SelectionItem,
    Vec2,
    ZoneId
} from '@/studio/model/types'
import type { Analysis, Finding } from '@/studio/vastu/engine'
import type { QuizQuestion, SimulationState } from '@/studio/store/studio'
import type { Rng } from '@/studio/sim/rng'

import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { DIRECTIONS_8, ZONE_INFO } from '@/studio/vastu/directions'
import { getFrame } from '@/studio/vastu/frame'
import { mandalaCells } from '@/studio/vastu/mandala'
import { getRule } from '@/studio/vastu/rules'
import { diffFindings } from '@/studio/vastu/engine'
import { pick, shuffle } from '@/studio/sim/rng'

export type ChallengeMode =
    | 'correct-house'
    | 'find-doshas'
    | 'place-remedy'
    | 'wrong-object'
    | 'room-allocation'
    | 'direction'
    | 'mandala'
    | 'minimal'
    | 'restoration'
    | 'create-layout'

export interface ChallengeInfo {
    id: ChallengeMode
    title: string
    goal: string
    instructions: string
    usesQuiz?: boolean
    usesMarks?: boolean
}

export const CHALLENGES: ChallengeInfo[] = [
    { id: 'correct-house', title: 'Correct the House', goal: 'Resolve every dosha in the generated home.', instructions: 'Move rooms, swap room functions, move doors, rotate beds, relocate objects or add remedies. The analysis updates after every change.' },
    { id: 'find-doshas', title: 'Find All Doshas', goal: 'Mark every room, door and object that breaks a rule.', instructions: 'Click rooms, doors and objects on the plan or in 3D to mark them, then submit your answer.', usesMarks: true },
    { id: 'place-remedy', title: 'Place the Right Remedy', goal: 'The architecture cannot change: place a remedy the rule set suggests for this dosha, in the right zone.', instructions: 'Drag a remedy from the Vastu objects library into the zone named in the brief. Remedies do not remove an architectural defect; this exercise follows the selected school.' },
    { id: 'wrong-object', title: 'Identify the Wrong Object', goal: 'Find the objects placed against the rule set.', instructions: 'Click the objects you think are misplaced, then submit.', usesMarks: true },
    { id: 'room-allocation', title: 'Room Allocation Challenge', goal: 'Assign each unnamed room a function so the layout follows the rule set.', instructions: 'Select each room and choose its type in the inspector. Every required room must be used once.' },
    { id: 'direction', title: 'Direction Recognition', goal: 'Read the compass on rotated plans.', instructions: 'The highlighted room or zone is shown on the plan. Pick its direction.', usesQuiz: true },
    { id: 'mandala', title: 'Vastu Purusha Mandala Challenge', goal: 'Name the devatas of the 81-pada mandala.', instructions: 'The highlighted pada is shown on the plan. Pick the devata that governs it.', usesQuiz: true },
    { id: 'minimal', title: 'Minimal Modification Challenge', goal: 'Correct the house using as few changes as possible.', instructions: 'Every committed edit counts as one move. Plan before you act.' },
    { id: 'restoration', title: 'Before and After Restoration', goal: 'Restore a damaged layout and compare it with the starting state.', instructions: 'Correct the layout, then toggle Before and After to compare both states in 2D and 3D.' },
    { id: 'create-layout', title: 'Create a Vastu-Compliant Layout', goal: 'Draw a complete home on an empty plot that passes the rule set.', instructions: 'Draw rooms with the room tool and set their types. All required rooms must exist and enclose real space.' }
]

export const getChallenge = (mode: string): ChallengeInfo => CHALLENGES.find(entry => entry.id === mode) ?? CHALLENGES[0]

export interface ChallengeStatus {
    complete: boolean
    score: number
    headline: string
    resolved: number
    remaining: number
    introduced: number
    total: number
    lines: string[]
}

const serious = (findings: Finding[]) => findings.filter(finding => finding.severity !== 'minor')

export const findingSubjectIds = (findings: Finding[]): string[] => Array.from(new Set(findings.map(finding => finding.subject.id)))

export const evaluateChallenge = (simulation: SimulationState, project: Project, analysis: Analysis): ChallengeStatus => {
    const mode = simulation.mode as ChallengeMode
    const initial = simulation.initialFindingIds
    const current = serious(analysis.findings)
    const diff = diffFindings(initial, current)

    if (mode === 'direction' || mode === 'mandala') {
        const quiz = simulation.quiz
        const answered = quiz?.answers.length ?? 0
        const correct = quiz?.answers.filter(answer => answer.correct).length ?? 0
        const total = quiz?.questions.length ?? 0
        const complete = answered >= total && total > 0

        return {
            complete,
            score: total ? Math.round((correct / total) * 100) : 0,
            headline: complete ? `${correct} of ${total} correct` : `Question ${Math.min(answered + 1, total)} of ${total}`,
            resolved: correct,
            remaining: total - answered,
            introduced: answered - correct,
            total,
            lines: []
        }
    }

    if (mode === 'find-doshas' || mode === 'wrong-object') {
        const baselineAnalysis = analysis
        const target = mode === 'wrong-object'
            ? findingSubjectIds(baselineAnalysis.findings.filter(finding => finding.subject.kind === 'object' && initial.includes(finding.id)))
            : findingSubjectIds(baselineAnalysis.findings.filter(finding => initial.includes(finding.id)))
        const marked = simulation.marked.map(item => item.id)
        const found = target.filter(id => marked.includes(id))
        const falsePositives = marked.filter(id => !target.includes(id))
        const score = target.length ? Math.max(0, Math.round(((found.length - falsePositives.length * 0.5) / target.length) * 100)) : 100

        return {
            complete: simulation.submitted,
            score: simulation.submitted ? score : 0,
            headline: simulation.submitted ? `Found ${found.length} of ${target.length}` : `${marked.length} marked`,
            resolved: found.length,
            remaining: target.length - found.length,
            introduced: falsePositives.length,
            total: target.length,
            lines: simulation.submitted
                ? [`${found.length} correct, ${target.length - found.length} missed, ${falsePositives.length} marked but compliant.`]
                : []
        }
    }

    if (mode === 'place-remedy') {
        const rule = simulation.remedyTarget ? getRule(simulation.remedyTarget.split(':')[0]) : null
        const remedyAssets = rule?.remedies.filter(remedy => remedy.assetId).map(remedy => ({ assetId: remedy.assetId!, zones: remedy.zones ?? null })) ?? []
        const placed = project.floors.flatMap(floor => floor.objects.map(object => ({ object, info: analysis.objects[object.id] })))
        const correct = placed.find(entry => remedyAssets.some(remedy => remedy.assetId === entry.object.assetId && (!remedy.zones || (entry.info && remedy.zones.includes(entry.info.zone)))))

        return {
            complete: Boolean(correct),
            score: correct ? Math.max(40, 100 - simulation.hintsUsed * 15) : 0,
            headline: correct ? `${correct.object.name} placed` : 'No suitable remedy placed yet',
            resolved: correct ? 1 : 0,
            remaining: correct ? 0 : 1,
            introduced: 0,
            total: 1,
            lines: rule ? [`Suggested in this rule set: ${rule.remedies.map(remedy => remedy.assetId ? getAsset(remedy.assetId)?.name ?? remedy.assetId : null).filter(Boolean).join(', ') || 'see the rule details'}.`] : []
        }
    }

    if (mode === 'room-allocation') {
        const required = simulation.requiredRooms ?? []
        const types = project.floors.flatMap(floor => floor.rooms.map(room => room.type))
        const unassigned = types.filter(type => type === 'other').length
        const remainingTypes = [...required]
        for (const type of types) {
            const index = remainingTypes.indexOf(type)
            if (index >= 0) remainingTypes.splice(index, 1)
        }
        const placementFindings = current.filter(finding => getRule(finding.ruleId)?.subject.kind === 'room')
        const complete = unassigned === 0 && remainingTypes.length === 0 && placementFindings.length === 0

        return {
            complete,
            score: complete ? Math.max(50, 100 - simulation.hintsUsed * 10) : Math.round(((required.length - remainingTypes.length) / Math.max(1, required.length)) * 60),
            headline: complete ? 'Every room is placed correctly' : `${remainingTypes.length} room type${remainingTypes.length === 1 ? '' : 's'} still to assign`,
            resolved: required.length - remainingTypes.length,
            remaining: remainingTypes.length,
            introduced: placementFindings.length,
            total: required.length,
            lines: [
                remainingTypes.length ? `Still to assign: ${remainingTypes.map(type => getRoomTypeInfo(type).label).join(', ')}.` : 'All required rooms are assigned.',
                placementFindings.length ? `${placementFindings.length} placement issue${placementFindings.length === 1 ? '' : 's'} remain.` : 'No major or moderate placement issues.'
            ]
        }
    }

    if (mode === 'create-layout') {
        const required = simulation.requiredRooms ?? []
        const rooms = project.floors.flatMap(floor => {
            const geometry = getFloorGeometry(floor)
            return floor.rooms.filter(room => geometry.rooms.get(room.id)?.polygon).map(room => room.type)
        })
        const missing = [...required]
        for (const type of rooms) {
            const index = missing.indexOf(type)
            if (index >= 0) missing.splice(index, 1)
        }
        const majors = analysis.findings.filter(finding => finding.severity === 'major').length
        const compliance = analysis.applicable ? analysis.passed / analysis.applicable : 0
        const complete = missing.length === 0 && majors === 0 && compliance >= 0.85

        return {
            complete,
            score: missing.length ? Math.round((1 - missing.length / Math.max(1, required.length)) * 50) : Math.round(compliance * 100),
            headline: missing.length ? `${missing.length} required room${missing.length === 1 ? '' : 's'} missing` : `${Math.round(compliance * 100)}% of applicable checks pass`,
            resolved: required.length - missing.length,
            remaining: missing.length,
            introduced: majors,
            total: required.length,
            lines: [
                missing.length ? `Still needed: ${missing.map(type => getRoomTypeInfo(type).label).join(', ')}.` : 'All required rooms exist.',
                `${majors} major finding${majors === 1 ? '' : 's'}; the target is none, with at least 85% of checks passing.`
            ]
        }
    }

    const total = initial.length
    const complete = diff.remaining.length === 0 && diff.introduced.length === 0 && total > 0
    const overMoves = simulation.maxMoves !== null && simulation.moves > simulation.maxMoves
    const baseScore = total ? (diff.resolved.length / total) * 100 - diff.introduced.length * 10 : 100
    const movePenalty = mode === 'minimal' && simulation.maxMoves ? Math.max(0, simulation.moves - simulation.maxMoves) * 8 : 0
    const score = Math.max(0, Math.round(baseScore - simulation.hintsUsed * 5 - movePenalty))

    return {
        complete: complete && !(mode === 'minimal' && overMoves),
        score,
        headline: complete ? (mode === 'minimal' && overMoves ? `Corrected in ${simulation.moves} moves, over the limit of ${simulation.maxMoves}` : 'All doshas resolved') : `${diff.resolved.length} of ${total} resolved`,
        resolved: diff.resolved.length,
        remaining: diff.remaining.length,
        introduced: diff.introduced.length,
        total,
        lines: []
    }
}

export const hintFor = (simulation: SimulationState, analysis: Analysis): Finding | null => {
    const pending = serious(analysis.findings).filter(finding => simulation.initialFindingIds.includes(finding.id) && !simulation.revealed.includes(finding.id))
    return pending[0] ?? serious(analysis.findings).find(finding => !simulation.revealed.includes(finding.id)) ?? null
}

export const hintText = (finding: Finding): string => {
    const rule = getRule(finding.ruleId)
    const where = finding.zone ? ` (${finding.zone === 'C' ? 'Brahmasthan' : ZONE_INFO[finding.zone].label})` : ''
    return `${finding.message}${where} ${rule ? rule.explanation : ''} ${rule?.corrections[0] ? `Try: ${rule.corrections[0]}` : ''}`.trim()
}

const toPoint = (polygon: Vec2[]): Vec2 => ({ x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length, y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length })

export const buildDirectionQuiz = (project: Project, analysis: Analysis, rng: Rng, count = 6): QuizQuestion[] => {
    const floor = project.floors[0]
    const geometry = getFloorGeometry(floor)
    const questions: QuizQuestion[] = []
    const rooms = shuffle(rng, floor.rooms.filter(room => geometry.rooms.get(room.id)?.polygon && analysis.rooms[room.id]?.zone))

    for (const room of rooms.slice(0, count)) {
        const zone = analysis.rooms[room.id].zone as ZoneId
        const answer = zone === 'C' ? 'Centre' : ZONE_INFO[zone].label
        const options = shuffle(rng, Array.from(new Set([answer, ...shuffle(rng, [...DIRECTIONS_8.map(direction => ZONE_INFO[direction].label), 'Centre']).filter(label => label !== answer).slice(0, 3)])))

        questions.push({
            id: room.id,
            prompt: `In which zone does "${room.name}" sit? The plan's North is the red arrow on the compass.`,
            options,
            answer,
            zone,
            point: toPoint(geometry.rooms.get(room.id)!.polygon!),
            explanation: `${room.name} is in the ${answer} by its centre point, using the ${project.vastu.zoneMethod === 'grid' ? '3 by 3 grid' : 'radial sector'} method from the ${project.vastu.reference === 'building' ? 'building' : 'plot'} centre.`
        })
    }

    return questions
}

export const buildMandalaQuiz = (project: Project, rng: Rng, count = 8): QuizQuestion[] => {
    const floor = project.floors[0]
    const frame = getFrame(project, floor)
    const cells = mandalaCells(frame, '81')
    const names = Array.from(new Set(cells.map(cell => cell.devata).filter((name): name is string => Boolean(name))))
    const candidates = shuffle(rng, cells.filter(cell => cell.group === 'outer' || (cell.row === 4 && cell.col === 4) || (cell.group === 'inner' && (cell.row === 1 || cell.row === 7 || cell.col === 1 || cell.col === 7))))
    const questions: QuizQuestion[] = []
    const used = new Set<string>()

    for (const cell of candidates) {
        if (questions.length >= count) break
        if (!cell.devata || used.has(cell.devata)) continue
        used.add(cell.devata)

        const options = shuffle(rng, [cell.devata, ...shuffle(rng, names.filter(name => name !== cell.devata)).slice(0, 3)])

        questions.push({
            id: `${cell.row}-${cell.col}`,
            prompt: cell.devata === 'Brahma' ? 'Which deity occupies the central padas of the mandala?' : 'Which devata governs the highlighted pada?',
            options,
            answer: cell.devata,
            point: cell.centre,
            padIndex: cell.row * 9 + cell.col,
            explanation: cell.group === 'outer'
                ? `${cell.devata} sits on the outer ring of the 81-pada (Paramashayika) mandala, row ${cell.row + 1}, column ${cell.col + 1} counted from the North-West corner.`
                : `${cell.devata} belongs to the inner padas around Brahma.`
        })
    }

    return questions
}

export const requiredRoomsFor = (project: Project): RoomType[] => project.floors.flatMap(floor => floor.rooms.map(room => room.type)).filter(type => type !== 'other')

export const remedyBrief = (finding: Finding | null): string => {
    if (!finding) return 'No dosha with a listed remedy was found in this scenario.'
    const rule = getRule(finding.ruleId)
    const remedies = rule?.remedies.filter(remedy => remedy.assetId) ?? []
    const zones = remedies.flatMap(remedy => remedy.zones ?? [])
    return `${finding.message} The walls cannot be changed in this exercise. Place one of the remedies listed for "${rule?.name ?? finding.ruleName}"${zones.length ? ` in the ${Array.from(new Set(zones)).map(zone => zone === 'C' ? 'Brahmasthan' : ZONE_INFO[zone].label).join(' or ')}` : ''}.`
}

export const pickRemedyTarget = (analysis: Analysis, rng: Rng): Finding | null => {
    const candidates = analysis.findings.filter(finding => (getRule(finding.ruleId)?.remedies ?? []).some(remedy => remedy.assetId))
    return candidates.length ? pick(rng, candidates) : null
}

export const markedLabel = (project: Project, item: SelectionItem): string => {
    for (const floor of project.floors) {
        if (item.kind === 'room') {
            const room = floor.rooms.find(entry => entry.id === item.id)
            if (room) return room.name
        }
        if (item.kind === 'object') {
            const object = floor.objects.find(entry => entry.id === item.id)
            if (object) return object.name
        }
        if (item.kind === 'opening') {
            const opening = floor.openings.find(entry => entry.id === item.id)
            if (opening) return opening.isMainEntrance ? 'Main entrance' : 'Door'
        }
    }
    return 'Item'
}
