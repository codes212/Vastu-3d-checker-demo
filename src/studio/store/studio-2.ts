import type { Draft } from 'immer'
import type {
    Floor,
    OpeningStyle,
    Project,
    RoomType,
    SelectionItem,
    Vec2,
    WallKind,
    ZoneId
} from '@/studio/model/types'

import { create } from 'zustand'
import { produce } from 'immer'
import { createProject, nowIso } from '@/studio/model/factory'
import { defaultGridSize } from '@/studio/model/units'

export type ViewMode = '2d' | '3d' | 'split'

export type Tool =
    | 'select'
    | 'pan'
    | 'wall'
    | 'room'
    | 'polygon'
    | 'tag'
    | 'door'
    | 'window'
    | 'opening'
    | 'measure'
    | 'calibrate'
    | 'plot'

export type TransformMode = 'move' | 'rotate' | 'resize'

export type RenderQuality = 'draft' | 'standard' | 'realistic'

export type WallDisplay = 'full' | 'cutaway' | 'low'

export type FloorDisplay = 'all' | 'active' | 'below'

export type CameraPreset = 'iso' | 'top' | 'north' | 'east' | 'south' | 'west' | 'fit' | 'focus'

export type PanelId = 'projects' | 'structure' | 'library' | 'remedies' | 'materials' | 'vastu' | 'simulator' | 'layers'

export type InspectorTab = 'properties' | 'analysis'

export interface ToolOptions {
    wallKind: WallKind
    roomType: RoomType
    doorStyle: OpeningStyle
    doorWidth: number
    windowStyle: OpeningStyle
    windowWidth: number
    windowHeight: number
    windowSill: number
    openingWidth: number
    keepMeasure: boolean
}

export interface Layers {
    grid: boolean
    underlay: boolean
    dimensions: boolean
    roomLabels: boolean
    objects: boolean
    zones: boolean
    mandala: boolean
    devatas: boolean
    compass: boolean
    setbacks: boolean
    ghostFloor: boolean
    brahmasthan: boolean
    wallLengths: boolean
}

export interface Highlight {
    roomIds: string[]
    objectIds: string[]
    openingIds: string[]
    zone: ZoneId | null
    floorId: string | null
}

export type DialogState =
    | { type: 'welcome' }
    | { type: 'new-project' }
    | { type: 'upload' }
    | { type: 'generator', preset?: string }
    | { type: 'export' }
    | { type: 'versions' }
    | { type: 'rules' }
    | { type: 'shortcuts' }
    | { type: 'autofurnish' }
    | { type: 'remedies' }
    | { type: 'calibrate', a: Vec2, b: Vec2 }
    | { type: 'detect-walls' }
    | { type: 'about' }

export interface ComparisonState {
    baseline: Project
    label: string
    showing: 'after' | 'before'
    source: 'remedy' | 'simulation' | 'version'
}

export interface SimulationState {
    mode: string
    difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert'
    template: string
    seed: number
    startedAt: string
    baseline: Project
    initialFindingIds: string[]
    moves: number
    maxMoves: number | null
    hintsUsed: number
    revealed: string[]
    marked: SelectionItem[]
    submitted: boolean
    completed: boolean
    quiz: QuizState | null
    remedyTarget: string | null
    requiredRooms: RoomType[] | null
}

export interface QuizQuestion {
    id: string
    prompt: string
    options: string[]
    answer: string
    zone?: ZoneId
    point?: Vec2
    padIndex?: number
    explanation: string
}

export interface QuizState {
    questions: QuizQuestion[]
    index: number
    answers: Array<{ id: string, chosen: string, correct: boolean }>
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const HISTORY_LIMIT = 200

export interface StudioState {
    project: Project
    past: Project[]
    future: Project[]
    txBase: Project | null
    revision: number
    savedRevision: number
    saveState: SaveState
    saveError: string | null
    activeFloorId: string
    selection: SelectionItem[]
    hover: SelectionItem | null
    highlight: Highlight | null
    tool: Tool
    transformMode: TransformMode
    toolOptions: ToolOptions
    viewMode: ViewMode
    panel: PanelId | null
    inspectorOpen: boolean
    inspectorTab: InspectorTab
    layers: Layers
    gridSize: number
    snap: boolean
    angleSnap: boolean
    renderQuality: RenderQuality
    wallDisplay: WallDisplay
    floorDisplay: FloorDisplay
    exploded: boolean
    cameraRequest: { preset: CameraPreset, nonce: number, instant?: boolean } | null
    view2dRequest: { type: 'fit' | 'zoom-in' | 'zoom-out' | 'actual' | 'focus', nonce: number, target?: Vec2 } | null
    sun: { hour: number, dayOfYear: number }
    section: { enabled: boolean, axis: 'x' | 'z', position: number }
    dialog: DialogState | null
    simulation: SimulationState | null
    comparison: ComparisonState | null
    pointerWorld: Vec2 | null
    zoom2d: number
    toast: { id: number, message: string, tone: 'info' | 'success' | 'warning' | 'error' } | null
    dragAssetId: string | null
    autosave: boolean
    walk: boolean

    setProject: (project: Project, options?: { keepHistory?: boolean, markSaved?: boolean }) => void
    commit: (recipe: (draft: Draft<Project>) => void) => void
    commitFloor: (recipe: (floor: Draft<Floor>, project: Draft<Project>) => void, floorId?: string) => void
    beginTransaction: () => void
    live: (recipe: (draft: Draft<Project>) => void) => void
    liveFloor: (recipe: (floor: Draft<Floor>, project: Draft<Project>) => void, floorId?: string) => void
    endTransaction: () => void
    cancelTransaction: () => void
    undo: () => void
    redo: () => void

    setActiveFloor: (floorId: string) => void
    select: (items: SelectionItem[], additive?: boolean) => void
    clearSelection: () => void
    setHover: (item: SelectionItem | null) => void
    setHighlight: (highlight: Highlight | null) => void
    setTool: (tool: Tool) => void
    setTransformMode: (mode: TransformMode) => void
    setToolOptions: (patch: Partial<ToolOptions>) => void
    setViewMode: (mode: ViewMode) => void
    setPanel: (panel: PanelId | null) => void
    togglePanel: (panel: PanelId) => void
    setInspector: (open: boolean, tab?: InspectorTab) => void
    setLayers: (patch: Partial<Layers>) => void
    setGrid: (patch: { gridSize?: number, snap?: boolean, angleSnap?: boolean }) => void
    setRenderQuality: (quality: RenderQuality) => void
    setWallDisplay: (display: WallDisplay) => void
    setFloorDisplay: (display: FloorDisplay) => void
    setExploded: (exploded: boolean) => void
    requestCamera: (preset: CameraPreset, instant?: boolean) => void
    requestView2d: (type: 'fit' | 'zoom-in' | 'zoom-out' | 'actual' | 'focus', target?: Vec2) => void
    setSun: (patch: Partial<StudioState['sun']>) => void
    setSection: (patch: Partial<StudioState['section']>) => void
    openDialog: (dialog: DialogState) => void
    closeDialog: () => void
    setSimulation: (simulation: SimulationState | null) => void
    updateSimulation: (recipe: (draft: Draft<SimulationState>) => void) => void
    setComparison: (comparison: ComparisonState | null) => void
    setPointerWorld: (point: Vec2 | null) => void
    setZoom2d: (zoom: number) => void
    notify: (message: string, tone?: 'info' | 'success' | 'warning' | 'error') => void
    dismissToast: () => void
    setSaveState: (state: SaveState, error?: string | null) => void
    markSaved: (revision: number, id?: string) => void
    setDragAsset: (assetId: string | null) => void
    setAutosave: (autosave: boolean) => void
    setWalk: (walk: boolean) => void
}

const initialProject = createProject({ name: 'Untitled design', scratch: true })

const entityExists = (floor: Floor | undefined, item: SelectionItem): boolean => {
    if (!floor) return false
    if (item.kind === 'wall') return floor.walls.some(wall => wall.id === item.id)
    if (item.kind === 'opening') return floor.openings.some(opening => opening.id === item.id)
    if (item.kind === 'room') return floor.rooms.some(room => room.id === item.id)
    if (item.kind === 'object') return floor.objects.some(object => object.id === item.id)
    return floor.dimensions.some(dimension => dimension.id === item.id)
}

const pruneSelection = (project: Project, floorId: string, selection: SelectionItem[]): SelectionItem[] => {
    const floor = project.floors.find(entry => entry.id === floorId)
    return selection.filter(item => entityExists(floor, item))
}

const ensureFloor = (project: Project, floorId: string): string => project.floors.some(floor => floor.id === floorId) ? floorId : project.floors[0]?.id ?? ''

let toastCounter = 0

export const useStudio = create<StudioState>()((set, get) => ({
    project: initialProject,
    past: [],
    future: [],
    txBase: null,
    revision: 0,
    savedRevision: 0,
    saveState: 'idle',
    saveError: null,
    activeFloorId: initialProject.floors[0].id,
    selection: [],
    hover: null,
    highlight: null,
    tool: 'select',
    transformMode: 'move',
    toolOptions: {
        wallKind: 'exterior',
        roomType: 'bedroom',
        doorStyle: 'single',
        doorWidth: 900,
        windowStyle: 'casement',
        windowWidth: 1200,
        windowHeight: 1200,
        windowSill: 900,
        openingWidth: 1200,
        keepMeasure: false
    },
    viewMode: 'split',
    panel: 'structure',
    inspectorOpen: true,
    inspectorTab: 'properties',
    layers: {
        grid: true,
        underlay: true,
        dimensions: true,
        roomLabels: true,
        objects: true,
        zones: false,
        mandala: false,
        devatas: false,
        compass: true,
        setbacks: true,
        ghostFloor: true,
        brahmasthan: true,
        wallLengths: true
    },
    gridSize: defaultGridSize('ft-in'),
    snap: true,
    angleSnap: true,
    renderQuality: 'standard',
    wallDisplay: 'cutaway',
    floorDisplay: 'all',
    exploded: false,
    cameraRequest: null,
    view2dRequest: null,
    sun: { hour: 10, dayOfYear: 172 },
    section: { enabled: false, axis: 'x', position: 0.5 },
    dialog: null,
    simulation: null,
    comparison: null,
    pointerWorld: null,
    zoom2d: 0.05,
    toast: null,
    dragAssetId: null,
    autosave: true,
    walk: false,

    setProject: (project, options = {}) => {
        const state = get()
        const activeFloorId = ensureFloor(project, state.activeFloorId)

        set({
            project,
            past: options.keepHistory ? [...state.past, state.project].slice(-HISTORY_LIMIT) : [],
            future: [],
            txBase: null,
            revision: state.revision + 1,
            savedRevision: options.markSaved ? state.revision + 1 : state.savedRevision,
            activeFloorId,
            selection: [],
            hover: null,
            highlight: null,
            gridSize: project.units === state.project.units ? state.gridSize : defaultGridSize(project.units)
        })
    },

    commit: recipe => {
        const state = get()
        const previous = state.project
        const next = produce(previous, draft => {
            recipe(draft)
            draft.meta.updatedAt = nowIso()
        })

        if (next === previous) return

        set({
            project: next,
            past: [...state.past, previous].slice(-HISTORY_LIMIT),
            future: [],
            revision: state.revision + 1,
            selection: pruneSelection(next, state.activeFloorId, state.selection),
            simulation: state.simulation && !state.simulation.completed && !state.simulation.quiz
                ? { ...state.simulation, moves: state.simulation.moves + 1 }
                : state.simulation
        })
    },

    commitFloor: (recipe, floorId) => {
        const target = floorId ?? get().activeFloorId

        get().commit(draft => {
            const floor = draft.floors.find(entry => entry.id === target)
            if (floor) recipe(floor, draft)
        })
    },

    beginTransaction: () => {
        const state = get()
        if (state.txBase) return
        set({ txBase: state.project })
    },

    live: recipe => {
        const state = get()
        const next = produce(state.project, recipe)
        if (next === state.project) return
        set({ project: next, revision: state.revision + 1 })
    },

    liveFloor: (recipe, floorId) => {
        const target = floorId ?? get().activeFloorId

        get().live(draft => {
            const floor = draft.floors.find(entry => entry.id === target)
            if (floor) recipe(floor, draft)
        })
    },

    endTransaction: () => {
        const state = get()
        const base = state.txBase

        if (!base) return

        if (base === state.project) {
            set({ txBase: null })
            return
        }

        const stamped = produce(state.project, draft => {
            draft.meta.updatedAt = nowIso()
        })

        set({
            project: stamped,
            txBase: null,
            past: [...state.past, base].slice(-HISTORY_LIMIT),
            future: [],
            revision: state.revision + 1,
            selection: pruneSelection(stamped, state.activeFloorId, state.selection),
            simulation: state.simulation && !state.simulation.completed && !state.simulation.quiz
                ? { ...state.simulation, moves: state.simulation.moves + 1 }
                : state.simulation
        })
    },

    cancelTransaction: () => {
        const state = get()
        if (!state.txBase) return
        set({ project: state.txBase, txBase: null, revision: state.revision + 1 })
    },

    undo: () => {
        const state = get()
        if (state.txBase || !state.past.length) return

        const previous = state.past[state.past.length - 1]
        const activeFloorId = ensureFloor(previous, state.activeFloorId)

        set({
            project: previous,
            past: state.past.slice(0, -1),
            future: [state.project, ...state.future].slice(0, HISTORY_LIMIT),
            revision: state.revision + 1,
            activeFloorId,
            selection: pruneSelection(previous, activeFloorId, state.selection)
        })
    },

    redo: () => {
        const state = get()
        if (state.txBase || !state.future.length) return

        const next = state.future[0]
        const activeFloorId = ensureFloor(next, state.activeFloorId)

        set({
            project: next,
            past: [...state.past, state.project].slice(-HISTORY_LIMIT),
            future: state.future.slice(1),
            revision: state.revision + 1,
            activeFloorId,
            selection: pruneSelection(next, activeFloorId, state.selection)
        })
    },

    setActiveFloor: floorId => set({ activeFloorId: floorId, selection: [], hover: null }),

    select: (items, additive = false) => {
        if (!additive) {
            set({ selection: items })
            return
        }

        const current = get().selection
        const next = [...current]

        for (const item of items) {
            const index = next.findIndex(entry => entry.kind === item.kind && entry.id === item.id)
            if (index >= 0) next.splice(index, 1)
            else next.push(item)
        }

        set({ selection: next })
    },

    clearSelection: () => set({ selection: [] }),
    setHover: item => set({ hover: item }),
    setHighlight: highlight => set({ highlight }),
    setTool: tool => set({ tool, hover: null }),
    setTransformMode: mode => set({ transformMode: mode }),
    setToolOptions: patch => set({ toolOptions: { ...get().toolOptions, ...patch } }),
    setViewMode: mode => set({ viewMode: mode }),
    setPanel: panel => set({ panel }),
    togglePanel: panel => set({ panel: get().panel === panel ? null : panel }),
    setInspector: (open, tab) => set({ inspectorOpen: open, inspectorTab: tab ?? get().inspectorTab }),
    setLayers: patch => set({ layers: { ...get().layers, ...patch } }),
    setGrid: patch => set({
        gridSize: patch.gridSize ?? get().gridSize,
        snap: patch.snap ?? get().snap,
        angleSnap: patch.angleSnap ?? get().angleSnap
    }),
    setRenderQuality: quality => set({ renderQuality: quality }),
    setWallDisplay: display => set({ wallDisplay: display }),
    setFloorDisplay: display => set({ floorDisplay: display }),
    setExploded: exploded => set({ exploded }),
    requestCamera: (preset, instant = false) => set({ cameraRequest: { preset, nonce: Date.now() + Math.random(), instant } }),
    requestView2d: (type, target) => set({ view2dRequest: { type, nonce: Date.now() + Math.random(), target } }),
    setSun: patch => set({ sun: { ...get().sun, ...patch } }),
    setSection: patch => set({ section: { ...get().section, ...patch } }),
    openDialog: dialog => set({ dialog }),
    closeDialog: () => set({ dialog: null }),
    setSimulation: simulation => set({ simulation }),
    updateSimulation: recipe => {
        const current = get().simulation
        if (!current) return
        set({ simulation: produce(current, recipe) })
    },
    setComparison: comparison => set({ comparison }),
    setPointerWorld: point => set({ pointerWorld: point }),
    setZoom2d: zoom => set({ zoom2d: zoom }),
    notify: (message, tone = 'info') => {
        toastCounter += 1
        set({ toast: { id: toastCounter, message, tone } })
    },
    dismissToast: () => set({ toast: null }),
    setSaveState: (state, error = null) => set({ saveState: state, saveError: error }),
    markSaved: (revision, id) => {
        const state = get()

        if (id && state.project.id !== id) {
            const project = produce(state.project, draft => {
                draft.id = id
                draft.meta.scratch = false
            })

            set({ project, savedRevision: revision, saveState: 'saved', saveError: null })
            return
        }

        set({ savedRevision: revision, saveState: 'saved', saveError: null })
    },
    setDragAsset: assetId => set({ dragAssetId: assetId }),
    setAutosave: autosave => set({ autosave }),
    setWalk: walk => set({ walk })
}))

export const getActiveFloor = (state: Pick<StudioState, 'project' | 'activeFloorId'>): Floor => state.project.floors.find(floor => floor.id === state.activeFloorId) ?? state.project.floors[0]

export const useActiveFloor = (): Floor => useStudio(state => getActiveFloor(state))

export const isSelected = (selection: SelectionItem[], kind: SelectionItem['kind'], id: string): boolean => selection.some(item => item.kind === kind && item.id === id)
