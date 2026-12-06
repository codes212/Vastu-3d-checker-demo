import type {
    DragEvent as ReactDragEvent,
    MouseEvent as ReactMouseEvent,
    PointerEvent as ReactPointerEvent,
    ReactNode
} from 'react'
import type {
    Floor,
    Opening,
    PlacedObject,
    SelectionItem,
    Vec2,
    Wall
} from '@/studio/model/types'
import type { SnapGuide, SnapKind } from '@/studio/geometry/snapping'
import type { View2D } from '@/studio/editor2d/view'

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState
} from 'react'
import {
    Copy,
    EyeOff,
    Lock,
    Maximize2,
    Minus,
    Plus,
    RotateCw,
    Scissors,
    Trash2,
    Unlock
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAsset } from '@/studio/assets/catalog'
import { pointInObject, toObjectLocal } from '@/studio/geometry/collision'
import { findFaceAt } from '@/studio/geometry/rooms'
import { closestPointOnSegment, projectParam } from '@/studio/geometry/segment'
import { snapPoint, snapToGrid } from '@/studio/geometry/snapping'
import {
    add,
    cross,
    dist,
    dot,
    rotate,
    sub,
    toDeg
} from '@/studio/geometry/vec'
import {
    clampOpeningOffset,
    openingFits,
    splitWall,
    wallDirection,
    wallLength,
    wallNormal
} from '@/studio/geometry/walls'
import { createOpening, rectPolygon } from '@/studio/model/factory'
import { formatLength, parseDimensions, parseLength } from '@/studio/model/units'
import {
    actions,
    defaultsForOpening,
    moveWallBody,
    moveWallEndpoint,
    snapToWall
} from '@/studio/store/actions'
import { getActiveFloor, useActiveFloor, useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { Compass } from '@/studio/editor2d/Compass'
import { expandGroups, hitTest, itemsInRect } from '@/studio/editor2d/hit'
import { GridLayer } from '@/studio/editor2d/layers/GridLayer'
import {
    CANVAS_PAPER,
    DimensionsLayer,
    GhostFloor,
    ObjectsLayer,
    OpeningSymbol,
    PlotLayer,
    RoomsLayer,
    SELECTION,
    UnderlayLayer,
    WallsLayer
} from '@/studio/editor2d/layers/PlanLayers'
import { VastuLayer } from '@/studio/editor2d/layers/VastuLayer'
import {
    contentBounds,
    fitView,
    scaleRatio,
    screenToWorld,
    worldToScreen,
    zoomAround
} from '@/studio/editor2d/view'

interface OpeningGhost {
    wall: Wall
    opening: Opening
    valid: boolean
}

interface Preview {
    cursor: Vec2 | null
    snapKind: SnapKind
    guides: SnapGuide[]
    chain: Vec2[]
    rectStart: Vec2 | null
    rectPending: boolean
    measure: { a: Vec2, b: Vec2 | null, done: boolean } | null
    marquee: { a: Vec2, b: Vec2 } | null
    ghost: OpeningGhost | null
}

const EMPTY_PREVIEW: Preview = {
    cursor: null,
    snapKind: 'none',
    guides: [],
    chain: [],
    rectStart: null,
    rectPending: false,
    measure: null,
    marquee: null,
    ghost: null
}

type DragState =
    | { type: 'pan', startX: number, startY: number, origin: View2D }
    | { type: 'marquee', start: Vec2, startScreen: Vec2, additive: boolean, moved: boolean }
    | { type: 'move', start: Vec2, startScreen: Vec2, items: SelectionItem[], primary: SelectionItem, original: Floor, moved: boolean }
    | { type: 'rotate', objectId: string, original: Floor, startAngle: number, baseRotation: number, moved: boolean }
    | { type: 'resize', objectId: string, corner: { x: number, y: number }, original: Floor, moved: boolean }
    | { type: 'endpoint', wallId: string, end: 'a' | 'b', original: Floor, moved: boolean, startScreen: Vec2 }
    | { type: 'room-rect', start: Vec2, startScreen: Vec2, moved: boolean }

interface ContextMenuState {
    x: number
    y: number
    world: Vec2
    items: SelectionItem[]
}

const DRAWING_TOOLS = new Set(['wall', 'room', 'polygon', 'plot', 'measure', 'calibrate'])

const NO_IDS: string[] = []

const TOOL_HINTS: Record<string, string> = {
    select: 'Click to select, drag to move, drag empty space to box-select. Shift adds to the selection.',
    pan: 'Drag to pan the plan.',
    wall: 'Click to place wall points. Type a length and press Enter. Double-click, Enter or right-click to finish.',
    room: 'Drag a rectangle, or click two corners. Type dimensions such as 12x10 and press Enter.',
    polygon: 'Click the corners of the room. Click the first point or press Enter to close it.',
    tag: 'Click inside an area enclosed by walls to name it as a room.',
    door: 'Move over a wall and click to place a door. The side of the wall you point at sets the swing.',
    window: 'Move over a wall and click to place a window.',
    opening: 'Move over a wall and click to place an open passage.',
    measure: 'Click two points to measure the distance between them.',
    calibrate: 'Click the two ends of a known length on the uploaded plan.',
    plot: 'Click the corners of the plot boundary. Click the first point or press Enter to close it.'
}

const isTypingTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

const objectFromFloor = (floor: Floor, id: string): PlacedObject | undefined => floor.objects.find(object => object.id === id)

export const Canvas2D = ({ className }: { className?: string }): ReactNode => {
    const containerRef = useRef<HTMLDivElement>(null)
    const svgRef = useRef<SVGSVGElement>(null)
    const [size, setSize] = useState({ width: 0, height: 0 })
    const [view, setView] = useState<View2D>({ x: 0, y: 0, k: 0.05 })
    const viewRef = useRef(view)
    const [preview, setPreview] = useState<Preview>(EMPTY_PREVIEW)
    const previewRef = useRef(preview)
    const dragRef = useRef<DragState | null>(null)
    const spaceRef = useRef(false)
    const shiftRef = useRef(false)
    const altRef = useRef(false)
    const [typed, setTyped] = useState<string | null>(null)
    const typedRef = useRef<string | null>(null)
    const [menu, setMenu] = useState<ContextMenuState | null>(null)
    const pointerFrame = useRef<number | null>(null)
    const fittedKey = useRef<string>('')

    const project = useStudio(state => state.project)
    const floor = useActiveFloor()
    const tool = useStudio(state => state.tool)
    const transformMode = useStudio(state => state.transformMode)
    const selection = useStudio(state => state.selection)
    const hover = useStudio(state => state.hover)
    const highlight = useStudio(state => state.highlight)
    const layers = useStudio(state => state.layers)
    const gridSize = useStudio(state => state.gridSize)
    const snap = useStudio(state => state.snap)
    const angleSnap = useStudio(state => state.angleSnap)
    const toolOptions = useStudio(state => state.toolOptions)
    const view2dRequest = useStudio(state => state.view2dRequest)
    const simulation = useStudio(state => state.simulation)
    const comparison = useStudio(state => state.comparison)

    viewRef.current = view
    previewRef.current = preview
    typedRef.current = typed

    const displayProject = comparison?.showing === 'before' ? comparison.baseline : project
    const displayFloor = comparison?.showing === 'before'
        ? comparison.baseline.floors.find(entry => entry.id === floor.id) ?? comparison.baseline.floors[0]
        : floor

    const analysis = useMemo(() => (layers.zones || simulation) ? analyseProject(displayProject) : null, [displayProject, layers.zones, simulation])

    const zoneByRoom = useMemo(() => {
        if (!layers.zones || !analysis) return null
        const map: Record<string, ReturnType<typeof analyseProject>['rooms'][string]['zone']> = {}
        for (const room of displayFloor.rooms) map[room.id] = analysis.rooms[room.id]?.zone ?? null
        return map
    }, [analysis, displayFloor.rooms, layers.zones])

    const ghostFloor = useMemo(() => {
        if (!layers.ghostFloor) return null
        const below = [...displayProject.floors].filter(entry => entry.level < displayFloor.level).sort((a, b) => b.level - a.level)[0]
        return below ?? null
    }, [displayProject.floors, displayFloor.level, layers.ghostFloor])

    const highlightRooms = highlight && highlight.floorId === floor.id ? highlight.roomIds : NO_IDS
    const highlightOpenings = highlight && highlight.floorId === floor.id ? highlight.openingIds : NO_IDS
    const marked = simulation?.marked
    const objectHighlights = useMemo(() => {
        const base = highlight && highlight.floorId === floor.id ? highlight.objectIds : NO_IDS
        const extra = marked?.map(item => item.id) ?? NO_IDS
        return extra.length ? [...base, ...extra] : base
    }, [highlight, floor.id, marked])

    useEffect(() => {
        const element = containerRef.current
        if (!element) return

        const observer = new ResizeObserver(entries => {
            const rect = entries[0].contentRect
            setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
        })

        observer.observe(element)

        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        if (!size.width || !size.height) return

        const key = `${project.meta.createdAt}|${project.id ?? ''}|${floor.id}`
        if (fittedKey.current === key) return

        fittedKey.current = key
        setView(fitView(contentBounds(project, floor), size.width, size.height))
    }, [size.width, size.height, project, floor])

    useEffect(() => {
        if (!view2dRequest || !size.width) return

        const current = viewRef.current

        if (view2dRequest.type === 'fit') setView(fitView(contentBounds(getActiveFloorProject(), getActiveFloor(useStudio.getState())), size.width, size.height))
        if (view2dRequest.type === 'zoom-in') setView(zoomAround(current, size.width / 2, size.height / 2, 1.3))
        if (view2dRequest.type === 'zoom-out') setView(zoomAround(current, size.width / 2, size.height / 2, 1 / 1.3))
        if (view2dRequest.type === 'actual') setView(zoomAround(current, size.width / 2, size.height / 2, (96 / 25.4 / 100) / current.k))
        if (view2dRequest.type === 'focus' && view2dRequest.target) {
            const target = view2dRequest.target
            setView(previous => ({ ...previous, x: size.width / 2 - target.x * previous.k, y: size.height / 2 - target.y * previous.k }))
        }
    }, [view2dRequest, size.width, size.height])

    useEffect(() => {
        useStudio.getState().setZoom2d(view.k)
    }, [view.k])

    useEffect(() => {
        setPreview(EMPTY_PREVIEW)
        setTyped(null)
        dragRef.current = null
    }, [tool, floor.id])

    const tolerance = 7 / view.k

    const toWorld = useCallback((clientX: number, clientY: number): Vec2 => {
        const rect = svgRef.current?.getBoundingClientRect()
        if (!rect) return { x: 0, y: 0 }
        return screenToWorld(viewRef.current, clientX - rect.left, clientY - rect.top)
    }, [])

    const toScreen = useCallback((clientX: number, clientY: number): Vec2 => {
        const rect = svgRef.current?.getBoundingClientRect()
        if (!rect) return { x: 0, y: 0 }
        return { x: clientX - rect.left, y: clientY - rect.top }
    }, [])

    const snapWorld = useCallback((raw: Vec2, from: Vec2 | null, extra: Vec2[] = [], excludeWallIds: string[] = []) => {
        const state = useStudio.getState()
        const current = getActiveFloor(state)

        return snapPoint(raw, {
            grid: state.snap ? state.gridSize : null,
            walls: current.walls.filter(wall => !wall.hidden && !excludeWallIds.includes(wall.id)),
            points: [...state.project.site.plot, ...extra],
            tolerance: 9 / viewRef.current.k,
            from,
            angleSnap: state.angleSnap && !shiftRef.current,
            snapToGeometry: state.snap && !altRef.current
        })
    }, [])

    const finishChain = useCallback(() => {
        const state = useStudio.getState()
        const current = previewRef.current

        if (state.tool === 'polygon' && current.chain.length >= 3) {
            actions.addRoomFromPolygon(current.chain, state.toolOptions.roomType)
        }

        if (state.tool === 'plot' && current.chain.length >= 3) {
            actions.setPlot(current.chain)
            state.notify('Plot boundary updated.', 'success')
        }

        setPreview(previous => ({ ...previous, chain: [] }))
        setTyped(null)
    }, [])

    const createRoomRect = useCallback((a: Vec2, b: Vec2) => {
        const width = Math.abs(b.x - a.x)
        const height = Math.abs(b.y - a.y)

        if (width < 300 || height < 300) {
            useStudio.getState().notify('Rooms need to be at least 300 mm on each side.', 'warning')
            return
        }

        actions.addRoomFromPolygon(rectPolygon(Math.min(a.x, b.x), Math.min(a.y, b.y), width, height), useStudio.getState().toolOptions.roomType)
    }, [])

    const applyTyped = useCallback(() => {
        const state = useStudio.getState()
        const text = typedRef.current
        const current = previewRef.current

        if (!text) return false

        if (state.tool === 'room' && current.rectStart) {
            const dims = parseDimensions(text, state.project.units)
            if (!dims) {
                state.notify('Type dimensions as width x depth, for example 12x10 or 3.6m x 3m.', 'warning')
                return true
            }

            const cursor = current.cursor ?? add(current.rectStart, { x: 1, y: 1 })
            const sx = cursor.x >= current.rectStart.x ? 1 : -1
            const sy = cursor.y >= current.rectStart.y ? 1 : -1
            createRoomRect(current.rectStart, { x: current.rectStart.x + dims[0] * sx, y: current.rectStart.y + dims[1] * sy })
            setPreview(previous => ({ ...previous, rectStart: null, rectPending: false }))
            setTyped(null)
            return true
        }

        if ((state.tool === 'wall' || state.tool === 'polygon' || state.tool === 'plot') && current.chain.length) {
            const length = parseLength(text, state.project.units)
            const last = current.chain[current.chain.length - 1]
            const cursor = current.cursor

            if (!length || length <= 0 || !cursor || dist(cursor, last) < 1) {
                state.notify(`Move the pointer to set a direction, then type a length such as 12'6" or 3.8m.`, 'warning')
                return true
            }

            const direction = { x: (cursor.x - last.x) / dist(cursor, last), y: (cursor.y - last.y) / dist(cursor, last) }
            const next = { x: Math.round(last.x + direction.x * length), y: Math.round(last.y + direction.y * length) }

            if (state.tool === 'wall') actions.addWall(last, next)
            setPreview(previous => ({ ...previous, chain: [...previous.chain, next], cursor: next }))
            setTyped(null)
            return true
        }

        setTyped(null)
        return false
    }, [createRoomRect])

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            shiftRef.current = event.shiftKey
            altRef.current = event.altKey

            if (event.code === 'Space' && !isTypingTarget(event.target)) {
                spaceRef.current = true
            }

            if (isTypingTarget(event.target)) return

            const state = useStudio.getState()
            const current = previewRef.current
            const drawingActive = current.chain.length > 0 || current.rectStart !== null || (current.measure !== null && !current.measure.done)

            if (typedRef.current !== null) {
                if (event.key === 'Enter') {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    applyTyped()
                    return
                }
                if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    setTyped(null)
                    return
                }
                if (event.key === 'Backspace') {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    setTyped(previous => previous && previous.length > 1 ? previous.slice(0, -1) : null)
                    return
                }
                if (event.key.length === 1 && /[0-9.'"xX*ftinmc -]/.test(event.key) && !event.ctrlKey && !event.metaKey) {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    setTyped(previous => `${previous ?? ''}${event.key}`)
                    return
                }
            }

            if (drawingActive && (state.tool === 'wall' || state.tool === 'room' || state.tool === 'polygon' || state.tool === 'plot') && /^[0-9.]$/.test(event.key) && !event.ctrlKey && !event.metaKey) {
                event.preventDefault()
                event.stopImmediatePropagation()
                setTyped(event.key)
                return
            }

            if (event.key === 'Enter' && drawingActive) {
                event.preventDefault()
                event.stopImmediatePropagation()
                if (state.tool === 'wall') setPreview(previous => ({ ...previous, chain: [] }))
                else finishChain()
                return
            }

            if (event.key === 'Escape') {
                if (dragRef.current) {
                    event.stopImmediatePropagation()
                    state.cancelTransaction()
                    dragRef.current = null
                    setPreview(previous => ({ ...previous, marquee: null }))
                    return
                }

                if (drawingActive) {
                    event.stopImmediatePropagation()
                    setPreview(previous => ({ ...EMPTY_PREVIEW, cursor: previous.cursor }))
                    return
                }

                if (menu) {
                    event.stopImmediatePropagation()
                    setMenu(null)
                }
                return
            }

            if (event.key === 'Backspace' && current.chain.length && (state.tool === 'polygon' || state.tool === 'plot')) {
                event.preventDefault()
                event.stopImmediatePropagation()
                setPreview(previous => ({ ...previous, chain: previous.chain.slice(0, -1) }))
            }
        }

        const onKeyUp = (event: KeyboardEvent) => {
            shiftRef.current = event.shiftKey
            altRef.current = event.altKey
            if (event.code === 'Space') spaceRef.current = false
        }

        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('keyup', onKeyUp, true)

        return () => {
            window.removeEventListener('keydown', onKeyDown, true)
            window.removeEventListener('keyup', onKeyUp, true)
        }
    }, [applyTyped, finishChain, menu])

    useEffect(() => {
        const element = svgRef.current
        if (!element) return

        const onWheel = (event: WheelEvent) => {
            event.preventDefault()
            const rect = element.getBoundingClientRect()
            const sx = event.clientX - rect.left
            const sy = event.clientY - rect.top

            if (event.shiftKey && !event.ctrlKey) {
                setView(previous => ({ ...previous, x: previous.x - event.deltaY, y: previous.y - event.deltaX }))
                return
            }

            const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0018))
            setView(previous => zoomAround(previous, sx, sy, factor))
        }

        element.addEventListener('wheel', onWheel, { passive: false })

        return () => element.removeEventListener('wheel', onWheel)
    }, [])

    const updatePointer = (world: Vec2) => {
        if (pointerFrame.current !== null) return

        pointerFrame.current = window.requestAnimationFrame(() => {
            pointerFrame.current = null
            useStudio.getState().setPointerWorld(world)
        })
    }

    const handleHits = (world: Vec2, screen: Vec2): DragState | null => {
        const state = useStudio.getState()
        const current = getActiveFloor(state)
        const k = viewRef.current.k

        if (state.selection.length === 1 && state.selection[0].kind === 'object') {
            const object = objectFromFloor(current, state.selection[0].id)

            if (object && !object.locked) {
                const rotatePoint = add(object.position, rotate({ x: 0, y: -object.size.d / 2 - 30 / k }, object.rotation))
                const rotateScreen = worldToScreen(viewRef.current, rotatePoint)

                if (dist(rotateScreen, screen) <= 9) {
                    const angle = toDeg(Math.atan2(world.y - object.position.y, world.x - object.position.x))
                    return { type: 'rotate', objectId: object.id, original: current, startAngle: angle, baseRotation: object.rotation, moved: false }
                }

                for (const corner of [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }]) {
                    const point = add(object.position, rotate({ x: (corner.x * object.size.w) / 2, y: (corner.y * object.size.d) / 2 }, object.rotation))
                    if (dist(worldToScreen(viewRef.current, point), screen) <= 8) {
                        return { type: 'resize', objectId: object.id, corner, original: current, moved: false }
                    }
                }
            }
        }

        for (const item of state.selection) {
            if (item.kind !== 'wall') continue
            const wall = current.walls.find(entry => entry.id === item.id)
            if (!wall || wall.locked) continue

            for (const end of ['a', 'b'] as const) {
                if (dist(worldToScreen(viewRef.current, wall[end]), screen) <= 8) {
                    return { type: 'endpoint', wallId: wall.id, end, original: current, moved: false, startScreen: screen }
                }
            }
        }

        return null
    }

    const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (menu) setMenu(null)
        if (comparison?.showing === 'before') return

        const state = useStudio.getState()
        const world = toWorld(event.clientX, event.clientY)
        const screen = toScreen(event.clientX, event.clientY)
        shiftRef.current = event.shiftKey
        altRef.current = event.altKey

        if (event.button === 1 || (event.button === 0 && (spaceRef.current || state.tool === 'pan'))) {
            event.currentTarget.setPointerCapture(event.pointerId)
            dragRef.current = { type: 'pan', startX: event.clientX, startY: event.clientY, origin: viewRef.current }
            return
        }

        if (event.button !== 0) return

        event.currentTarget.setPointerCapture(event.pointerId)
        const current = getActiveFloor(state)

        if (state.tool === 'select') {
            const sim = state.simulation
            if (sim && !sim.submitted && (sim.mode === 'find-doshas' || sim.mode === 'wrong-object')) {
                const hit = hitTest(current, world, { tolerance, labelRadius: 22 / viewRef.current.k, objects: true, dimensions: false })
                if (hit && (hit.item.kind === 'room' || hit.item.kind === 'object' || hit.item.kind === 'opening')) {
                    const item = hit.item
                    state.updateSimulation(draft => {
                        const index = draft.marked.findIndex(entry => entry.kind === item.kind && entry.id === item.id)
                        if (index >= 0) draft.marked.splice(index, 1)
                        else draft.marked.push(item)
                    })
                }
                return
            }

            const handle = handleHits(world, screen)
            if (handle) {
                dragRef.current = handle
                return
            }

            const hit = hitTest(current, world, { tolerance, labelRadius: 22 / viewRef.current.k, objects: state.layers.objects, dimensions: state.layers.dimensions })

            if (!hit) {
                if (!event.shiftKey) state.clearSelection()
                dragRef.current = { type: 'marquee', start: world, startScreen: screen, additive: event.shiftKey, moved: false }
                return
            }

            if (hit.part === 'floor') {
                state.select([hit.item], event.shiftKey)
                dragRef.current = { type: 'marquee', start: world, startScreen: screen, additive: true, moved: false }
                return
            }

            const alreadySelected = state.selection.some(item => item.kind === hit.item.kind && item.id === hit.item.id)
            let items = state.selection

            if (event.shiftKey) {
                state.select(expandGroups(current, [hit.item]), true)
                items = useStudio.getState().selection
                if (alreadySelected) return
            }
            else if (!alreadySelected) {
                items = expandGroups(current, [hit.item])
                state.select(items)
            }

            dragRef.current = { type: 'move', start: world, startScreen: screen, items, primary: hit.item, original: current, moved: false }
            return
        }

        if (state.tool === 'wall') {
            const chain = previewRef.current.chain
            const last = chain.length ? chain[chain.length - 1] : null
            const snapped = snapWorld(world, last, chain).point

            if (!last) {
                setPreview(previous => ({ ...previous, chain: [snapped], cursor: snapped }))
                return
            }

            if (chain.length >= 2 && dist(snapped, chain[0]) < tolerance * 1.5) {
                actions.addWall(last, chain[0])
                setPreview(previous => ({ ...previous, chain: [] }))
                return
            }

            if (dist(snapped, last) < 20) return

            actions.addWall(last, snapped)
            setPreview(previous => ({ ...previous, chain: [...previous.chain, snapped] }))
            return
        }

        if (state.tool === 'room') {
            const snapped = snapWorld(world, null).point
            const current = previewRef.current

            if (current.rectPending && current.rectStart) {
                createRoomRect(current.rectStart, snapped)
                setPreview(previous => ({ ...previous, rectStart: null, rectPending: false }))
                return
            }

            dragRef.current = { type: 'room-rect', start: snapped, startScreen: screen, moved: false }
            setPreview(previous => ({ ...previous, rectStart: snapped, rectPending: false }))
            return
        }

        if (state.tool === 'polygon' || state.tool === 'plot') {
            const chain = previewRef.current.chain
            const last = chain.length ? chain[chain.length - 1] : null
            const snapped = snapWorld(world, last, chain).point

            if (chain.length >= 3 && dist(snapped, chain[0]) < tolerance * 1.5) {
                finishChain()
                return
            }

            if (last && dist(snapped, last) < 20) return

            setPreview(previous => ({ ...previous, chain: [...previous.chain, snapped] }))
            return
        }

        if (state.tool === 'tag') {
            const face = findFaceAt(current, world)

            if (!face) {
                state.notify('Click inside an area fully enclosed by walls.', 'warning')
                return
            }

            actions.addRoomTag(world, state.toolOptions.roomType)
            return
        }

        if (state.tool === 'door' || state.tool === 'window' || state.tool === 'opening') {
            const ghost = previewRef.current.ghost

            if (!ghost) {
                state.notify('Point at a wall to place it.', 'info')
                return
            }

            if (!ghost.valid) {
                state.notify('There is not enough free wall here.', 'warning')
                return
            }

            const { id: _ignored, ...rest } = ghost.opening
            actions.addOpening(ghost.wall.id, ghost.opening.kind, ghost.opening.offset, rest)
            return
        }

        if (state.tool === 'measure' || state.tool === 'calibrate') {
            const measure = previewRef.current.measure
            const snapped = snapWorld(world, measure && !measure.done ? measure.a : null).point

            if (!measure || measure.done) {
                setPreview(previous => ({ ...previous, measure: { a: snapped, b: null, done: false } }))
                return
            }

            if (state.tool === 'calibrate') {
                if (dist(measure.a, snapped) < 10) return
                state.openDialog({ type: 'calibrate', a: measure.a, b: snapped })
                setPreview(previous => ({ ...previous, measure: null }))
                return
            }

            const distance = dist(measure.a, snapped)
            if (state.toolOptions.keepMeasure && distance > 10) actions.addDimension(measure.a, snapped)
            state.notify(`Distance: ${formatLength(distance, state.project.units, { precise: true })}`, 'info')
            setPreview(previous => ({ ...previous, measure: { a: measure.a, b: snapped, done: true } }))
        }
    }

    const updateGhost = (world: Vec2) => {
        const state = useStudio.getState()
        const current = getActiveFloor(state)
        const kind = state.tool === 'door' ? 'door' : state.tool === 'window' ? 'window' : 'opening'
        let best: { wall: Wall, distance: number } | null = null

        for (const wall of current.walls) {
            if (wall.kind === 'separator' || wall.hidden) continue
            const distance = closestPointOnSegment(world, wall.a, wall.b).distance
            if (distance <= wall.thickness / 2 + 500 && (!best || distance < best.distance)) best = { wall, distance }
        }

        if (!best) {
            if (previewRef.current.ghost) setPreview(previous => ({ ...previous, ghost: null }))
            return
        }

        const wall = best.wall
        const defaults = defaultsForOpening(kind === 'opening' ? 'opening' : kind)
        const width = defaults.width ?? 900
        const rawOffset = projectParam(world, wall.a, wall.b) * wallLength(wall)
        const step = state.snap ? 50 : 1
        const offset = Math.round(clampOpeningOffset(wall, width, Math.round(rawOffset / step) * step))
        const side = cross(wallDirection(wall), sub(world, wall.a)) >= 0 ? 'A' : 'B'
        const hinge = rawOffset < offset ? 'start' : 'end'
        const opening = createOpening(wall.id, wall.kind === 'compound' && kind === 'door' ? 'gate' : kind, offset, { ...defaults, swing: side, hinge })
        const valid = openingFits(wall, current.openings, opening)

        setPreview(previous => ({ ...previous, ghost: { wall, opening, valid } }))
    }

    const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
        const world = toWorld(event.clientX, event.clientY)
        const screen = toScreen(event.clientX, event.clientY)
        const state = useStudio.getState()
        const drag = dragRef.current
        shiftRef.current = event.shiftKey
        altRef.current = event.altKey
        updatePointer(world)

        if (drag) {
            handleDrag(drag, world, screen, event.clientX, event.clientY)
            return
        }

        if (state.tool === 'select') {
            const current = getActiveFloor(state)
            const hit = hitTest(current, world, { tolerance, labelRadius: 22 / viewRef.current.k, objects: state.layers.objects, dimensions: state.layers.dimensions })
            const item = hit && hit.part !== 'floor' ? hit.item : hit?.item ?? null
            const previous = state.hover

            if ((item?.id ?? null) !== (previous?.id ?? null)) state.setHover(item)
            return
        }

        if (state.tool === 'door' || state.tool === 'window' || state.tool === 'opening') {
            updateGhost(world)
            return
        }

        if (DRAWING_TOOLS.has(state.tool)) {
            const current = previewRef.current
            const from = current.chain.length
                ? current.chain[current.chain.length - 1]
                : current.measure && !current.measure.done
                    ? current.measure.a
                    : null
            const result = snapWorld(world, from, current.chain)

            setPreview(previous => ({ ...previous, cursor: result.point, snapKind: result.kind, guides: result.guides }))
            return
        }

        if (state.tool === 'tag') setPreview(previous => ({ ...previous, cursor: world, snapKind: 'none', guides: [] }))
    }

    const handleDrag = (drag: DragState, world: Vec2, screen: Vec2, clientX: number, clientY: number) => {
        const state = useStudio.getState()

        if (drag.type === 'pan') {
            setView({ ...drag.origin, x: drag.origin.x + clientX - drag.startX, y: drag.origin.y + clientY - drag.startY })
            return
        }

        if (drag.type === 'marquee') {
            if (!drag.moved && dist(screen, drag.startScreen) > 4) drag.moved = true
            if (drag.moved) setPreview(previous => ({ ...previous, marquee: { a: drag.start, b: world } }))
            return
        }

        if (drag.type === 'room-rect') {
            if (!drag.moved && dist(screen, drag.startScreen) > 4) drag.moved = true
            const snapped = snapWorld(world, null).point
            setPreview(previous => ({ ...previous, cursor: snapped }))
            return
        }

        if (drag.type === 'rotate') {
            const object = objectFromFloor(drag.original, drag.objectId)
            if (!object) return

            if (!drag.moved) {
                drag.moved = true
                state.beginTransaction()
            }

            const angle = toDeg(Math.atan2(world.y - object.position.y, world.x - object.position.x))
            let rotation = drag.baseRotation + (angle - drag.startAngle)
            if (state.angleSnap && !shiftRef.current) rotation = Math.round(rotation / 15) * 15
            rotation = ((rotation % 360) + 360) % 360

            state.liveFloor(draft => {
                const target = draft.objects.find(entry => entry.id === drag.objectId)
                if (target) target.rotation = Math.round(rotation * 10) / 10
            })
            return
        }

        if (drag.type === 'resize') {
            const object = objectFromFloor(drag.original, drag.objectId)
            const asset = object ? getAsset(object.assetId) : null
            if (!object) return

            if (!drag.moved) {
                drag.moved = true
                state.beginTransaction()
            }

            const local = toObjectLocal(object, world)
            const opposite = { x: (-drag.corner.x * object.size.w) / 2, y: (-drag.corner.y * object.size.d) / 2 }
            const step = state.snap ? 10 : 1
            let w = Math.max(50, Math.round(Math.abs(local.x - opposite.x) / step) * step)
            let d = Math.max(20, Math.round(Math.abs(local.y - opposite.y) / step) * step)

            if (asset && !asset.resizable.w) w = object.size.w
            if (asset && !asset.resizable.d) d = object.size.d

            const centreLocal = { x: opposite.x + (drag.corner.x * w) / 2, y: opposite.y + (drag.corner.y * d) / 2 }
            const centre = add(object.position, rotate(centreLocal, object.rotation))

            state.liveFloor(draft => {
                const target = draft.objects.find(entry => entry.id === drag.objectId)
                if (!target) return
                target.size.w = w
                target.size.d = d
                target.position = { x: Math.round(centre.x), y: Math.round(centre.y) }
            })
            return
        }

        if (drag.type === 'endpoint') {
            if (!drag.moved && dist(screen, drag.startScreen) > 3) {
                drag.moved = true
                state.beginTransaction()
            }
            if (!drag.moved) return

            const wall = drag.original.walls.find(entry => entry.id === drag.wallId)
            if (!wall) return

            const fixed = drag.end === 'a' ? wall.b : wall.a
            const connected = drag.original.walls.filter(entry => dist(entry.a, wall[drag.end]) <= 3 || dist(entry.b, wall[drag.end]) <= 3).map(entry => entry.id)
            const target = snapWorld(world, fixed, [], connected).point

            state.liveFloor(draft => {
                moveWallEndpoint(draft as unknown as Floor, drag.wallId, drag.end, target, drag.original)
            })
            return
        }

        if (drag.type === 'move') {
            if (!drag.moved) {
                if (dist(screen, drag.startScreen) <= 3) return
                const locked = drag.items.every(item => {
                    if (item.kind === 'object') return objectFromFloor(drag.original, item.id)?.locked
                    if (item.kind === 'wall') return drag.original.walls.find(wall => wall.id === item.id)?.locked
                    if (item.kind === 'room') return drag.original.rooms.find(room => room.id === item.id)?.locked
                    if (item.kind === 'opening') return drag.original.openings.find(opening => opening.id === item.id)?.locked
                    return false
                })
                if (locked) return
                drag.moved = true
                state.beginTransaction()
            }

            const rawDelta = sub(world, drag.start)

            if (transformMode === 'rotate' && drag.primary.kind === 'object') {
                const object = objectFromFloor(drag.original, drag.primary.id)
                if (!object) return
                const a0 = toDeg(Math.atan2(drag.start.y - object.position.y, drag.start.x - object.position.x))
                const a1 = toDeg(Math.atan2(world.y - object.position.y, world.x - object.position.x))
                let rotation = object.rotation + (a1 - a0)
                if (state.angleSnap && !shiftRef.current) rotation = Math.round(rotation / 15) * 15
                state.liveFloor(draft => {
                    const target = draft.objects.find(entry => entry.id === object.id)
                    if (target) target.rotation = ((rotation % 360) + 360) % 360
                })
                return
            }

            let delta = rawDelta

            if (drag.primary.kind === 'object') {
                const primary = objectFromFloor(drag.original, drag.primary.id)
                if (primary && state.snap) {
                    const target = snapToGrid(add(primary.position, rawDelta), state.gridSize / 2)
                    delta = sub(target, primary.position)
                }
            }
            else if (drag.primary.kind === 'room') {
                const room = drag.original.rooms.find(entry => entry.id === drag.primary.id)
                if (room && state.snap) delta = sub(snapToGrid(add(room.anchor, rawDelta), state.gridSize), room.anchor)
            }

            const wallItems = drag.items.filter(item => item.kind === 'wall').map(item => item.id)
            const singleWall = wallItems.length === 1 && drag.items.length === 1

            state.liveFloor(draft => {
                const floorDraft = draft as unknown as Floor

                for (const item of drag.items) {
                    if (item.kind === 'object') {
                        const original = objectFromFloor(drag.original, item.id)
                        const target = floorDraft.objects.find(entry => entry.id === item.id)
                        if (!original || !target || original.locked) continue

                        const asset = getAsset(original.assetId)
                        const position = add(original.position, delta)

                        if (asset?.mount === 'wall' && drag.items.length === 1) {
                            const snapped = snapToWall(drag.original, position, original.size.d, 700)
                            if (snapped) {
                                target.position = snapped.position
                                target.rotation = snapped.rotation
                                target.wallId = snapped.wall.id
                                continue
                            }
                        }

                        target.position = { x: Math.round(position.x), y: Math.round(position.y) }
                    }

                    if (item.kind === 'room') {
                        const original = drag.original.rooms.find(entry => entry.id === item.id)
                        const target = floorDraft.rooms.find(entry => entry.id === item.id)
                        if (!original || !target || original.locked) continue
                        target.anchor = { x: Math.round(original.anchor.x + delta.x), y: Math.round(original.anchor.y + delta.y) }
                    }

                    if (item.kind === 'opening' && drag.items.length === 1) {
                        const original = drag.original.openings.find(entry => entry.id === item.id)
                        const target = floorDraft.openings.find(entry => entry.id === item.id)
                        if (!original || !target || original.locked) continue

                        let best: { wall: Wall, distance: number } | null = null
                        for (const wall of drag.original.walls) {
                            if (wall.kind === 'separator') continue
                            const distance = closestPointOnSegment(world, wall.a, wall.b).distance
                            if (distance <= wall.thickness / 2 + 600 && (!best || distance < best.distance)) best = { wall, distance }
                        }
                        if (!best) continue

                        const step = state.snap ? 50 : 1
                        const rawOffset = projectParam(world, best.wall.a, best.wall.b) * wallLength(best.wall)
                        const offset = Math.round(clampOpeningOffset(best.wall, original.width, Math.round(rawOffset / step) * step))
                        const candidate = { offset, width: original.width, id: original.id }

                        if (openingFits(best.wall, drag.original.openings, candidate)) {
                            target.wallId = best.wall.id
                            target.offset = offset
                        }
                    }

                    if (item.kind === 'dimension') {
                        const original = drag.original.dimensions.find(entry => entry.id === item.id)
                        const target = floorDraft.dimensions.find(entry => entry.id === item.id)
                        if (!original || !target) continue
                        const n = { x: -(original.b.y - original.a.y), y: original.b.x - original.a.x }
                        const length = Math.hypot(n.x, n.y) || 1
                        target.offset = Math.round(dot(sub(world, original.a), { x: n.x / length, y: n.y / length }))
                    }
                }

                if (singleWall) {
                    const wall = drag.original.walls.find(entry => entry.id === wallItems[0])
                    if (wall && !wall.locked) {
                        const n = wallNormal(wall)
                        let amount = dot(rawDelta, n)
                        if (state.snap) amount = Math.round(amount / state.gridSize) * state.gridSize
                        moveWallBody(floorDraft, wall.id, { x: n.x * amount, y: n.y * amount }, drag.original)
                    }
                }
                else if (wallItems.length) {
                    const snappedDelta = state.snap ? snapToGrid(rawDelta, state.gridSize) : rawDelta
                    const movedPoints = new Map<string, Vec2>()

                    for (const id of wallItems) {
                        const wall = drag.original.walls.find(entry => entry.id === id)
                        if (!wall || wall.locked) continue
                        for (const end of ['a', 'b'] as const) movedPoints.set(`${wall[end].x}:${wall[end].y}`, add(wall[end], snappedDelta))
                    }

                    for (const target of floorDraft.walls) {
                        const original = drag.original.walls.find(entry => entry.id === target.id)
                        if (!original || (original.locked && !wallItems.includes(original.id))) continue
                        for (const end of ['a', 'b'] as const) {
                            const moved = movedPoints.get(`${original[end].x}:${original[end].y}`)
                            if (moved) target[end] = { x: Math.round(moved.x), y: Math.round(moved.y) }
                        }
                    }
                }
            })
        }
    }

    const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
        const drag = dragRef.current
        const state = useStudio.getState()
        dragRef.current = null

        try {
            event.currentTarget.releasePointerCapture(event.pointerId)
        }
        catch {
            // pointer capture may already be released
        }

        if (!drag) return

        if (drag.type === 'marquee') {
            if (drag.moved) {
                const world = toWorld(event.clientX, event.clientY)
                const current = getActiveFloor(state)
                const items = expandGroups(current, itemsInRect(current, drag.start, world))
                state.select(items, drag.additive)
            }
            setPreview(previous => ({ ...previous, marquee: null }))
            return
        }

        if (drag.type === 'room-rect') {
            if (drag.moved) {
                const end = previewRef.current.cursor ?? drag.start
                createRoomRect(drag.start, end)
                setPreview(previous => ({ ...previous, rectStart: null, rectPending: false }))
            }
            else {
                setPreview(previous => ({ ...previous, rectStart: drag.start, rectPending: true }))
            }
            return
        }

        if ((drag.type === 'move' || drag.type === 'rotate' || drag.type === 'resize' || drag.type === 'endpoint') && drag.moved) {
            state.endTransaction()
        }
    }

    const onDoubleClick = (event: ReactMouseEvent<SVGSVGElement>) => {
        const state = useStudio.getState()
        const world = toWorld(event.clientX, event.clientY)

        if (state.tool === 'wall') {
            setPreview(previous => ({ ...previous, chain: [] }))
            return
        }

        if (state.tool === 'polygon' || state.tool === 'plot') {
            finishChain()
            return
        }

        if (state.tool !== 'select') return

        const current = getActiveFloor(state)
        const hit = hitTest(current, world, { tolerance, labelRadius: 22 / viewRef.current.k, objects: state.layers.objects, dimensions: false })

        if (hit?.item.kind === 'room') {
            state.setInspector(true, 'properties')
            window.dispatchEvent(new CustomEvent('vs-focus-name'))
            return
        }

        if (hit?.item.kind === 'wall') {
            const wall = current.walls.find(entry => entry.id === hit.item.id)
            if (!wall || wall.locked) return

            const offset = projectParam(world, wall.a, wall.b) * wallLength(wall)
            const step = state.snap ? state.gridSize : 1
            const result = splitWall(wall, Math.round(offset / step) * step, current.openings)

            if (!result) return

            state.commitFloor(draft => {
                const index = draft.walls.findIndex(entry => entry.id === wall.id)
                if (index < 0) return
                draft.walls.splice(index, 1, result.first, result.second)
                draft.openings = result.openings
            })

            state.select([{ kind: 'wall', id: result.first.id }, { kind: 'wall', id: result.second.id }])
            state.notify('Wall split into two. Drag the shared point to reshape it.', 'success')
        }
    }

    const onContextMenu = (event: ReactMouseEvent<SVGSVGElement>) => {
        event.preventDefault()
        const state = useStudio.getState()

        if (state.tool === 'wall' || state.tool === 'polygon' || state.tool === 'plot') {
            if (state.tool === 'wall') setPreview(previous => ({ ...previous, chain: [] }))
            else finishChain()
            return
        }

        if (state.tool !== 'select') return

        const world = toWorld(event.clientX, event.clientY)
        const screen = toScreen(event.clientX, event.clientY)
        const current = getActiveFloor(state)
        const hit = hitTest(current, world, { tolerance, labelRadius: 22 / viewRef.current.k, objects: state.layers.objects, dimensions: state.layers.dimensions })

        if (!hit) {
            setMenu(null)
            return
        }

        const alreadySelected = state.selection.some(item => item.kind === hit.item.kind && item.id === hit.item.id)
        const items = alreadySelected ? state.selection : expandGroups(current, [hit.item])

        if (!alreadySelected) state.select(items)

        setMenu({ x: screen.x, y: screen.y, world, items })
    }

    const onDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
        if (event.dataTransfer.types.includes('application/x-vastu-asset')) {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
        }
    }

    const onDrop = (event: ReactDragEvent<HTMLDivElement>) => {
        const assetId = event.dataTransfer.getData('application/x-vastu-asset')
        if (!assetId) return

        event.preventDefault()
        const state = useStudio.getState()
        const world = toWorld(event.clientX, event.clientY)
        const position = state.snap ? snapToGrid(world, state.gridSize / 2) : world

        actions.addObject(assetId, position)
        state.setDragAsset(null)
        state.setTool('select')
    }

    const k = view.k
    const selectedObject = selection.length === 1 && selection[0].kind === 'object' ? objectFromFloor(floor, selection[0].id) : undefined
    const selectedWalls = selection.filter(item => item.kind === 'wall').map(item => floor.walls.find(wall => wall.id === item.id)).filter((wall): wall is Wall => Boolean(wall))

    const cursorClass = tool === 'pan' || spaceRef.current
        ? 'cursor-grab'
        : tool === 'select'
            ? (hover ? 'cursor-move' : 'cursor-default')
            : 'cursor-crosshair'

    const chainPreview = (() => {
        const { chain, cursor } = preview
        if (!chain.length) return null

        const points = cursor ? [...chain, cursor] : chain
        const last = chain[chain.length - 1]
        const segmentLength = cursor ? dist(last, cursor) : 0
        const closed = tool !== 'wall' && chain.length >= 3 && cursor ? dist(cursor, chain[0]) < tolerance * 1.5 : false

        return (
            <g pointerEvents='none'>
                {tool !== 'wall' && chain.length >= 2 && (
                    <polygon points={points.map(p => `${p.x},${p.y}`).join(' ')} fill={SELECTION} fillOpacity={0.08} stroke='none' />
                )}
                <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill='none' stroke={SELECTION} strokeWidth={tool === 'wall' ? 3 : 1.6} strokeDasharray={tool === 'wall' ? undefined : '6 4'} vectorEffect='non-scaling-stroke' />
                {chain.map((point, index) => (
                    <circle key={index} cx={point.x} cy={point.y} r={4 / k} fill={index === 0 && closed ? '#4caf7a' : '#ffffff'} stroke={SELECTION} strokeWidth={1.4} vectorEffect='non-scaling-stroke' />
                ))}
                {cursor && segmentLength > 1 && (
                    <g transform={`translate(${(last.x + cursor.x) / 2} ${(last.y + cursor.y) / 2}) scale(${1 / k})`}>
                        <rect x={-38} y={-24} width={76} height={18} rx={4} fill='#1c1b19' fillOpacity={0.85} />
                        <text x={0} y={-11} textAnchor='middle' fontSize={11} fontWeight={600} fill='#f2ead9' style={{ fontFamily: 'inherit' }}>
                            {formatLength(segmentLength, project.units)}
                        </text>
                    </g>
                )}
            </g>
        )
    })()

    const rectPreview = (() => {
        if (tool !== 'room' || !preview.rectStart) return null
        const end = preview.cursor
        if (!end) return <circle cx={preview.rectStart.x} cy={preview.rectStart.y} r={4 / k} fill={SELECTION} />

        const x = Math.min(preview.rectStart.x, end.x)
        const y = Math.min(preview.rectStart.y, end.y)
        const w = Math.abs(end.x - preview.rectStart.x)
        const h = Math.abs(end.y - preview.rectStart.y)

        return (
            <g pointerEvents='none'>
                <rect x={x} y={y} width={w} height={h} fill={SELECTION} fillOpacity={0.08} stroke={SELECTION} strokeWidth={2} vectorEffect='non-scaling-stroke' />
                <g transform={`translate(${x + w / 2} ${y + h / 2}) scale(${1 / k})`}>
                    <rect x={-70} y={-11} width={140} height={22} rx={4} fill='#1c1b19' fillOpacity={0.85} />
                    <text textAnchor='middle' dominantBaseline='central' fontSize={11} fontWeight={600} fill='#f2ead9' style={{ fontFamily: 'inherit' }}>
                        {`${formatLength(w, project.units)} × ${formatLength(h, project.units)}`}
                    </text>
                </g>
            </g>
        )
    })()

    const measurePreview = (() => {
        const measure = preview.measure
        if (!measure) return null
        const b = measure.done ? measure.b : preview.cursor
        if (!b) return <circle cx={measure.a.x} cy={measure.a.y} r={4 / k} fill='#c8892b' />

        const length = dist(measure.a, b)

        return (
            <g pointerEvents='none'>
                <line x1={measure.a.x} y1={measure.a.y} x2={b.x} y2={b.y} stroke='#c8892b' strokeWidth={1.6} strokeDasharray='6 4' vectorEffect='non-scaling-stroke' />
                {[measure.a, b].map((p, index) => <circle key={index} cx={p.x} cy={p.y} r={4 / k} fill='#ffffff' stroke='#c8892b' strokeWidth={1.4} vectorEffect='non-scaling-stroke' />)}
                <g transform={`translate(${(measure.a.x + b.x) / 2} ${(measure.a.y + b.y) / 2}) scale(${1 / k})`}>
                    <rect x={-46} y={-26} width={92} height={18} rx={4} fill='#c8892b' />
                    <text y={-13} textAnchor='middle' fontSize={11} fontWeight={700} fill='#1c1b19' style={{ fontFamily: 'inherit' }}>
                        {formatLength(length, project.units, { precise: true })}
                    </text>
                </g>
            </g>
        )
    })()

    const snapIndicator = (() => {
        const cursor = preview.cursor
        if (!cursor || !DRAWING_TOOLS.has(tool)) return null

        const size = 6 / k
        const color = preview.snapKind === 'endpoint' ? '#4caf7a' : preview.snapKind === 'midpoint' ? '#c8892b' : preview.snapKind === 'wall' || preview.snapKind === 'intersection' ? '#d9574a' : SELECTION

        return (
            <g pointerEvents='none'>
                {preview.guides.map((guide, index) => (
                    <line key={index} x1={guide.a.x} y1={guide.a.y} x2={guide.b.x} y2={guide.b.y} stroke='#c8892b' strokeWidth={1} strokeDasharray='4 4' vectorEffect='non-scaling-stroke' />
                ))}
                {preview.snapKind === 'endpoint' && <rect x={cursor.x - size} y={cursor.y - size} width={size * 2} height={size * 2} fill='none' stroke={color} strokeWidth={1.6} vectorEffect='non-scaling-stroke' />}
                {preview.snapKind === 'midpoint' && <path d={`M ${cursor.x} ${cursor.y - size} L ${cursor.x + size} ${cursor.y + size} L ${cursor.x - size} ${cursor.y + size} Z`} fill='none' stroke={color} strokeWidth={1.6} vectorEffect='non-scaling-stroke' />}
                {(preview.snapKind === 'wall' || preview.snapKind === 'intersection') && <path d={`M ${cursor.x - size} ${cursor.y - size} L ${cursor.x + size} ${cursor.y + size} M ${cursor.x + size} ${cursor.y - size} L ${cursor.x - size} ${cursor.y + size}`} stroke={color} strokeWidth={1.6} vectorEffect='non-scaling-stroke' />}
                <circle cx={cursor.x} cy={cursor.y} r={2.5 / k} fill={color} />
            </g>
        )
    })()

    const handles = (() => {
        if (tool !== 'select') return null

        const items: ReactNode[] = []

        if (selectedObject && !selectedObject.locked) {
            const o = selectedObject
            const rotateLocal = { x: 0, y: -o.size.d / 2 - 30 / k }
            const rotatePoint = add(o.position, rotate(rotateLocal, o.rotation))
            const backMid = add(o.position, rotate({ x: 0, y: -o.size.d / 2 }, o.rotation))
            const frontMid = add(o.position, rotate({ x: 0, y: o.size.d / 2 + 14 / k }, o.rotation))

            items.push(
                <g key='rotate'>
                    <line x1={backMid.x} y1={backMid.y} x2={rotatePoint.x} y2={rotatePoint.y} stroke={SELECTION} strokeWidth={1} vectorEffect='non-scaling-stroke' />
                    <circle cx={rotatePoint.x} cy={rotatePoint.y} r={(transformMode === 'rotate' ? 7 : 5.5) / k} fill='#ffffff' stroke={SELECTION} strokeWidth={1.6} vectorEffect='non-scaling-stroke' />
                </g>
            )

            items.push(
                <g key='front' transform={`translate(${frontMid.x} ${frontMid.y}) rotate(${o.rotation}) scale(${1 / k})`}>
                    <path d='M -5 -3 L 5 -3 L 0 4 Z' fill={SELECTION} />
                </g>
            )

            for (const corner of [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }]) {
                const point = add(o.position, rotate({ x: (corner.x * o.size.w) / 2, y: (corner.y * o.size.d) / 2 }, o.rotation))
                const s = (transformMode === 'resize' ? 6 : 4.5) / k
                items.push(<rect key={`c${corner.x}${corner.y}`} x={point.x - s} y={point.y - s} width={s * 2} height={s * 2} fill='#ffffff' stroke={SELECTION} strokeWidth={1.4} vectorEffect='non-scaling-stroke' />)
            }
        }

        for (const wall of selectedWalls) {
            if (wall.locked) continue
            for (const end of ['a', 'b'] as const) {
                items.push(<circle key={`${wall.id}-${end}`} cx={wall[end].x} cy={wall[end].y} r={5.5 / k} fill='#ffffff' stroke={SELECTION} strokeWidth={1.6} vectorEffect='non-scaling-stroke' />)
            }
        }

        if (simulation?.marked.length) {
            for (const item of simulation.marked) {
                let point: Vec2 | null = null
                if (item.kind === 'object') point = objectFromFloor(floor, item.id)?.position ?? null
                if (item.kind === 'room') point = floor.rooms.find(room => room.id === item.id)?.anchor ?? null
                if (item.kind === 'opening') {
                    const opening = floor.openings.find(entry => entry.id === item.id)
                    const wall = opening ? floor.walls.find(entry => entry.id === opening.wallId) : null
                    if (opening && wall) point = add(wall.a, { x: wallDirection(wall).x * opening.offset, y: wallDirection(wall).y * opening.offset })
                }
                if (!point) continue
                items.push(
                    <g key={`mark-${item.id}`} transform={`translate(${point.x} ${point.y}) scale(${1 / k})`}>
                        <circle r={15} fill='#d9574a' fillOpacity={0.2} stroke='#d9574a' strokeWidth={2} />
                        <path d='M -5 -5 L 5 5 M 5 -5 L -5 5' stroke='#d9574a' strokeWidth={2.4} strokeLinecap='round' />
                    </g>
                )
            }
        }

        return <g pointerEvents='none'>{items}</g>
    })()

    const marquee = preview.marquee
    const typedPosition = preview.cursor ? worldToScreen(view, preview.cursor) : null
    const ratio = scaleRatio(k)
    const scaleBarMm = (() => {
        const candidates = project.units === 'ft-in' || project.units === 'ft' ? [304.8, 609.6, 1524, 3048, 6096, 15240, 30480] : [100, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000]
        return candidates.find(value => value * k >= 70) ?? candidates[candidates.length - 1]
    })()

    const contextActions = menu ? buildMenu(menu, floor) : []

    return (
        <div
            ref={containerRef}
            className={cn('relative h-full w-full overflow-hidden', className)}
            style={{ background: CANVAS_PAPER }}
            onDragOver={onDragOver}
            onDrop={onDrop}
        >
            <svg
                ref={svgRef}
                width={size.width}
                height={size.height}
                className={cn('block touch-none select-none outline-none', cursorClass)}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onPointerLeave={() => {
                    useStudio.getState().setPointerWorld(null)
                    if (useStudio.getState().hover) useStudio.getState().setHover(null)
                }}
                onDoubleClick={onDoubleClick}
                onContextMenu={onContextMenu}
                role='application'
                aria-label='2D floor plan editor'
                data-plan-canvas='true'
            >
                <defs>
                    <pattern id='vs-hatch' patternUnits='userSpaceOnUse' width={120} height={120} patternTransform='rotate(45)'>
                        <line x1={0} y1={0} x2={0} y2={120} stroke='#f5f1ea' strokeWidth={22} strokeOpacity={0.35} />
                    </pattern>
                    <pattern id='vs-unassigned' patternUnits='userSpaceOnUse' width={200} height={200} patternTransform='rotate(45)'>
                        <rect width={200} height={200} fill='#e6dfd2' fillOpacity={0.35} />
                        <line x1={0} y1={0} x2={0} y2={200} stroke='#b7aa95' strokeWidth={14} strokeOpacity={0.3} />
                    </pattern>
                    <marker id='vs-arrow' viewBox='0 0 10 10' refX={8} refY={5} markerWidth={7} markerHeight={7} orient='auto-start-reverse'>
                        <path d='M 0 0 L 10 5 L 0 10 z' fill='#3a332c' />
                    </marker>
                </defs>
                <rect width={size.width} height={size.height} fill={CANVAS_PAPER} />
                <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
                    {layers.grid && <GridLayer view={view} width={size.width} height={size.height} gridSize={gridSize} units={project.units} />}
                    <PlotLayer project={displayProject} k={k} showSetbacks={layers.setbacks} />
                    {layers.underlay && <UnderlayLayer floor={displayFloor} />}
                    <GhostFloor floor={ghostFloor} />
                    <RoomsLayer floor={displayFloor} selection={selection} hover={hover} highlightRooms={highlightRooms} k={k} units={project.units} showLabels={layers.roomLabels} zoneByRoom={zoneByRoom} mode='fill' />
                    <VastuLayer
                        project={displayProject}
                        floor={displayFloor}
                        k={k}
                        showZones={layers.zones}
                        showMandala={layers.mandala}
                        showDevatas={layers.devatas}
                        showBrahmasthan={layers.brahmasthan && (layers.zones || layers.mandala)}
                        highlightZone={highlight?.zone ?? null}
                    />
                    <WallsLayer floor={displayFloor} selection={selection} hover={hover} highlightOpenings={highlightOpenings} k={k} units={project.units} showLengths={layers.wallLengths} />
                    {layers.objects && <ObjectsLayer floor={displayFloor} selection={selection} hover={hover} highlightObjects={objectHighlights} k={k} />}
                    <RoomsLayer floor={displayFloor} selection={selection} hover={hover} highlightRooms={highlightRooms} k={k} units={project.units} showLabels={layers.roomLabels} zoneByRoom={zoneByRoom} mode='labels' />
                    {layers.dimensions && <DimensionsLayer floor={displayFloor} selection={selection} k={k} units={project.units} />}
                    {handles}
                    {preview.ghost && (
                        <g opacity={preview.ghost.valid ? 0.85 : 0.5} pointerEvents='none'>
                            <OpeningSymbol wall={preview.ghost.wall} opening={preview.ghost.opening} selected={preview.ghost.valid} hovered={false} highlighted={!preview.ghost.valid} k={k} />
                        </g>
                    )}
                    {chainPreview}
                    {rectPreview}
                    {measurePreview}
                    {snapIndicator}
                    {marquee && (
                        <rect
                            x={Math.min(marquee.a.x, marquee.b.x)}
                            y={Math.min(marquee.a.y, marquee.b.y)}
                            width={Math.abs(marquee.b.x - marquee.a.x)}
                            height={Math.abs(marquee.b.y - marquee.a.y)}
                            fill={SELECTION}
                            fillOpacity={0.08}
                            stroke={SELECTION}
                            strokeWidth={1}
                            strokeDasharray='5 3'
                            vectorEffect='non-scaling-stroke'
                            pointerEvents='none'
                        />
                    )}
                </g>
            </svg>

            {layers.compass && (
                <div className='pointer-events-none absolute right-3 top-3'>
                    <Compass />
                </div>
            )}

            <div className='pointer-events-none absolute left-1/2 top-3 max-w-[min(560px,80%)] -translate-x-1/2 rounded-md bg-[#1c1b19]/80 px-3 py-1.5 text-center text-[11px] leading-snug text-[#efe6d4] shadow backdrop-blur'>
                {comparison?.showing === 'before' ? `Showing the "before" state: ${comparison.label}. Switch to "After" to edit.` : TOOL_HINTS[tool] ?? ''}
            </div>

            <div className='pointer-events-none absolute bottom-3 left-3 flex flex-col gap-1 rounded-md bg-[#fbf8f2]/85 px-2.5 py-1.5 text-[10px] text-[#4a4239] shadow-sm ring-1 ring-black/5'>
                <div className='flex items-end gap-2'>
                    <div className='h-2 border-x border-b border-[#4a4239]' style={{ width: scaleBarMm * k }} />
                    <span className='font-mono'>{formatLength(scaleBarMm, project.units)}</span>
                </div>
                <span className='font-mono text-[#7d7266]'>1:{ratio.toLocaleString('en-US')} at 96 dpi</span>
            </div>

            <div className='absolute bottom-3 right-3 flex overflow-hidden rounded-md bg-[#1c1b19]/85 text-[#efe6d4] shadow ring-1 ring-black/20'>
                <button type='button' className='flex size-8 items-center justify-center hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]' onClick={() => setView(zoomAround(view, size.width / 2, size.height / 2, 1 / 1.3))} aria-label='Zoom out'>
                    <Minus className='size-4' />
                </button>
                <button type='button' className='flex size-8 items-center justify-center hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]' onClick={() => setView(fitView(contentBounds(project, floor), size.width, size.height))} aria-label='Fit plan to view'>
                    <Maximize2 className='size-4' />
                </button>
                <button type='button' className='flex size-8 items-center justify-center hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]' onClick={() => setView(zoomAround(view, size.width / 2, size.height / 2, 1.3))} aria-label='Zoom in'>
                    <Plus className='size-4' />
                </button>
            </div>

            {typed !== null && typedPosition && (
                <div className='pointer-events-none absolute z-10 rounded-md bg-[#1c1b19] px-2 py-1 font-mono text-xs text-[#f2ead9] shadow-lg ring-1 ring-[#e0a043]' style={{ left: Math.min(size.width - 160, typedPosition.x + 16), top: Math.max(8, typedPosition.y - 36) }}>
                    <span className='text-[#a39e93]'>{tool === 'room' ? 'Size ' : 'Length '}</span>
                    {typed}
                    <span className='ml-0.5 inline-block h-3 w-px animate-pulse bg-[#e0a043] align-middle' />
                </div>
            )}

            {menu && contextActions.length > 0 && (
                <div
                    className='absolute z-20 min-w-[188px] overflow-hidden rounded-md border border-border bg-popover py-1 text-[12px] text-popover-foreground shadow-xl'
                    style={{ left: Math.min(menu.x, size.width - 200), top: Math.min(menu.y, size.height - contextActions.length * 30 - 12) }}
                    role='menu'
                    onPointerDown={event => event.stopPropagation()}
                >
                    {contextActions.map(entry => (
                        <button
                            key={entry.label}
                            type='button'
                            role='menuitem'
                            className={cn('flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none', entry.danger && 'text-[#ef8a7e]')}
                            onClick={() => {
                                entry.run()
                                setMenu(null)
                            }}
                        >
                            {entry.icon}
                            {entry.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

const getActiveFloorProject = () => useStudio.getState().project

interface MenuEntry {
    label: string
    icon: ReactNode
    run: () => void
    danger?: boolean
}

const buildMenu = (menu: ContextMenuState, floor: Floor): MenuEntry[] => {
    const state = useStudio.getState()
    const items = menu.items
    const entries: MenuEntry[] = []
    const hasObjects = items.some(item => item.kind === 'object')
    const hasWalls = items.some(item => item.kind === 'wall')
    const anyLocked = items.some(item => {
        if (item.kind === 'object') return floor.objects.find(object => object.id === item.id)?.locked
        if (item.kind === 'wall') return floor.walls.find(wall => wall.id === item.id)?.locked
        return false
    })

    if (hasObjects) {
        entries.push({ label: 'Rotate 90°', icon: <RotateCw className='size-3.5' />, run: () => actions.rotateSelection(90) })
    }

    if (hasObjects || hasWalls) {
        entries.push({ label: 'Duplicate', icon: <Copy className='size-3.5' />, run: () => actions.duplicateSelection() })
        entries.push({ label: anyLocked ? 'Unlock' : 'Lock', icon: anyLocked ? <Unlock className='size-3.5' /> : <Lock className='size-3.5' />, run: () => actions.setLocked(items, !anyLocked) })
        entries.push({ label: 'Hide', icon: <EyeOff className='size-3.5' />, run: () => actions.setHidden(items, true) })
    }

    if (items.length === 1 && items[0].kind === 'wall') {
        const wall = floor.walls.find(entry => entry.id === items[0].id)
        if (wall && !wall.locked) {
            entries.push({
                label: 'Split wall here',
                icon: <Scissors className='size-3.5' />,
                run: () => {
                    const offset = projectParam(menu.world, wall.a, wall.b) * wallLength(wall)
                    const result = splitWall(wall, Math.round(offset), floor.openings)
                    if (!result) return
                    state.commitFloor(draft => {
                        const index = draft.walls.findIndex(entry => entry.id === wall.id)
                        if (index < 0) return
                        draft.walls.splice(index, 1, result.first, result.second)
                        draft.openings = result.openings
                    })
                }
            })
        }
    }

    entries.push({ label: 'Delete', icon: <Trash2 className='size-3.5' />, run: () => actions.deleteItems(items), danger: true })

    return entries
}

export const objectUnderPoint = (floor: Floor, point: Vec2): PlacedObject | null => floor.objects.find(object => !object.hidden && pointInObject(object, point)) ?? null
