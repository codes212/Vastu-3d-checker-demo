import type { DragEvent as ReactDragEvent, ReactNode } from 'react'
import type { SelectionItem } from '@/studio/model/types'

import { useCallback, useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import {
    Box,
    Compass as CompassIcon,
    Crosshair,
    Eye,
    Footprints,
    Layers3,
    Maximize,
    Scissors,
    Sun
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { snapToGrid } from '@/studio/geometry/snapping'
import { floorElevations } from '@/studio/model/factory'
import { actions } from '@/studio/store/actions'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { expandGroups } from '@/studio/editor2d/hit'
import { FloorMeshes } from '@/studio/three/BuildingMeshes'
import { GROUND_DROP } from '@/studio/three/building'
import { ObjectGizmo, ObjectMesh } from '@/studio/three/ObjectMeshes'
import {
    ApiBinder,
    CameraRig,
    computeBounds,
    Ground,
    SectionClipper,
    SunLight,
    VastuOverlay3D,
    WalkController
} from '@/studio/three/SceneHelpers'
import { dayLabel, hourLabel, solarPosition } from '@/studio/three/solar'
import { viewportApi } from '@/studio/three/viewportApi'
import {
    IconButton,
    Popover,
    Segmented,
    Slider,
    ToggleRow
} from '@/studio/ui/primitives'

const EXPLODE_GAP = 3.2
const NO_IDS: string[] = []

const SceneContent = (): ReactNode => {
    const project = useStudio(state => state.project)
    const activeFloorId = useStudio(state => state.activeFloorId)
    const selection = useStudio(state => state.selection)
    const hover = useStudio(state => state.hover)
    const highlight = useStudio(state => state.highlight)
    const wallDisplay = useStudio(state => state.wallDisplay)
    const floorDisplay = useStudio(state => state.floorDisplay)
    const exploded = useStudio(state => state.exploded)
    const layers = useStudio(state => state.layers)
    const quality = useStudio(state => state.renderQuality)
    const comparison = useStudio(state => state.comparison)

    const display = comparison?.showing === 'before' ? comparison.baseline : project
    const elevations = useMemo(() => floorElevations(display), [display])
    const ranks = useMemo(() => {
        const sorted = [...display.floors].sort((a, b) => a.level - b.level)
        return new Map(sorted.map((floor, index) => [floor.id, index]))
    }, [display.floors])
    const activeFloor = display.floors.find(floor => floor.id === activeFloorId) ?? display.floors[0]
    const activeIndex = display.floors.findIndex(floor => floor.id === activeFloor.id)
    const bounds = useMemo(() => computeBounds(display), [display])
    const topLevel = Math.max(...display.floors.map(floor => floor.level))
    const groundLevel = display.floors.some(floor => floor.level === 0) ? 0 : Math.min(...display.floors.map(floor => floor.level))

    const floorY = (index: number, floorId: string): number => elevations[index] / 1000 + (exploded ? (ranks.get(floorId) ?? 0) * EXPLODE_GAP : 0)
    const activeY = floorY(activeIndex, activeFloor.id)

    const onSelect = useCallback((item: SelectionItem, additive: boolean) => {
        const state = useStudio.getState()
        if (state.comparison?.showing === 'before') return

        const sim = state.simulation
        if (sim && !sim.submitted && (sim.mode === 'find-doshas' || sim.mode === 'wrong-object')) {
            if (item.kind === 'wall') return
            state.updateSimulation(draft => {
                const index = draft.marked.findIndex(entry => entry.kind === item.kind && entry.id === item.id)
                if (index >= 0) draft.marked.splice(index, 1)
                else draft.marked.push(item)
            })
            return
        }

        const floor = getActiveFloor(state)
        const owns = item.kind === 'object' ? floor.objects.some(object => object.id === item.id)
            : item.kind === 'wall' ? floor.walls.some(wall => wall.id === item.id)
                : item.kind === 'room' ? floor.rooms.some(room => room.id === item.id)
                    : item.kind === 'opening' ? floor.openings.some(opening => opening.id === item.id)
                        : false

        if (!owns) {
            const other = state.project.floors.find(entry => entry.objects.some(object => object.id === item.id) || entry.walls.some(wall => wall.id === item.id) || entry.rooms.some(room => room.id === item.id) || entry.openings.some(opening => opening.id === item.id))
            if (other) state.setActiveFloor(other.id)
        }

        state.select(expandGroups(getActiveFloor(useStudio.getState()), [item]), additive)
    }, [])

    const onHover = useCallback((item: SelectionItem | null) => {
        const state = useStudio.getState()
        if ((item?.id ?? null) !== (state.hover?.id ?? null)) state.setHover(item)
    }, [])

    const highlightRooms = highlight?.roomIds ?? NO_IDS
    const highlightOpenings = highlight?.openingIds ?? NO_IDS
    const highlightObjects = highlight?.objectIds ?? NO_IDS
    const marked = useStudio(state => state.simulation?.marked)

    return (
        <>
            <color attach='background' args={['#e8e2d6']} />
            <fog attach='fog' args={['#e8e2d6', bounds.radius * 7, bounds.radius * 18]} />
            <hemisphereLight args={['#fff8ec', '#8a7a64', quality === 'draft' ? 1.4 : 0.8]} />
            <ambientLight intensity={quality === 'draft' ? 0.35 : 0.18} />
            <SunLight bounds={bounds} quality={quality} />

            {quality === 'realistic' && (
                <>
                    <Environment resolution={256} frames={1}>
                        <Lightformer intensity={2.2} position={[0, 6, -10]} scale={[14, 6, 1]} color='#fff6e8' />
                        <Lightformer intensity={1.2} rotation-y={Math.PI / 2} position={[-10, 3, 0]} scale={[20, 3, 1]} color='#eaf2ff' />
                        <Lightformer intensity={1.2} rotation-y={-Math.PI / 2} position={[10, 3, 0]} scale={[20, 3, 1]} color='#fff1dc' />
                        <Lightformer intensity={0.8} rotation-x={Math.PI / 2} position={[0, 10, 0]} scale={[16, 16, 1]} />
                    </Environment>
                    <ContactShadows position={[bounds.center[0], -GROUND_DROP + 0.004, bounds.center[2]]} scale={bounds.radius * 4} blur={2.6} opacity={0.42} far={bounds.radius} resolution={1024} />
                </>
            )}

            <Ground project={display} bounds={bounds} />

            {display.floors.map((floor, index) => {
                const visible = floorDisplay === 'all' || (floorDisplay === 'active' ? floor.id === activeFloor.id : floor.level <= activeFloor.level)
                if (!visible) return null

                const isActive = floor.id === activeFloor.id
                const highestVisible = floorDisplay === 'all' ? floor.level === topLevel : false

                return (
                    <group key={floor.id} position={[0, floorY(index, floor.id), 0]}>
                        <FloorMeshes
                            project={display}
                            floor={floor}
                            elevation={0}
                            isGround={floor.level === groundLevel}
                            isTop={highestVisible}
                            wallDisplay={wallDisplay}
                            selection={isActive ? selection : NO_SELECTION}
                            hover={isActive ? hover : null}
                            highlightRooms={highlight?.floorId === floor.id ? highlightRooms : NO_IDS}
                            highlightOpenings={highlight?.floorId === floor.id ? highlightOpenings : NO_IDS}
                            showLabels={layers.roomLabels && isActive}
                            showRoof={!exploded}
                            onSelect={onSelect}
                            onHover={onHover}
                        />
                        {layers.objects && floor.objects.map(object => (
                            <ObjectMesh
                                key={object.id}
                                object={object}
                                groundLevel={floor.level === groundLevel}
                                selected={isActive && selection.some(item => item.kind === 'object' && item.id === object.id)}
                                hovered={isActive && hover?.kind === 'object' && hover.id === object.id}
                                highlighted={(highlight?.floorId === floor.id && highlightObjects.includes(object.id)) || Boolean(marked?.some(item => item.id === object.id))}
                                onSelect={onSelect}
                                onHover={onHover}
                            />
                        ))}
                    </group>
                )
            })}

            <VastuOverlay3D project={display} floor={activeFloor} y={activeY} />
            <ObjectGizmo floor={activeFloor} floorY={activeY} />
            <CameraRig bounds={bounds} projectKey={`${project.meta.createdAt}|${project.id ?? ''}`} />
            <WalkController floor={activeFloor} floorY={activeY} />
            <SectionClipper bounds={bounds} />
            <ApiBinder floorY={activeY} />
        </>
    )
}

const NO_SELECTION: SelectionItem[] = []

const ViewportControls = (): ReactNode => {
    const wallDisplay = useStudio(state => state.wallDisplay)
    const floorDisplay = useStudio(state => state.floorDisplay)
    const exploded = useStudio(state => state.exploded)
    const walk = useStudio(state => state.walk)
    const section = useStudio(state => state.section)
    const sun = useStudio(state => state.sun)
    const latitude = useStudio(state => state.project.site.latitude)
    const floorsCount = useStudio(state => state.project.floors.length)
    const state = useStudio.getState()
    const position = solarPosition(latitude, sun.dayOfYear, sun.hour)

    return (
        <>
            <div className='pointer-events-auto absolute left-2 top-2 flex flex-wrap items-center gap-1 rounded-lg bg-[#1c1b19]/85 p-1 shadow-lg ring-1 ring-black/30 backdrop-blur'>
                <IconButton label='Isometric view' size='sm' onClick={() => state.requestCamera('iso')}><Box className='size-4' /></IconButton>
                <IconButton label='Top view' size='sm' onClick={() => state.requestCamera('top')}><Layers3 className='size-4' /></IconButton>
                <div className='mx-0.5 h-5 w-px bg-white/10' />
                {(['north', 'east', 'south', 'west'] as const).map(direction => (
                    <button
                        key={direction}
                        type='button'
                        onClick={() => state.requestCamera(direction)}
                        className='h-7 rounded-md px-1.5 text-[11px] font-semibold text-[#cfc6b6] hover:bg-white/8 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
                        title={`Elevation seen from the ${direction}`}
                        aria-label={`Elevation seen from the ${direction}`}
                    >
                        {direction[0].toUpperCase()}
                    </button>
                ))}
                <div className='mx-0.5 h-5 w-px bg-white/10' />
                <IconButton label='Fit the building' size='sm' onClick={() => state.requestCamera('iso')}><Maximize className='size-4' /></IconButton>
                <IconButton label='Focus the selection' size='sm' onClick={() => state.requestCamera('focus')}><Crosshair className='size-4' /></IconButton>
                <IconButton label={walk ? 'Leave walkthrough' : 'Walk through'} shortcut='Q exits' size='sm' active={walk} onClick={() => state.setWalk(!walk)}><Footprints className='size-4' /></IconButton>
            </div>

            <div className='pointer-events-auto absolute right-2 top-2 flex flex-wrap items-center justify-end gap-1 rounded-lg bg-[#1c1b19]/85 p-1 shadow-lg ring-1 ring-black/30 backdrop-blur'>
                <Segmented
                    ariaLabel='Wall display'
                    size='xs'
                    value={wallDisplay}
                    onChange={value => state.setWallDisplay(value)}
                    options={[
                        { value: 'full', label: 'Full', title: 'Full height walls with ceilings and roof' },
                        { value: 'cutaway', label: 'Cutaway', title: 'Walls cut at 1.4 m, dollhouse view' },
                        { value: 'low', label: 'Low', title: 'Walls cut at plinth height' }
                    ]}
                />
                {floorsCount > 1 && (
                    <Segmented
                        ariaLabel='Floors shown'
                        size='xs'
                        value={floorDisplay}
                        onChange={value => state.setFloorDisplay(value)}
                        options={[
                            { value: 'all', label: 'All', title: 'Show every floor' },
                            { value: 'below', label: 'To active', title: 'Hide floors above the active floor' },
                            { value: 'active', label: 'Active', title: 'Show only the active floor' }
                        ]}
                    />
                )}
                {floorsCount > 1 && <IconButton label={exploded ? 'Collapse floors' : 'Explode floors'} size='sm' active={exploded} onClick={() => state.setExploded(!exploded)}><Layers3 className='size-4' /></IconButton>}
                <Popover
                    align='end'
                    width={260}
                    trigger={props => <IconButton label='Section cut' size='sm' active={section.enabled} {...props}><Scissors className='size-4' /></IconButton>}
                >
                    {() => (
                        <div className='flex flex-col gap-3'>
                            <ToggleRow label='Section cut' hint='Slice the model to look inside.' checked={section.enabled} onChange={enabled => state.setSection({ enabled })} />
                            <Segmented ariaLabel='Section axis' size='xs' value={section.axis} onChange={axis => state.setSection({ axis, enabled: true })} options={[{ value: 'x', label: 'Across plan width' }, { value: 'z', label: 'Across plan depth' }]} />
                            <Slider label='Section position' min={0} max={1} step={0.01} value={section.position} onChange={value => state.setSection({ position: value, enabled: true })} />
                        </div>
                    )}
                </Popover>
                <Popover
                    align='end'
                    width={280}
                    trigger={props => <IconButton label='Sun and daylight' size='sm' {...props}><Sun className='size-4' /></IconButton>}
                >
                    {() => (
                        <div className='flex flex-col gap-3'>
                            <div>
                                <div className='mb-1 flex justify-between text-[11px] text-[#bdb4a5]'><span>Time of day</span><span className='font-mono text-[#efe6d4]'>{hourLabel(sun.hour)}</span></div>
                                <Slider label='Time of day' min={5} max={19.5} step={0.25} value={sun.hour} onChange={hour => state.setSun({ hour })} />
                            </div>
                            <div>
                                <div className='mb-1 flex justify-between text-[11px] text-[#bdb4a5]'><span>Date</span><span className='font-mono text-[#efe6d4]'>{dayLabel(sun.dayOfYear)}</span></div>
                                <Slider label='Day of year' min={1} max={365} step={1} value={sun.dayOfYear} onChange={dayOfYear => state.setSun({ dayOfYear })} />
                            </div>
                            <div>
                                <div className='mb-1 flex justify-between text-[11px] text-[#bdb4a5]'><span>Site latitude</span><span className='font-mono text-[#efe6d4]'>{latitude.toFixed(1)}°</span></div>
                                <Slider label='Site latitude' min={-50} max={60} step={0.5} value={latitude} onChange={value => actions.setSite({ latitude: value })} />
                            </div>
                            <p className='text-[11px] leading-snug text-[#8d867a]'>
                                Sun azimuth {Math.round(position.azimuth)}°, elevation {Math.round(position.elevation)}°. The sun path follows the project North.
                                {position.elevation <= 0 ? ' The sun is below the horizon; lighting shows dusk.' : ''}
                            </p>
                        </div>
                    )}
                </Popover>
            </div>

            {walk && (
                <div className='pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-[#1c1b19]/90 px-3 py-2 text-[11.5px] text-[#efe6d4] shadow-lg'>
                    <Eye className='size-4 text-[#e0a043]' />
                    Walkthrough: W A S D or arrow keys to move, drag to look, Shift to walk faster, Q or Esc to exit.
                </div>
            )}
        </>
    )
}

export const Scene3D = ({ className }: { className?: string }): ReactNode => {
    const quality = useStudio(state => state.renderQuality)
    const pointerStart = useRef<{ x: number, y: number } | null>(null)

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
        const point = viewportApi.dropToPlan?.(event.clientX, event.clientY)
        if (!point) {
            state.notify('Drop the object onto the floor of the model.', 'warning')
            return
        }

        actions.addObject(assetId, state.snap ? snapToGrid(point, state.gridSize / 2) : point)
        state.setDragAsset(null)
    }

    return (
        <div
            className={cn('relative h-full w-full overflow-hidden bg-[#e8e2d6]', className)}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onPointerDown={event => {
                pointerStart.current = { x: event.clientX, y: event.clientY }
            }}
        >
            <Canvas
                key={quality}
                shadows={quality !== 'draft'}
                dpr={quality === 'draft' ? 1 : quality === 'standard' ? [1, 1.5] : [1, 2]}
                gl={{ preserveDrawingBuffer: true, antialias: true }}
                camera={{ fov: 40, near: 0.05, far: 800, position: [18, 16, 18] }}
                onPointerMissed={event => {
                    const start = pointerStart.current
                    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return
                    const state = useStudio.getState()
                    if (state.walk) return
                    state.clearSelection()
                }}
                aria-label='3D model of the property'
            >
                <SceneContent />
            </Canvas>
            <ViewportControls />
            <div className='pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded bg-[#1c1b19]/70 px-2 py-1 text-[10px] text-[#cfc6b6]'>
                <CompassIcon className='size-3' />
                Drag to orbit, right-drag to pan, scroll to zoom
            </div>
        </div>
    )
}

export default Scene3D
