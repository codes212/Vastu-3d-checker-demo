import type { PropertyType, Project, RoomType } from '@/studio/model/types'
import type { ChallengeMode } from '@/studio/sim/challenges'
import type { Difficulty, LayoutIntent } from '@/studio/sim/generator'
import type { FurnishStyle } from '@/studio/sim/autofurnish'

import { produce } from 'immer'
import { createProject, createWall, nowIso, rectPolygon, uid } from '@/studio/model/factory'
import { MM_PER_FOOT } from '@/studio/model/units'
import { startProject } from '@/studio/persistence/session'
import { useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import {
    buildDirectionQuiz,
    buildMandalaQuiz,
    evaluateChallenge,
    getChallenge,
    hintFor,
    hintText,
    pickRemedyTarget,
    remedyBrief,
    requiredRoomsFor
} from '@/studio/sim/challenges'
import { generateScenario } from '@/studio/sim/generator'
import { createRng, newSeed } from '@/studio/sim/rng'
import { TEMPLATES } from '@/studio/sim/templates'

export interface StartChallengeOptions {
    mode: ChallengeMode
    template: Exclude<PropertyType, 'custom'>
    difficulty: Difficulty
    seed?: number
}

export const generateLayout = (options: { template: Exclude<PropertyType, 'custom'>, intent: LayoutIntent, difficulty: Difficulty, seed?: number, furnish: boolean, style?: FurnishStyle, northAngle?: number | null, plotWidth?: number | null, plotDepth?: number | null, floors?: number | null }) => {
    const seed = options.seed ?? newSeed()
    const result = generateScenario({ ...options, seed })
    const project = produce(result.project, draft => {
        draft.meta.scratch = true
    })

    startProject(project)
    useStudio.getState().requestView2d('fit')
    useStudio.getState().requestCamera('iso')

    return result
}

const emptyPlot = (difficulty: Difficulty, seed: number): Project => {
    const rng = createRng(seed)
    const width = Math.round((34 + rng() * 8) * MM_PER_FOOT / 10) * 10
    const depth = Math.round((45 + rng() * 10) * MM_PER_FOOT / 10) * 10
    const north = difficulty === 'beginner' ? 0 : [0, 90, 180, 270][Math.floor(rng() * 4)]
    const project = createProject({ name: `Vastu layout challenge ${seed}`, plotWidth: width, plotDepth: depth, northAngle: north, propertyType: '2bhk', source: 'generated', scratch: true })
    const inset = { top: 1200, right: 1000, bottom: 3000, left: 1000 }
    const outline = rectPolygon(inset.left, inset.top, width - inset.left - inset.right, depth - inset.top - inset.bottom)

    project.site.setbacks = inset
    project.floors[0].walls = outline.map((point, index) => createWall(point, outline[(index + 1) % outline.length], 'exterior'))

    return project
}

export const startChallenge = (options: StartChallengeOptions): void => {
    const seed = options.seed ?? newSeed()
    const info = getChallenge(options.mode)
    const state = useStudio.getState()
    const rng = createRng(seed + 17)

    let project: Project
    let requiredRooms: RoomType[] | null = null

    if (options.mode === 'create-layout') {
        project = emptyPlot(options.difficulty, seed)
        requiredRooms = ['living', 'kitchen', 'master-bedroom', 'bedroom', 'toilet', 'toilet', 'puja', 'dining']
        if (options.difficulty === 'beginner') requiredRooms = ['living', 'kitchen', 'master-bedroom', 'toilet', 'puja']
    }
    else {
        const intent: LayoutIntent = options.mode === 'direction' || options.mode === 'mandala' ? 'vastu' : options.mode === 'place-remedy' ? 'doshas' : options.mode === 'wrong-object' ? 'challenge' : options.mode === 'room-allocation' ? 'vastu' : 'doshas'
        const difficulty = options.mode === 'direction' && options.difficulty === 'beginner' ? 'intermediate' : options.difficulty
        project = generateScenario({ template: options.template, intent, difficulty, seed, furnish: true }).project
    }

    if (options.mode === 'room-allocation') {
        requiredRooms = requiredRoomsFor(project)
        project = produce(project, draft => {
            let index = 1
            for (const floor of draft.floors) {
                for (const room of floor.rooms) {
                    room.type = 'other'
                    room.name = `Room ${index++}`
                }
                floor.objects = []
            }
        })
    }

    project = produce(project, draft => {
        draft.name = `${info.title}: ${options.mode === 'create-layout' ? 'empty plot' : TEMPLATES[options.template].label}`
        draft.meta.scratch = true
        draft.meta.scenario = { seed, template: options.template, difficulty: options.difficulty, mode: options.mode, intendedDoshas: draft.meta.scenario?.intendedDoshas ?? 0 }
    })

    startProject(project)

    const analysis = analyseProject(project)
    const all = analysis.findings
    const seriousIds = all.filter(finding => finding.severity !== 'minor').map(finding => finding.id)
    const initialFindingIds = options.mode === 'find-doshas' || options.mode === 'wrong-object'
        ? all.filter(finding => options.mode === 'wrong-object' ? finding.subject.kind === 'object' : true).map(finding => finding.id)
        : seriousIds

    const remedyTarget = options.mode === 'place-remedy' ? pickRemedyTarget(analysis, rng) : null
    const quiz = options.mode === 'direction'
        ? { questions: buildDirectionQuiz(project, analysis, rng), index: 0, answers: [] }
        : options.mode === 'mandala'
            ? { questions: buildMandalaQuiz(project, rng), index: 0, answers: [] }
            : null

    useStudio.getState().setSimulation({
        mode: options.mode,
        difficulty: options.difficulty,
        template: options.template,
        seed,
        startedAt: nowIso(),
        baseline: project,
        initialFindingIds,
        moves: 0,
        maxMoves: options.mode === 'minimal' ? Math.max(3, seriousIds.length + 1) : null,
        hintsUsed: 0,
        revealed: [],
        marked: [],
        submitted: false,
        completed: false,
        quiz,
        remedyTarget: remedyTarget?.id ?? null,
        requiredRooms
    })

    if (options.mode === 'mandala') state.setLayers({ mandala: true, devatas: false, zones: false })
    else if (options.mode === 'direction') state.setLayers({ zones: false, mandala: false, compass: true })
    else state.setLayers({ zones: options.difficulty === 'beginner' })

    state.setPanel('simulator')
    state.setInspector(true, 'analysis')
    state.requestView2d('fit')
    state.requestCamera('iso')

    if (options.mode === 'place-remedy') state.notify(remedyBrief(remedyTarget), 'info')
}

export const giveHint = (): string | null => {
    const state = useStudio.getState()
    const simulation = state.simulation
    if (!simulation) return null

    const analysis = analyseProject(state.project)
    const finding = hintFor(simulation, analysis)

    if (!finding) {
        state.notify('No hints left: every remaining issue has already been revealed.', 'info')
        return null
    }

    state.updateSimulation(draft => {
        draft.hintsUsed += 1
        draft.revealed.push(finding.id)
    })

    state.setHighlight({
        roomIds: finding.subject.kind === 'room' ? [finding.subject.id] : [],
        objectIds: finding.subject.kind === 'object' ? [finding.subject.id] : [],
        openingIds: finding.subject.kind === 'opening' ? [finding.subject.id] : [],
        zone: finding.zone,
        floorId: finding.floorId
    })

    return hintText(finding)
}

export const submitMarks = (): void => {
    const state = useStudio.getState()
    if (!state.simulation) return
    state.updateSimulation(draft => {
        draft.submitted = true
        draft.completed = true
    })
    recordResult()
}

export const answerQuiz = (choice: string): void => {
    const state = useStudio.getState()
    const simulation = state.simulation
    const quiz = simulation?.quiz
    if (!simulation || !quiz) return

    const question = quiz.questions[quiz.index]
    if (!question || quiz.answers.some(answer => answer.id === question.id)) return

    state.updateSimulation(draft => {
        if (!draft.quiz) return
        draft.quiz.answers.push({ id: question.id, chosen: choice, correct: choice === question.answer })
    })
}

export const nextQuestion = (): void => {
    const state = useStudio.getState()
    const quiz = state.simulation?.quiz
    if (!quiz) return

    if (quiz.index + 1 >= quiz.questions.length) {
        state.updateSimulation(draft => {
            draft.completed = true
        })
        recordResult()
        return
    }

    state.updateSimulation(draft => {
        if (draft.quiz) draft.quiz.index += 1
    })
}

export const recordResult = (): void => {
    const state = useStudio.getState()
    const simulation = state.simulation
    if (!simulation) return

    const analysis = analyseProject(state.project)
    const status = evaluateChallenge(simulation, state.project, analysis)

    state.commit(draft => {
        draft.simulationHistory.push({
            id: uid('sim'),
            at: nowIso(),
            mode: simulation.mode,
            difficulty: simulation.difficulty,
            seed: simulation.seed,
            initialFindings: status.total,
            resolved: status.resolved,
            introduced: status.introduced,
            remaining: status.remaining,
            moves: simulation.moves,
            hintsUsed: simulation.hintsUsed,
            completed: status.complete
        })
    })
}

export const finishChallenge = (): void => {
    const state = useStudio.getState()
    const simulation = state.simulation
    if (!simulation) return

    if (!simulation.completed) {
        state.updateSimulation(draft => {
            draft.completed = true
        })
        recordResult()
    }

    if (simulation.mode === 'restoration' || simulation.mode === 'correct-house' || simulation.mode === 'minimal') {
        state.setComparison({ baseline: simulation.baseline, label: 'scenario as generated', showing: 'after', source: 'simulation' })
    }
}

export const exitChallenge = (): void => {
    const state = useStudio.getState()
    state.setSimulation(null)
    state.setComparison(null)
    state.setHighlight(null)
}

export const restartChallenge = (): void => {
    const simulation = useStudio.getState().simulation
    if (!simulation) return
    startChallenge({ mode: simulation.mode as ChallengeMode, template: simulation.template as Exclude<PropertyType, 'custom'>, difficulty: simulation.difficulty, seed: simulation.seed })
}
