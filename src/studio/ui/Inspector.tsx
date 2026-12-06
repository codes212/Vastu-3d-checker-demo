import type { ReactNode } from 'react'
import type {
    Dimension,
    Floor,
    Opening,
    OpeningStyle,
    PlacedObject,
    Project,
    Room,
    RoomType,
    Wall,
    WallKind
} from '@/studio/model/types'

import { useEffect, useRef } from 'react'
import {
    AlignCenterHorizontal,
    AlignCenterVertical,
    AlignEndHorizontal,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignStartVertical,
    Copy,
    Crosshair,
    Eye,
    EyeOff,
    Group,
    Lock,
    RotateCw,
    Trash2,
    Ungroup,
    Unlock
} from 'lucide-react'
import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox } from '@/studio/geometry/polygon'
import { add, normalize, scale, sub } from '@/studio/geometry/vec'
import { wallLength } from '@/studio/geometry/walls'
import { MATERIAL_PRESETS, PAINT_SWATCHES } from '@/studio/model/materials'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { formatArea, formatLength, UNIT_OPTIONS } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { useActiveFloor, useStudio } from '@/studio/store/studio'
import { direction16Label, ZONE_INFO, zoneLabel } from '@/studio/vastu/directions'
import { analyseProject } from '@/studio/vastu/engine'
import { BASIS_LABELS, SEVERITY_LABELS } from '@/studio/vastu/rules'
import { roomTypeOptions } from '@/studio/ui/panels/StructurePanel'
import {
    Badge,
    Button,
    ColorField,
    CommitInput,
    Field,
    IconButton,
    LengthInput,
    NumberInput,
    Section,
    Select,
    Switch,
    ToggleRow
} from '@/studio/ui/primitives'

const severityTone = (severity: string) => severity === 'major' ? 'major' : severity === 'moderate' ? 'moderate' : 'minor'

const FindingList = ({ subjectId }: { subjectId: string }): ReactNode => {
    const project = useStudio(state => state.project)
    const findings = analyseProject(project).findings.filter(finding => finding.subject.id === subjectId)

    if (!findings.length) return <p className='text-[11px] text-[#8fdcb0]'>No findings for this item in the current rule set.</p>

    return (
        <ul className='flex flex-col gap-1.5'>
            {findings.map(finding => (
                <li key={finding.id} className='rounded-md bg-black/20 p-2'>
                    <div className='flex items-center gap-1.5'>
                        <Badge tone={severityTone(finding.severity)}>{SEVERITY_LABELS[finding.severity]}</Badge>
                        <span className='text-[11.5px] font-medium text-[#e3dacb]'>{finding.ruleName}</span>
                    </div>
                    <p className='mt-1 text-[11px] leading-snug text-[#a8a093]'>{finding.message}</p>
                </li>
            ))}
        </ul>
    )
}

const ItemActions = ({ kind, id, locked, hidden }: { kind: 'wall' | 'object' | 'room' | 'opening' | 'dimension', id: string, locked?: boolean, hidden?: boolean }): ReactNode => {
    const state = useStudio.getState()
    const item = { kind, id }

    return (
        <div className='flex items-center gap-0.5'>
            {(kind === 'object' || kind === 'wall') && <IconButton label='Duplicate' shortcut='Ctrl D' size='sm' onClick={() => actions.duplicateSelection()}><Copy className='size-3.5' /></IconButton>}
            {kind !== 'dimension' && <IconButton label={locked ? 'Unlock' : 'Lock'} size='sm' onClick={() => actions.setLocked([item], !locked)}>{locked ? <Unlock className='size-3.5' /> : <Lock className='size-3.5' />}</IconButton>}
            {(kind === 'object' || kind === 'wall') && <IconButton label={hidden ? 'Show' : 'Hide'} size='sm' onClick={() => actions.setHidden([item], !hidden)}>{hidden ? <Eye className='size-3.5' /> : <EyeOff className='size-3.5' />}</IconButton>}
            <IconButton label='Focus in 3D' size='sm' onClick={() => state.requestCamera('focus')}><Crosshair className='size-3.5' /></IconButton>
            <IconButton label='Delete' shortcut='Del' size='sm' onClick={() => actions.deleteItems([item])}><Trash2 className='size-3.5' /></IconButton>
        </div>
    )
}

const ProjectProperties = ({ project, floor }: { project: Project, floor: Floor }): ReactNode => {
    const geometry = getFloorGeometry(floor)
    const plot = bbox(project.site.plot)
    const builtUp = Array.from(geometry.rooms.values()).reduce((sum, room) => sum + room.area, 0)

    return (
        <>
            <Section title='Design'>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Name'>
                        <CommitInput value={project.name} onCommit={actions.renameProject} ariaLabel='Design name' />
                    </Field>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Property type'>
                            <Select
                                ariaLabel='Property type'
                                value={project.propertyType}
                                onChange={value => useStudio.getState().commit(draft => {
                                    draft.propertyType = value
                                })}
                                options={['custom', '1bhk', '2bhk', '3bhk', '4bhk', 'house', 'villa', 'apartment', 'office', 'shop', 'commercial', 'industrial', 'irregular'].map(value => ({ value: value as Project['propertyType'], label: value === 'custom' ? 'Custom' : value.length <= 4 ? value.toUpperCase() : value[0].toUpperCase() + value.slice(1) }))}
                            />
                        </Field>
                        <Field label='Units'>
                            <Select ariaLabel='Units' value={project.units} onChange={value => actions.setUnits(value)} options={UNIT_OPTIONS.map(option => ({ value: option.value, label: option.label }))} />
                        </Field>
                    </div>
                </div>
            </Section>
            <Section title='Summary'>
                <dl className='grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]'>
                    <dt className='text-[#8d867a]'>Plot</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{formatLength(plot.maxX - plot.minX, project.units)} × {formatLength(plot.maxY - plot.minY, project.units)}</dd>
                    <dt className='text-[#8d867a]'>Plot area</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{formatArea((plot.maxX - plot.minX) * (plot.maxY - plot.minY), project.units)}</dd>
                    <dt className='text-[#8d867a]'>{floor.name} rooms</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{floor.rooms.length}</dd>
                    <dt className='text-[#8d867a]'>Room area</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{formatArea(builtUp, project.units)}</dd>
                    <dt className='text-[#8d867a]'>Walls</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{floor.walls.length}</dd>
                    <dt className='text-[#8d867a]'>Objects</dt>
                    <dd className='text-right font-mono text-[#e3dacb]'>{floor.objects.length}</dd>
                </dl>
                <p className='mt-2 text-[10.5px] leading-snug text-[#7d766b]'>Room areas are measured to wall centrelines.</p>
            </Section>
            <Section title='Getting started' defaultOpen={floor.walls.length === 0}>
                <ol className='flex list-decimal flex-col gap-1.5 pl-4 text-[11.5px] leading-snug text-[#bdb4a5]'>
                    <li>Draw rooms with the room tool (B) or walls with the wall tool (L), or upload a plan.</li>
                    <li>Set North with the compass, then add doors (D) and windows (N). Mark the main entrance.</li>
                    <li>Drag furniture and Vastu objects from the library into the plan or the 3D view.</li>
                    <li>Turn on zones (Z) and open the analysis to see findings and suggested corrections.</li>
                </ol>
            </Section>
        </>
    )
}

const RoomProperties = ({ room, floor, project }: { room: Room, floor: Floor, project: Project }): ReactNode => {
    const geometry = getFloorGeometry(floor).rooms.get(room.id)
    const analysis = analyseProject(project)
    const info = analysis.rooms[room.id]
    const nameRef = useRef<HTMLInputElement | null>(null)
    const box = geometry?.bbox

    useEffect(() => {
        const focus = () => nameRef.current?.focus()
        window.addEventListener('vs-focus-name', focus)
        return () => window.removeEventListener('vs-focus-name', focus)
    }, [])

    return (
        <>
            <Section title='Room' actions={<ItemActions kind='room' id={room.id} locked={room.locked} />}>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Name'>
                        <CommitInput inputRef={element => {
                            nameRef.current = element
                        }} value={room.name} onCommit={value => actions.updateRoom(room.id, { name: value.trim() || room.name })} ariaLabel='Room name' />
                    </Field>
                    <Field label='Function'>
                        <Select<RoomType> ariaLabel='Room function' value={room.type} onChange={value => actions.setRoomType(room.id, value)} options={roomTypeOptions()} />
                    </Field>
                    {geometry?.polygon
                        ? (
                            <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px]'>
                                <dt className='text-[#8d867a]'>Area</dt>
                                <dd className='text-right font-mono text-[#e3dacb]'>{formatArea(geometry.area, project.units)}</dd>
                                {box && (
                                    <>
                                        <dt className='text-[#8d867a]'>Extent</dt>
                                        <dd className='text-right font-mono text-[#e3dacb]'>{formatLength(box.maxX - box.minX, project.units)} × {formatLength(box.maxY - box.minY, project.units)}</dd>
                                    </>
                                )}
                            </dl>
                        )
                        : <p className='rounded-md bg-[#d9574a]/12 p-2 text-[11px] leading-snug text-[#ff9d8f]'>This label is not inside an area enclosed by walls. Close the walls around it or move the label.</p>}
                </div>
            </Section>
            <Section title='Vastu zone'>
                {info?.zone
                    ? (
                        <div className='flex flex-col gap-2'>
                            <div className='flex items-center gap-2'>
                                <span className='flex h-6 min-w-[32px] items-center justify-center rounded px-1.5 text-[11px] font-bold text-white' style={{ background: ZONE_INFO[info.zone].color }}>{info.zone}</span>
                                <div>
                                    <p className='text-[12px] font-medium text-[#efe6d4]'>{zoneLabel(info.zone)}</p>
                                    <p className='text-[10.5px] text-[#8d867a]'>{ZONE_INFO[info.zone].sanskrit}, governed by {ZONE_INFO[info.zone].dikpala}</p>
                                </div>
                            </div>
                            <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]'>
                                <dt className='text-[#8d867a]'>Bearing from centre</dt>
                                <dd className='text-right font-mono text-[#e3dacb]'>{info.bearing !== null ? `${Math.round(info.bearing)}°` : '-'}</dd>
                                <dt className='text-[#8d867a]'>16 divisions</dt>
                                <dd className='text-right text-[#e3dacb]'>{info.direction16 ? direction16Label(info.direction16 as Parameters<typeof direction16Label>[0]) : '-'}</dd>
                                <dt className='text-[#8d867a]'>32 sectors</dt>
                                <dd className='text-right font-mono text-[#e3dacb]'>{info.sector32 ?? '-'}</dd>
                                <dt className='text-[#8d867a]'>On Brahmasthan</dt>
                                <dd className='text-right font-mono text-[#e3dacb]'>{Math.round(info.centreShare * 100)}%</dd>
                            </dl>
                            {info.distribution.length > 1 && (
                                <div className='flex h-2 overflow-hidden rounded-full' title='Share of the room in each zone'>
                                    {info.distribution.map(entry => <span key={entry.zone} style={{ width: `${entry.share * 100}%`, background: ZONE_INFO[entry.zone].color }} title={`${zoneLabel(entry.zone)} ${Math.round(entry.share * 100)}%`} />)}
                                </div>
                            )}
                            <FindingList subjectId={room.id} />
                        </div>
                    )
                    : <p className='text-[11px] text-[#8d867a]'>Zone appears once the room is enclosed.</p>}
            </Section>
            <Section title='Finishes' defaultOpen={false}>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Floor finish'>
                        <Select
                            ariaLabel='Floor finish'
                            value={room.floorMaterial.materialId ?? ''}
                            onChange={value => actions.paintRoom(room.id, { floor: { color: MATERIAL_PRESETS.find(preset => preset.id === value)?.color ?? room.floorMaterial.color, materialId: value || null } })}
                            options={MATERIAL_PRESETS.filter(preset => preset.surfaces.includes('floor')).map(preset => ({ value: preset.id, label: preset.name }))}
                        />
                    </Field>
                    <Field label='Wall paint (all walls of this room)'>
                        <ColorField label='Room wall colour' value={'#f2ead9'} swatches={PAINT_SWATCHES} onChange={value => actions.paintRoom(room.id, { wall: { color: value, materialId: null } })} />
                    </Field>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Ceiling'>
                            <Select ariaLabel='Ceiling type' value={room.ceilingType} onChange={value => actions.updateRoom(room.id, { ceilingType: value })} options={[{ value: 'flat', label: 'Flat' }, { value: 'false-ceiling', label: 'False ceiling' }, { value: 'none', label: 'None (open)' }]} />
                        </Field>
                        <Field label='Ceiling colour'>
                            <input type='color' aria-label='Ceiling colour' value={room.ceilingColor} onChange={event => actions.updateRoom(room.id, { ceilingColor: event.target.value })} className='h-7 w-full cursor-pointer rounded-md border border-white/10 bg-black/25' />
                        </Field>
                    </div>
                    <p className='text-[10.5px] text-[#7d766b]'>More finishes and Vastu colour suggestions are in the Materials panel.</p>
                </div>
            </Section>
        </>
    )
}

const WallProperties = ({ wall, floor, project }: { wall: Wall, floor: Floor, project: Project }): ReactNode => {
    const length = wallLength(wall)
    const openings = floor.openings.filter(opening => opening.wallId === wall.id)

    return (
        <>
            <Section title='Wall' actions={<ItemActions kind='wall' id={wall.id} locked={wall.locked} hidden={wall.hidden} />}>
                <div className='flex flex-col gap-2.5'>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Length'>
                            <LengthInput value={length} units={project.units} min={100} max={200000} onCommit={value => {
                                const direction = normalize(sub(wall.b, wall.a))
                                const b = add(wall.a, scale(direction, value))
                                useStudio.getState().commitFloor(draft => {
                                    const target = draft.walls.find(entry => entry.id === wall.id)
                                    if (!target) return
                                    for (const other of draft.walls) {
                                        if (other.id === wall.id) continue
                                        if (Math.hypot(other.a.x - wall.b.x, other.a.y - wall.b.y) <= 3) other.a = { x: Math.round(b.x), y: Math.round(b.y) }
                                        if (Math.hypot(other.b.x - wall.b.x, other.b.y - wall.b.y) <= 3) other.b = { x: Math.round(b.x), y: Math.round(b.y) }
                                    }
                                    target.b = { x: Math.round(b.x), y: Math.round(b.y) }
                                })
                            }} ariaLabel='Wall length' />
                        </Field>
                        <Field label='Thickness'>
                            <LengthInput value={wall.thickness} units={project.units} min={10} max={1000} onCommit={value => actions.updateWall(wall.id, { thickness: value })} ariaLabel='Wall thickness' />
                        </Field>
                    </div>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Type'>
                            <Select<WallKind> ariaLabel='Wall type' value={wall.kind} onChange={value => actions.updateWall(wall.id, { kind: value })} options={[{ value: 'exterior', label: 'Exterior' }, { value: 'interior', label: 'Interior' }, { value: 'partition', label: 'Partition' }, { value: 'parapet', label: 'Parapet' }, { value: 'compound', label: 'Compound' }, { value: 'separator', label: 'Separator' }]} />
                        </Field>
                        <Field label='Height'>
                            <LengthInput value={wall.height ?? floor.height} units={project.units} min={300} max={12000} onCommit={value => actions.updateWall(wall.id, { height: Math.abs(value - floor.height) < 1 ? null : value })} ariaLabel='Wall height' />
                        </Field>
                    </div>
                    <p className='text-[10.5px] leading-snug text-[#7d766b]'>Changing the length moves the far end and keeps connected walls attached. Drag endpoints on the plan for full control; double-click a wall to split it.</p>
                </div>
            </Section>
            <Section title='Faces' defaultOpen={false}>
                <div className='flex flex-col gap-3'>
                    <Field label='Face A colour'>
                        <ColorField label='Face A colour' value={wall.sideA.color} swatches={PAINT_SWATCHES.slice(0, 9)} onChange={value => actions.paintWallSide(wall.id, 'A', { color: value, materialId: null })} />
                    </Field>
                    <Field label='Face B colour'>
                        <ColorField label='Face B colour' value={wall.sideB.color} swatches={PAINT_SWATCHES.slice(0, 9)} onChange={value => actions.paintWallSide(wall.id, 'B', { color: value, materialId: null })} />
                    </Field>
                </div>
            </Section>
            <Section title={`Openings (${openings.length})`} defaultOpen={openings.length > 0}>
                {!openings.length && <p className='text-[11px] text-[#8d867a]'>Use the door or window tool to add openings to this wall.</p>}
                <ul className='flex flex-col gap-1'>
                    {openings.map(opening => (
                        <li key={opening.id}>
                            <button type='button' onClick={() => useStudio.getState().select([{ kind: 'opening', id: opening.id }])} className='w-full rounded-md px-2 py-1 text-left text-[11.5px] text-[#d8cfbf] hover:bg-white/6'>
                                {opening.kind === 'window' ? 'Window' : opening.isMainEntrance ? 'Main entrance' : opening.kind === 'gate' ? 'Gate' : opening.kind === 'opening' ? 'Opening' : 'Door'}, {formatLength(opening.width, project.units)}
                            </button>
                        </li>
                    ))}
                </ul>
            </Section>
        </>
    )
}

const OpeningProperties = ({ opening, floor, project }: { opening: Opening, floor: Floor, project: Project }): ReactNode => {
    const wall = floor.walls.find(entry => entry.id === opening.wallId)
    const length = wall ? wallLength(wall) : 0
    const analysis = analyseProject(project)
    const entrance = analysis.entrances.find(entry => entry.openingId === opening.id)
    const isDoor = opening.kind === 'door'

    return (
        <>
            <Section title={opening.kind === 'window' ? 'Window' : opening.kind === 'gate' ? 'Gate' : opening.kind === 'opening' ? 'Opening' : 'Door'} actions={<ItemActions kind='opening' id={opening.id} locked={opening.locked} />}>
                <div className='flex flex-col gap-2.5'>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Type'>
                            <Select ariaLabel='Opening type' value={opening.kind} onChange={value => actions.updateOpening(opening.id, value === 'window' ? { kind: value, sill: 900, height: 1200, style: 'casement' } : { kind: value, sill: 0, height: value === 'gate' ? 1500 : 2100, style: value === 'opening' ? 'arch' : value === 'gate' ? 'gate-double' : 'single' })} options={[{ value: 'door', label: 'Door' }, { value: 'window', label: 'Window' }, { value: 'opening', label: 'Open passage' }, { value: 'gate', label: 'Gate' }]} />
                        </Field>
                        <Field label='Style'>
                            <Select<OpeningStyle> ariaLabel='Opening style' value={opening.style} onChange={value => actions.updateOpening(opening.id, { style: value })} options={opening.kind === 'window'
                                ? [{ value: 'casement', label: 'Casement' }, { value: 'fixed', label: 'Fixed' }, { value: 'sliding', label: 'Sliding' }, { value: 'ventilator', label: 'Ventilator' }]
                                : [{ value: 'single', label: 'Single leaf' }, { value: 'double', label: 'Double leaf' }, { value: 'french', label: 'French' }, { value: 'sliding', label: 'Sliding' }, { value: 'arch', label: 'Arch (no leaf)' }, { value: 'gate-double', label: 'Gate' }]} />
                        </Field>
                    </div>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='Width'>
                            <LengthInput value={opening.width} units={project.units} min={300} max={Math.max(400, length - 100)} onCommit={value => actions.updateOpening(opening.id, { width: value })} ariaLabel='Opening width' />
                        </Field>
                        <Field label='Height'>
                            <LengthInput value={opening.height} units={project.units} min={200} max={6000} onCommit={value => actions.updateOpening(opening.id, { height: value })} ariaLabel='Opening height' />
                        </Field>
                        <Field label='Sill'>
                            <LengthInput value={opening.sill} units={project.units} min={0} max={3000} onCommit={value => actions.updateOpening(opening.id, { sill: value })} ariaLabel='Sill height' />
                        </Field>
                        <Field label='From wall start'>
                            <LengthInput value={opening.offset} units={project.units} min={0} max={length} onCommit={value => actions.updateOpening(opening.id, { offset: value })} ariaLabel='Distance from wall start' />
                        </Field>
                    </div>
                    {opening.kind !== 'window' && opening.style !== 'arch' && (
                        <div className='flex gap-2'>
                            <Button size='sm' className='flex-1' onClick={() => actions.updateOpening(opening.id, { swing: opening.swing === 'A' ? 'B' : 'A' })}>Flip swing</Button>
                            <Button size='sm' className='flex-1' onClick={() => actions.updateOpening(opening.id, { hinge: opening.hinge === 'start' ? 'end' : 'start' })}>Flip hinge</Button>
                        </div>
                    )}
                    <Field label='Frame colour'>
                        <ColorField label='Frame colour' value={opening.frameColor} swatches={['#6b4b31', '#4a3020', '#2f2d2a', '#f2ede3', '#8a6a4a', '#5b4a3a']} onChange={value => actions.updateOpening(opening.id, { frameColor: value })} />
                    </Field>
                </div>
            </Section>
            {isDoor && (
                <Section title='Main entrance'>
                    <div className='flex flex-col gap-2'>
                        <div className='flex items-center justify-between gap-2'>
                            <span className='text-[12px] text-[#e3dacb]'>This is the main entrance</span>
                            <Switch checked={Boolean(opening.isMainEntrance)} onChange={value => actions.setMainEntrance(opening.id, value)} label='Main entrance' />
                        </div>
                        {entrance && (
                            <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]'>
                                <dt className='text-[#8d867a]'>Zone</dt>
                                <dd className='text-right text-[#e3dacb]'>{zoneLabel(entrance.zone)}</dd>
                                <dt className='text-[#8d867a]'>Bearing</dt>
                                <dd className='text-right font-mono text-[#e3dacb]'>{Math.round(entrance.bearing)}°</dd>
                                {entrance.pada && (
                                    <>
                                        <dt className='text-[#8d867a]'>Outer pada</dt>
                                        <dd className='text-right text-[#e3dacb]'>{entrance.pada.side}{entrance.pada.index}, {entrance.pada.name}</dd>
                                    </>
                                )}
                            </dl>
                        )}
                        <p className='text-[10.5px] leading-snug text-[#7d766b]'>Entrance rules use the main entrance only. The pada follows the 81-pada outer ring, numbered clockwise on each side; its rating differs between schools and is shown for reference.</p>
                        <FindingList subjectId={opening.id} />
                    </div>
                </Section>
            )}
        </>
    )
}

const ObjectProperties = ({ object, project }: { object: PlacedObject, floor: Floor, project: Project }): ReactNode => {
    const asset = getAsset(object.assetId)
    const analysis = analyseProject(project)
    const info = analysis.objects[object.id]
    const units = project.units

    const update = (patch: Partial<PlacedObject>) => actions.updateObject(object.id, patch)

    return (
        <>
            <Section title={asset?.name ?? 'Object'} actions={<ItemActions kind='object' id={object.id} locked={object.locked} hidden={object.hidden} />}>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Label'>
                        <CommitInput value={object.name} onCommit={value => update({ name: value.trim() || object.name })} ariaLabel='Object label' />
                    </Field>
                    <div className='grid grid-cols-2 gap-2'>
                        <Field label='X'>
                            <LengthInput value={object.position.x} units={units} min={-1e6} max={1e6} onCommit={value => update({ position: { ...object.position, x: value } })} ariaLabel='X position' />
                        </Field>
                        <Field label='Y'>
                            <LengthInput value={object.position.y} units={units} min={-1e6} max={1e6} onCommit={value => update({ position: { ...object.position, y: value } })} ariaLabel='Y position' />
                        </Field>
                        <Field label='Elevation (Z)'>
                            <LengthInput value={object.elevation} units={units} min={0} max={20000} onCommit={value => update({ elevation: value })} ariaLabel='Elevation' />
                        </Field>
                        <Field label='Rotation'>
                            <div className='flex gap-1'>
                                <NumberInput value={object.rotation} min={-360} max={720} suffix='°' onCommit={value => update({ rotation: ((value % 360) + 360) % 360 })} ariaLabel='Rotation in degrees' className='flex-1' />
                                <IconButton label='Rotate 90 degrees' shortcut='Shift R' size='sm' onClick={() => update({ rotation: (object.rotation + 90) % 360 })}><RotateCw className='size-3.5' /></IconButton>
                            </div>
                        </Field>
                    </div>
                    <div className='grid grid-cols-3 gap-2'>
                        <Field label='Width'>
                            <LengthInput value={object.size.w} units={units} min={20} max={50000} disabled={asset ? !asset.resizable.w : false} onCommit={value => update({ size: { ...object.size, w: value } })} ariaLabel='Width' />
                        </Field>
                        <Field label='Depth'>
                            <LengthInput value={object.size.d} units={units} min={2} max={50000} disabled={asset ? !asset.resizable.d : false} onCommit={value => update({ size: { ...object.size, d: value } })} ariaLabel='Depth' />
                        </Field>
                        <Field label='Height'>
                            <LengthInput value={object.size.h} units={units} min={2} max={20000} disabled={asset ? !asset.resizable.h : false} onCommit={value => update({ size: { ...object.size, h: value } })} ariaLabel='Height' />
                        </Field>
                    </div>
                    {asset && asset.size.w !== object.size.w && (
                        <Button size='xs' variant='ghost' onClick={() => update({ size: { ...asset.size } })}>Reset to default size</Button>
                    )}
                </div>
            </Section>
            {asset && asset.slots.length > 0 && (
                <Section title='Materials and colours' defaultOpen={false}>
                    <div className='flex flex-col gap-3'>
                        {asset.slots.map(slotDef => (
                            <Field key={slotDef.id} label={slotDef.label}>
                                <ColorField label={slotDef.label} value={object.materials[slotDef.id] ?? slotDef.color} swatches={PAINT_SWATCHES.slice(0, 12)} onChange={value => actions.setObjectMaterial([object.id], slotDef.id, value)} />
                            </Field>
                        ))}
                    </div>
                </Section>
            )}
            <Section title='Vastu'>
                <div className='flex flex-col gap-2'>
                    {info && (
                        <dl className='grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]'>
                            <dt className='text-[#8d867a]'>Zone in the home</dt>
                            <dd className='text-right text-[#e3dacb]'>{zoneLabel(info.zone)}</dd>
                            <dt className='text-[#8d867a]'>Zone in its room</dt>
                            <dd className='text-right text-[#e3dacb]'>{info.roomZone ? zoneLabel(info.roomZone) : 'Outside rooms'}</dd>
                            <dt className='text-[#8d867a]'>Front faces</dt>
                            <dd className='text-right text-[#e3dacb]'>{ZONE_INFO[info.front].label}</dd>
                            <dt className='text-[#8d867a]'>Back faces</dt>
                            <dd className='text-right text-[#e3dacb]'>{ZONE_INFO[info.back].label}</dd>
                        </dl>
                    )}
                    {asset?.vastu && (
                        <div className='flex flex-col gap-1.5 rounded-md bg-black/20 p-2'>
                            <Badge tone='accent' className='self-start'>{BASIS_LABELS[asset.vastu.basis]}</Badge>
                            <p className='text-[11px] leading-snug text-[#e3dacb]'>{asset.vastu.interpretation}</p>
                            <p className='text-[11px] leading-snug text-[#bdb4a5]'><span className='font-semibold text-[#d8cfbf]'>Guidance: </span>{asset.vastu.guidance}</p>
                            <p className='text-[10.5px] leading-snug text-[#8d867a]'><span className='font-semibold'>Variation: </span>{asset.vastu.variance}</p>
                            <p className='text-[10.5px] leading-snug text-[#8d867a]'><span className='font-semibold'>Source: </span>{asset.vastu.source}</p>
                            {asset.vastu.warnings?.map(warning => <p key={warning} className='text-[10.5px] leading-snug text-[#f2cd6e]'>{warning}</p>)}
                        </div>
                    )}
                    <FindingList subjectId={object.id} />
                </div>
            </Section>
            {asset && (
                <Section title='Asset' defaultOpen={false}>
                    <p className='text-[11px] leading-snug text-[#bdb4a5]'>{asset.description}</p>
                    <p className='mt-1.5 text-[10.5px] leading-snug text-[#7d766b]'>{asset.license}</p>
                </Section>
            )}
        </>
    )
}

const DimensionProperties = ({ dimension, project }: { dimension: Dimension, project: Project }): ReactNode => (
    <Section title='Dimension' actions={<ItemActions kind='dimension' id={dimension.id} />}>
        <div className='flex flex-col gap-2.5'>
            <p className='font-mono text-[13px] text-[#efe6d4]'>{formatLength(Math.hypot(dimension.b.x - dimension.a.x, dimension.b.y - dimension.a.y), project.units, { precise: true })}</p>
            <Field label='Custom label'>
                <CommitInput value={dimension.label ?? ''} placeholder='Measured length' onCommit={value => useStudio.getState().commitFloor(draft => {
                    const target = draft.dimensions.find(entry => entry.id === dimension.id)
                    if (target) target.label = value || undefined
                })} ariaLabel='Dimension label' />
            </Field>
        </div>
    </Section>
)

const MultiProperties = (): ReactNode => {
    const selection = useStudio(state => state.selection)
    const objects = selection.filter(item => item.kind === 'object').length

    return (
        <Section title={`${selection.length} items selected`}>
            <div className='flex flex-col gap-3'>
                {objects >= 2 && (
                    <div>
                        <p className='mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#9d968a]'>Align objects</p>
                        <div className='flex gap-0.5'>
                            <IconButton label='Align left' size='sm' onClick={() => actions.alignSelection('left')}><AlignStartVertical className='size-3.5' /></IconButton>
                            <IconButton label='Align centre' size='sm' onClick={() => actions.alignSelection('centre')}><AlignCenterVertical className='size-3.5' /></IconButton>
                            <IconButton label='Align right' size='sm' onClick={() => actions.alignSelection('right')}><AlignEndVertical className='size-3.5' /></IconButton>
                            <IconButton label='Align top' size='sm' onClick={() => actions.alignSelection('top')}><AlignStartHorizontal className='size-3.5' /></IconButton>
                            <IconButton label='Align middle' size='sm' onClick={() => actions.alignSelection('middle')}><AlignCenterHorizontal className='size-3.5' /></IconButton>
                            <IconButton label='Align bottom' size='sm' onClick={() => actions.alignSelection('bottom')}><AlignEndHorizontal className='size-3.5' /></IconButton>
                        </div>
                    </div>
                )}
                <div className='grid grid-cols-2 gap-1.5'>
                    {objects >= 2 && <Button size='sm' onClick={() => actions.groupSelection()}><Group className='size-3.5' />Group</Button>}
                    {objects >= 1 && <Button size='sm' onClick={() => actions.ungroupSelection()}><Ungroup className='size-3.5' />Ungroup</Button>}
                    <Button size='sm' onClick={() => actions.duplicateSelection()}><Copy className='size-3.5' />Duplicate</Button>
                    <Button size='sm' onClick={() => actions.setLocked(selection, true)}><Lock className='size-3.5' />Lock</Button>
                    <Button size='sm' onClick={() => actions.rotateSelection(90)}><RotateCw className='size-3.5' />Rotate 90°</Button>
                    <Button size='sm' variant='danger' onClick={() => actions.deleteItems(selection)}><Trash2 className='size-3.5' />Delete</Button>
                </div>
                <ToggleRow label='Snap while moving' checked={useStudio.getState().snap} onChange={value => useStudio.getState().setGrid({ snap: value })} />
            </div>
        </Section>
    )
}

export const PropertiesPanel = (): ReactNode => {
    const selection = useStudio(state => state.selection)
    const project = useStudio(state => state.project)
    const floor = useActiveFloor()

    if (selection.length > 1) return <MultiProperties />

    if (selection.length === 1) {
        const item = selection[0]
        if (item.kind === 'room') {
            const room = floor.rooms.find(entry => entry.id === item.id)
            if (room) return <RoomProperties room={room} floor={floor} project={project} />
        }
        if (item.kind === 'wall') {
            const wall = floor.walls.find(entry => entry.id === item.id)
            if (wall) return <WallProperties wall={wall} floor={floor} project={project} />
        }
        if (item.kind === 'opening') {
            const opening = floor.openings.find(entry => entry.id === item.id)
            if (opening) return <OpeningProperties opening={opening} floor={floor} project={project} />
        }
        if (item.kind === 'object') {
            const object = floor.objects.find(entry => entry.id === item.id)
            if (object) return <ObjectProperties object={object} floor={floor} project={project} />
        }
        if (item.kind === 'dimension') {
            const dimension = floor.dimensions.find(entry => entry.id === item.id)
            if (dimension) return <DimensionProperties dimension={dimension} project={project} />
        }
    }

    return <ProjectProperties project={project} floor={floor} />
}

export const roomTypeLabel = (type: RoomType): string => getRoomTypeInfo(type).label
