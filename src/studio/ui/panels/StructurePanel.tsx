import type { ReactNode } from 'react'
import type { OpeningStyle, RoomType, WallKind } from '@/studio/model/types'
import type { Tool } from '@/studio/store/studio'

import { useState } from 'react'
import {
    BrickWall,
    DoorOpen,
    Eye,
    EyeOff,
    Fence,
    Hand,
    Layers2,
    Lock,
    MousePointer2,
    PanelTop,
    Pentagon,
    Plus,
    Ruler,
    ScanLine,
    Spline,
    SquareDashed,
    Tag,
    Trash2,
    Unlock,
    Upload,
    Wand2
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { bbox } from '@/studio/geometry/polygon'
import { DEFAULTS } from '@/studio/model/factory'
import { ROOM_TYPE_GROUPS, getRoomTypeInfo } from '@/studio/model/roomTypes'
import { formatLength } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { useActiveFloor, useStudio } from '@/studio/store/studio'
import { direction8FromBearing, ZONE_INFO } from '@/studio/vastu/directions'
import {
    Button,
    CommitInput,
    Field,
    LengthInput,
    NumberInput,
    Section,
    Select,
    Slider,
    Switch,
    ToggleRow
} from '@/studio/ui/primitives'

const TOOLS: Array<{ id: Tool, label: string, key: string, icon: ReactNode }> = [
    { id: 'select', label: 'Select', key: 'V', icon: <MousePointer2 className='size-4' /> },
    { id: 'pan', label: 'Pan', key: 'H', icon: <Hand className='size-4' /> },
    { id: 'wall', label: 'Wall', key: 'L', icon: <BrickWall className='size-4' /> },
    { id: 'room', label: 'Room', key: 'B', icon: <SquareDashed className='size-4' /> },
    { id: 'polygon', label: 'Shaped room', key: 'P', icon: <Pentagon className='size-4' /> },
    { id: 'tag', label: 'Name area', key: 'T', icon: <Tag className='size-4' /> },
    { id: 'door', label: 'Door', key: 'D', icon: <DoorOpen className='size-4' /> },
    { id: 'window', label: 'Window', key: 'N', icon: <PanelTop className='size-4' /> },
    { id: 'opening', label: 'Opening', key: 'O', icon: <Spline className='size-4' /> },
    { id: 'measure', label: 'Measure', key: 'M', icon: <Ruler className='size-4' /> },
    { id: 'plot', label: 'Plot outline', key: '', icon: <Fence className='size-4' /> }
]

export const roomTypeOptions = (): Array<{ value: RoomType, label: string, group: string }> => ROOM_TYPE_GROUPS.flatMap(group => group.types.map(type => ({ value: type, label: getRoomTypeInfo(type).label, group: group.label })))

const ToolOptions = (): ReactNode => {
    const tool = useStudio(state => state.tool)
    const options = useStudio(state => state.toolOptions)
    const units = useStudio(state => state.project.units)
    const setToolOptions = useStudio(state => state.setToolOptions)

    if (tool === 'wall' || tool === 'room' || tool === 'polygon') {
        return (
            <div className='flex flex-col gap-2.5'>
                {tool === 'wall' && (
                    <Field label='Wall type'>
                        <Select<WallKind>
                            ariaLabel='Wall type'
                            value={options.wallKind}
                            onChange={value => setToolOptions({ wallKind: value })}
                            options={[
                                { value: 'exterior', label: `Exterior (${formatLength(DEFAULTS.exteriorWall, units)})` },
                                { value: 'interior', label: `Interior (${formatLength(DEFAULTS.interiorWall, units)})` },
                                { value: 'partition', label: `Partition (${formatLength(DEFAULTS.partitionWall, units)})` },
                                { value: 'parapet', label: 'Parapet (low wall)' },
                                { value: 'compound', label: 'Compound wall' },
                                { value: 'separator', label: 'Room separator (invisible)' }
                            ]}
                        />
                    </Field>
                )}
                {(tool === 'room' || tool === 'polygon') && (
                    <Field label='Room type' hint='Rooms create their walls; shared walls are merged and the building outline becomes exterior walls.'>
                        <Select<RoomType> ariaLabel='Room type' value={options.roomType} onChange={value => setToolOptions({ roomType: value })} options={roomTypeOptions()} />
                    </Field>
                )}
                <p className='text-[11px] leading-snug text-[#8d867a]'>
                    {tool === 'wall' ? 'Snaps to wall ends, wall lines and 15° angles. Type a length while drawing and press Enter.' : tool === 'room' ? 'Drag a rectangle or click two corners. Type a size like 12x10 and press Enter.' : 'Click each corner, then click the first point or press Enter.'}
                </p>
            </div>
        )
    }

    if (tool === 'tag') {
        return (
            <Field label='Room type' hint='Click inside an area enclosed by walls to name it.'>
                <Select<RoomType> ariaLabel='Room type' value={options.roomType} onChange={value => setToolOptions({ roomType: value })} options={roomTypeOptions()} />
            </Field>
        )
    }

    if (tool === 'door') {
        return (
            <div className='grid grid-cols-2 gap-2'>
                <Field label='Style'>
                    <Select<OpeningStyle> ariaLabel='Door style' value={options.doorStyle} onChange={value => setToolOptions({ doorStyle: value })} options={[{ value: 'single', label: 'Single' }, { value: 'double', label: 'Double' }, { value: 'french', label: 'French' }, { value: 'sliding', label: 'Sliding' }]} />
                </Field>
                <Field label='Width'>
                    <LengthInput value={options.doorWidth} units={units} min={500} max={4000} onCommit={value => setToolOptions({ doorWidth: value })} ariaLabel='Door width' />
                </Field>
            </div>
        )
    }

    if (tool === 'window') {
        return (
            <div className='grid grid-cols-2 gap-2'>
                <Field label='Style'>
                    <Select<OpeningStyle> ariaLabel='Window style' value={options.windowStyle} onChange={value => setToolOptions({ windowStyle: value })} options={[{ value: 'casement', label: 'Casement' }, { value: 'fixed', label: 'Fixed' }, { value: 'sliding', label: 'Sliding' }, { value: 'ventilator', label: 'Ventilator' }]} />
                </Field>
                <Field label='Width'>
                    <LengthInput value={options.windowWidth} units={units} min={300} max={6000} onCommit={value => setToolOptions({ windowWidth: value })} ariaLabel='Window width' />
                </Field>
                <Field label='Height'>
                    <LengthInput value={options.windowHeight} units={units} min={200} max={3000} onCommit={value => setToolOptions({ windowHeight: value })} ariaLabel='Window height' />
                </Field>
                <Field label='Sill height'>
                    <LengthInput value={options.windowSill} units={units} min={0} max={2500} onCommit={value => setToolOptions({ windowSill: value })} ariaLabel='Window sill height' />
                </Field>
            </div>
        )
    }

    if (tool === 'opening') {
        return (
            <Field label='Opening width'>
                <LengthInput value={options.openingWidth} units={units} min={500} max={6000} onCommit={value => setToolOptions({ openingWidth: value })} ariaLabel='Opening width' />
            </Field>
        )
    }

    if (tool === 'measure') {
        return <ToggleRow label='Keep measurements as dimensions' checked={options.keepMeasure} onChange={value => setToolOptions({ keepMeasure: value })} />
    }

    return <p className='text-[11px] leading-snug text-[#8d867a]'>Choose a drawing tool. Every drawn element is real geometry in millimetres; measurements display in the project units.</p>
}

const FloorsSection = (): ReactNode => {
    const floors = useStudio(state => state.project.floors)
    const activeFloorId = useStudio(state => state.activeFloorId)
    const units = useStudio(state => state.project.units)
    const setActiveFloor = useStudio(state => state.setActiveFloor)
    const [copyWalls, setCopyWalls] = useState(true)
    const sorted = [...floors].sort((a, b) => b.level - a.level)

    return (
        <Section title='Floors' actions={<span className='text-[11px] text-[#8d867a]'>{floors.length}</span>}>
            <div className='flex flex-col gap-1'>
                {sorted.map(floor => (
                    <div key={floor.id} className={cn('group flex items-center gap-2 rounded-md px-2 py-1.5 ring-1', floor.id === activeFloorId ? 'bg-[#e0a043]/12 ring-[#e0a043]/40' : 'ring-transparent hover:bg-white/5')}>
                        <button type='button' onClick={() => setActiveFloor(floor.id)} className='flex min-w-0 flex-1 items-center gap-2 text-left' aria-pressed={floor.id === activeFloorId}>
                            <Layers2 className={cn('size-3.5 shrink-0', floor.id === activeFloorId ? 'text-[#f3c47a]' : 'text-[#8d867a]')} />
                            <span className='truncate text-[12px] text-[#e3dacb]'>{floor.name}</span>
                            <span className='ml-auto font-mono text-[10.5px] text-[#8d867a]'>{formatLength(floor.height, units)}</span>
                        </button>
                        {floors.length > 1 && (
                            <button type='button' onClick={() => actions.deleteFloor(floor.id)} className='rounded p-1 text-[#8d867a] opacity-0 hover:bg-white/8 hover:text-[#ff9d8f] focus-visible:opacity-100 group-hover:opacity-100' aria-label={`Delete ${floor.name}`}>
                                <Trash2 className='size-3.5' />
                            </button>
                        )}
                    </div>
                ))}
            </div>
            <div className='mt-2 flex flex-col gap-2'>
                <ToggleRow label='Copy outer walls from the floor below' checked={copyWalls} onChange={setCopyWalls} />
                <div className='flex gap-2'>
                    <Button size='sm' className='flex-1' onClick={() => actions.addFloor(copyWalls)}><Plus className='size-3.5' />Floor above</Button>
                    <Button size='sm' variant='ghost' onClick={() => actions.addBasement()}>Basement</Button>
                </div>
            </div>
        </Section>
    )
}

const SiteSection = (): ReactNode => {
    const plot = useStudio(state => state.project.site.plot)
    const setbacks = useStudio(state => state.project.site.setbacks)
    const units = useStudio(state => state.project.units)
    const northAngle = useStudio(state => state.project.site.northAngle)
    const roofStyle = useStudio(state => state.project.site.roofStyle)
    const roofColor = useStudio(state => state.project.site.roofColor)
    const box = bbox(plot)
    const isRect = plot.length === 4
    const sideDirection = (bearing: number) => ZONE_INFO[direction8FromBearing(bearing - northAngle)].label

    return (
        <Section title='Plot and site' defaultOpen={false}>
            <div className='flex flex-col gap-2.5'>
                {isRect
                    ? (
                        <div className='grid grid-cols-2 gap-2'>
                            <Field label='Plot width'>
                                <LengthInput value={box.maxX - box.minX} units={units} min={1000} max={500000} onCommit={value => actions.setPlotRect(value, box.maxY - box.minY)} ariaLabel='Plot width' />
                            </Field>
                            <Field label='Plot depth'>
                                <LengthInput value={box.maxY - box.minY} units={units} min={1000} max={500000} onCommit={value => actions.setPlotRect(box.maxX - box.minX, value)} ariaLabel='Plot depth' />
                            </Field>
                        </div>
                    )
                    : <p className='text-[11px] text-[#8d867a]'>Irregular plot with {plot.length} corners. Redraw it with the plot outline tool.</p>}
                <p className='text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#9d968a]'>Setbacks (guide lines)</p>
                <div className='grid grid-cols-2 gap-2'>
                    <Field label={`Top (${sideDirection(0)})`}>
                        <LengthInput value={setbacks.top} units={units} onCommit={value => actions.setSetbacks({ top: value })} ariaLabel='Top setback' />
                    </Field>
                    <Field label={`Bottom (${sideDirection(180)})`}>
                        <LengthInput value={setbacks.bottom} units={units} onCommit={value => actions.setSetbacks({ bottom: value })} ariaLabel='Bottom setback' />
                    </Field>
                    <Field label={`Left (${sideDirection(270)})`}>
                        <LengthInput value={setbacks.left} units={units} onCommit={value => actions.setSetbacks({ left: value })} ariaLabel='Left setback' />
                    </Field>
                    <Field label={`Right (${sideDirection(90)})`}>
                        <LengthInput value={setbacks.right} units={units} onCommit={value => actions.setSetbacks({ right: value })} ariaLabel='Right setback' />
                    </Field>
                </div>
                <div className='grid grid-cols-2 gap-2'>
                    <Field label='Roof style'>
                        <Select ariaLabel='Roof style' value={roofStyle} onChange={value => actions.setSite({ roofStyle: value })} options={[{ value: 'flat', label: 'Flat' }, { value: 'parapet', label: 'Flat with parapet' }, { value: 'hip', label: 'Hip' }, { value: 'gable', label: 'Gable' }]} />
                    </Field>
                    <Field label='Roof colour'>
                        <input type='color' aria-label='Roof colour' value={roofColor} onChange={event => actions.setSite({ roofColor: event.target.value })} className='h-7 w-full cursor-pointer rounded-md border border-white/10 bg-black/25' />
                    </Field>
                </div>
                <div className='flex flex-wrap gap-2'>
                    <Button size='sm' onClick={() => actions.addCompoundWall()}><Fence className='size-3.5' />Compound wall</Button>
                    <Button size='sm' variant='ghost' onClick={() => actions.autoClassifyWalls()}><Wand2 className='size-3.5' />Classify walls</Button>
                </div>
            </div>
        </Section>
    )
}

const UnderlaySection = (): ReactNode => {
    const floor = useActiveFloor()
    const underlay = floor.underlay
    const state = useStudio.getState()

    return (
        <Section title='Uploaded plan' defaultOpen={Boolean(underlay)}>
            {!underlay && (
                <div className='flex flex-col gap-2'>
                    <p className='text-[11.5px] leading-snug text-[#a8a093]'>Upload a JPG, PNG, PDF, SVG or DXF plan, calibrate it with a known length, then trace or detect the walls.</p>
                    <Button size='sm' variant='primary' onClick={() => state.openDialog({ type: 'upload' })}><Upload className='size-3.5' />Upload a plan</Button>
                </div>
            )}
            {underlay && (
                <div className='flex flex-col gap-2.5'>
                    <div className='flex items-center justify-between gap-2'>
                        <span className='truncate text-[12px] text-[#e3dacb]' title={underlay.fileName}>{underlay.fileName}</span>
                        <div className='flex items-center gap-1'>
                            <button type='button' className='rounded p-1 text-[#bdb4a5] hover:bg-white/8' onClick={() => actions.patchUnderlay({ visible: !underlay.visible })} aria-label={underlay.visible ? 'Hide plan' : 'Show plan'}>
                                {underlay.visible ? <Eye className='size-3.5' /> : <EyeOff className='size-3.5' />}
                            </button>
                            <button type='button' className='rounded p-1 text-[#bdb4a5] hover:bg-white/8' onClick={() => actions.patchUnderlay({ locked: !underlay.locked })} aria-label={underlay.locked ? 'Unlock plan' : 'Lock plan'}>
                                {underlay.locked ? <Lock className='size-3.5' /> : <Unlock className='size-3.5' />}
                            </button>
                        </div>
                    </div>
                    <p className={cn('rounded-md px-2 py-1.5 text-[11px] leading-snug', underlay.calibrated ? 'bg-[#4caf7a]/12 text-[#8fdcb0]' : 'bg-[#e3b341]/12 text-[#f2cd6e]')}>
                        {underlay.calibrated ? 'Calibrated to real measurements.' : 'Not calibrated yet: scale is only an estimate. Measure a known length to calibrate.'}
                        {underlay.localOnly ? ' Kept for this session only.' : ''}
                    </p>
                    <Field label={`Opacity ${Math.round(underlay.opacity * 100)}%`}>
                        <Slider label='Plan opacity' min={0.1} max={1} step={0.05} value={underlay.opacity} onChange={value => useStudio.getState().liveFloor(draft => { if (draft.underlay) draft.underlay.opacity = value })} />
                    </Field>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Rotation'>
                            <NumberInput value={underlay.rotation} min={-180} max={180} suffix='°' onCommit={value => actions.patchUnderlay({ rotation: value })} ariaLabel='Plan rotation' />
                        </Field>
                        <Field label='Scale (mm per px)'>
                            <NumberInput value={underlay.scale} min={0.001} max={10000} decimals={3} onCommit={value => actions.patchUnderlay({ scale: value })} ariaLabel='Plan scale' />
                        </Field>
                    </div>
                    <div className='grid grid-cols-2 gap-2'>
                        <Button size='sm' variant={underlay.calibrated ? 'secondary' : 'primary'} onClick={() => state.setTool('calibrate')}><Ruler className='size-3.5' />Calibrate</Button>
                        <Button size='sm' disabled={underlay.kind !== 'image' || !underlay.src} onClick={() => state.openDialog({ type: 'detect-walls' })}><ScanLine className='size-3.5' />Detect walls</Button>
                    </div>
                    <Button size='sm' variant='ghost' onClick={() => actions.setUnderlay(null)}><Trash2 className='size-3.5' />Remove plan</Button>
                </div>
            )}
        </Section>
    )
}

const FloorSettings = (): ReactNode => {
    const floor = useActiveFloor()
    const units = useStudio(state => state.project.units)

    return (
        <Section title='Active floor' defaultOpen={false}>
            <div className='flex flex-col gap-2.5'>
                <Field label='Name'>
                    <CommitInput value={floor.name} onCommit={value => actions.updateFloor(floor.id, { name: value })} ariaLabel='Floor name' />
                </Field>
                <div className='grid grid-cols-2 gap-2'>
                    <Field label='Floor height'>
                        <LengthInput value={floor.height} units={units} min={2100} max={12000} onCommit={value => actions.updateFloor(floor.id, { height: value })} ariaLabel='Floor height' />
                    </Field>
                    <Field label='Slab'>
                        <LengthInput value={floor.slabThickness} units={units} min={50} max={600} onCommit={value => actions.updateFloor(floor.id, { slabThickness: value })} ariaLabel='Slab thickness' />
                    </Field>
                </div>
                <div className='flex items-center justify-between text-[11.5px] text-[#a8a093]'>
                    <span>{floor.walls.length} walls, {floor.rooms.length} rooms, {floor.openings.length} openings</span>
                </div>
            </div>
        </Section>
    )
}

export const StructurePanel = (): ReactNode => {
    const tool = useStudio(state => state.tool)
    const setTool = useStudio(state => state.setTool)
    const viewMode = useStudio(state => state.viewMode)
    const snap = useStudio(state => state.snap)

    return (
        <div>
            <Section title='Drawing tools'>
                <div className='grid grid-cols-4 gap-1'>
                    {TOOLS.map(entry => (
                        <button
                            key={entry.id}
                            type='button'
                            onClick={() => {
                                setTool(entry.id)
                                if (entry.id !== 'select' && entry.id !== 'pan' && viewMode === '3d') useStudio.getState().setViewMode('split')
                            }}
                            className={cn(
                                'flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[10.5px] leading-tight ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]',
                                tool === entry.id ? 'bg-[#e0a043]/15 text-[#f3c47a] ring-[#e0a043]/45' : 'text-[#cfc6b6] ring-white/[0.06] hover:bg-white/6'
                            )}
                            aria-pressed={tool === entry.id}
                            title={entry.key ? `${entry.label} (${entry.key})` : entry.label}
                        >
                            {entry.icon}
                            <span className='text-center'>{entry.label}</span>
                        </button>
                    ))}
                </div>
                <div className='mt-3 rounded-md bg-black/20 p-2.5'>
                    <ToolOptions />
                </div>
                <div className='mt-2 flex items-center justify-between text-[11.5px] text-[#a8a093]'>
                    <span>Snap to grid and geometry</span>
                    <Switch checked={snap} onChange={value => useStudio.getState().setGrid({ snap: value })} label='Snap to grid and geometry' />
                </div>
            </Section>
            <FloorsSection />
            <FloorSettings />
            <UnderlaySection />
            <SiteSection />
        </div>
    )
}
