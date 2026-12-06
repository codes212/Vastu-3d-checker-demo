import type { ReactNode } from 'react'
import type { SurfaceFinish, ZoneId } from '@/studio/model/types'
import type { MaterialCategory, MaterialPreset } from '@/studio/model/materials'

import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { getAsset } from '@/studio/assets/catalog'
import { MATERIAL_CATEGORY_LABELS, MATERIAL_PRESETS, PAINT_SWATCHES } from '@/studio/model/materials'
import { actions } from '@/studio/store/actions'
import { useActiveFloor, useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { ZONE_INFO } from '@/studio/vastu/directions'
import { ColorField, Field, Section, Segmented } from '@/studio/ui/primitives'

type Target = 'room-walls' | 'room-floor' | 'room-ceiling' | 'wall' | 'interior' | 'exterior' | 'object'

/*
 * Colour associations commonly suggested by contemporary Vastu sources. They are
 * presented as traditional suggestions, never as requirements.
 */
const ZONE_COLOURS: Record<ZoneId, Array<{ color: string, name: string }>> = {
    N: [{ color: '#cde3d3', name: 'Mint green' }, { color: '#bfd6e8', name: 'Pale blue' }, { color: '#a9b79a', name: 'Sage' }],
    NE: [{ color: '#f7f5f0', name: 'White' }, { color: '#bfd6e8', name: 'Light blue' }, { color: '#f1d98a', name: 'Light yellow' }],
    E: [{ color: '#f7f5f0', name: 'White' }, { color: '#cde3d3', name: 'Light green' }, { color: '#bfd6e8', name: 'Light blue' }],
    SE: [{ color: '#ebcfc7', name: 'Soft pink' }, { color: '#e7a948', name: 'Saffron' }, { color: '#efe2c6', name: 'Silver cream' }],
    S: [{ color: '#ebcfc7', name: 'Coral pink' }, { color: '#c9734f', name: 'Terracotta' }, { color: '#e3d3b5', name: 'Sand' }],
    SW: [{ color: '#e3d3b5', name: 'Sand' }, { color: '#dccbae', name: 'Beige' }, { color: '#c9734f', name: 'Earth brown' }],
    W: [{ color: '#bfd6e8', name: 'Blue' }, { color: '#c9c6c0', name: 'Grey' }, { color: '#f7f5f0', name: 'White' }],
    NW: [{ color: '#f7f5f0', name: 'White' }, { color: '#c9c6c0', name: 'Light grey' }, { color: '#efe2c6', name: 'Cream' }],
    C: [{ color: '#f7f5f0', name: 'White' }, { color: '#efe2c6', name: 'Cream' }, { color: '#f1d98a', name: 'Light yellow' }]
}

const PresetButton = ({ preset, active, onClick }: { preset: MaterialPreset, active: boolean, onClick: () => void }): ReactNode => (
    <button
        type='button'
        onClick={onClick}
        className={cn('flex flex-col items-stretch gap-1 rounded-md p-1 text-left ring-1 transition-colors hover:bg-white/6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]', active ? 'ring-[#e0a043]' : 'ring-white/[0.06]')}
        aria-pressed={active}
        title={preset.name}
    >
        <span className='block aspect-[4/3] w-full rounded' style={{ background: preset.texture === 'none' ? preset.color : `linear-gradient(135deg, ${preset.color} 0%, ${preset.color} 55%, ${preset.accent ?? preset.color} 100%)` }} />
        <span className='truncate px-0.5 text-[10px] text-[#cfc6b6]'>{preset.name}</span>
    </button>
)

export const MaterialsPanel = (): ReactNode => {
    const selection = useStudio(state => state.selection)
    const project = useStudio(state => state.project)
    const floor = useActiveFloor()
    const selectedRoom = selection.find(item => item.kind === 'room')
    const selectedWall = selection.find(item => item.kind === 'wall')
    const selectedObjects = selection.filter(item => item.kind === 'object')
    const room = selectedRoom ? floor.rooms.find(entry => entry.id === selectedRoom.id) : undefined
    const wall = selectedWall ? floor.walls.find(entry => entry.id === selectedWall.id) : undefined
    const [target, setTarget] = useState<Target>(room ? 'room-walls' : wall ? 'wall' : 'interior')
    const [side, setSide] = useState<'A' | 'B' | 'both'>('both')
    const [category, setCategory] = useState<MaterialCategory>('paint')
    const [color, setColor] = useState('#f2ead9')
    const colorTimer = useRef<number | null>(null)

    const analysis = analyseProject(project)
    const roomZone = room ? analysis.rooms[room.id]?.zone ?? null : null

    const effectiveTarget: Target = (target.startsWith('room') && !room) || (target === 'wall' && !wall) || (target === 'object' && !selectedObjects.length) ? 'interior' : target
    const surface = effectiveTarget === 'room-floor' ? 'floor' : effectiveTarget === 'room-ceiling' ? 'ceiling' : 'wall'

    const presets = useMemo(() => MATERIAL_PRESETS.filter(preset => preset.category === category && preset.surfaces.includes(surface as 'wall' | 'floor' | 'ceiling')), [category, surface])
    const categories = useMemo(() => Array.from(new Set(MATERIAL_PRESETS.filter(preset => preset.surfaces.includes(surface as 'wall' | 'floor' | 'ceiling')).map(preset => preset.category))), [surface])

    const apply = (finish: SurfaceFinish) => {
        if (effectiveTarget === 'room-walls' && room) actions.paintRoom(room.id, { wall: finish })
        else if (effectiveTarget === 'room-floor' && room) actions.paintRoom(room.id, { floor: finish })
        else if (effectiveTarget === 'room-ceiling' && room) actions.paintRoom(room.id, { ceilingColor: finish.color })
        else if (effectiveTarget === 'wall' && wall) actions.paintWallSide(wall.id, side, finish)
        else if (effectiveTarget === 'exterior') actions.paintAllWalls(finish, 'exterior')
        else actions.paintAllWalls(finish, 'interior')
    }

    const targetOptions: Array<{ value: Target, label: string, disabled?: boolean }> = [
        { value: 'room-walls', label: room ? `${room.name}: walls` : 'Selected room: walls', disabled: !room },
        { value: 'room-floor', label: room ? `${room.name}: floor` : 'Selected room: floor', disabled: !room },
        { value: 'room-ceiling', label: room ? `${room.name}: ceiling` : 'Selected room: ceiling', disabled: !room },
        { value: 'wall', label: 'Selected wall', disabled: !wall },
        { value: 'interior', label: 'All interior wall faces' },
        { value: 'exterior', label: 'All exterior faces' },
        { value: 'object', label: 'Selected objects', disabled: !selectedObjects.length }
    ]

    const objectSlots = useMemo(() => {
        const first = selectedObjects[0] ? floor.objects.find(object => object.id === selectedObjects[0].id) : undefined
        const asset = first ? getAsset(first.assetId) : null
        return asset ? asset.slots : []
    }, [selectedObjects, floor.objects])

    return (
        <div>
            <Section title='Apply to'>
                <div className='flex flex-col gap-1'>
                    {targetOptions.map(option => (
                        <button
                            key={option.value}
                            type='button'
                            disabled={option.disabled}
                            onClick={() => setTarget(option.value)}
                            className={cn('rounded-md px-2.5 py-1.5 text-left text-[12px] ring-1 transition-colors disabled:opacity-35', effectiveTarget === option.value ? 'bg-[#e0a043]/12 text-[#f3c47a] ring-[#e0a043]/40' : 'text-[#d8cfbf] ring-transparent hover:bg-white/5')}
                            aria-pressed={effectiveTarget === option.value}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
                {!room && !wall && <p className='mt-2 text-[11px] leading-snug text-[#8d867a]'>Select a room, wall or object on the plan or in 3D to paint it individually.</p>}
                {effectiveTarget === 'wall' && (
                    <div className='mt-2'>
                        <Segmented ariaLabel='Wall face' size='xs' value={side} onChange={setSide} options={[{ value: 'A', label: 'Face A' }, { value: 'B', label: 'Face B' }, { value: 'both', label: 'Both faces' }]} />
                    </div>
                )}
            </Section>

            {effectiveTarget === 'object'
                ? (
                    <Section title='Object finishes'>
                        <div className='flex flex-col gap-3'>
                            {objectSlots.map(slotDef => (
                                <Field key={slotDef.id} label={slotDef.label}>
                                    <ColorField label={slotDef.label} value={(floor.objects.find(object => object.id === selectedObjects[0]?.id)?.materials[slotDef.id]) ?? slotDef.color} swatches={PAINT_SWATCHES} onChange={value => actions.setObjectMaterial(selectedObjects.map(item => item.id), slotDef.id, value)} />
                                </Field>
                            ))}
                            {!objectSlots.length && <p className='text-[11px] text-[#8d867a]'>This object has no editable finishes.</p>}
                        </div>
                    </Section>
                )
                : (
                    <>
                        <Section title='Colour'>
                            <ColorField label='Custom colour' value={color} swatches={PAINT_SWATCHES} onChange={value => {
                                setColor(value)
                                if (colorTimer.current) window.clearTimeout(colorTimer.current)
                                colorTimer.current = window.setTimeout(() => apply({ color: value, materialId: null }), 220)
                            }} />
                        </Section>

                        <Section title='Materials and textures'>
                            <div className='mb-2 flex flex-wrap gap-1'>
                                {categories.map(entry => (
                                    <button key={entry} type='button' onClick={() => setCategory(entry)} className={cn('rounded-full px-2 py-0.5 text-[10.5px] ring-1', category === entry ? 'bg-[#efe6d4] text-[#1c1b19] ring-transparent' : 'text-[#bdb4a5] ring-white/10 hover:text-white')}>
                                        {MATERIAL_CATEGORY_LABELS[entry]}
                                    </button>
                                ))}
                            </div>
                            <div className='grid grid-cols-3 gap-1.5'>
                                {presets.map(preset => (
                                    <PresetButton
                                        key={preset.id}
                                        preset={preset}
                                        active={effectiveTarget === 'room-floor' ? room?.floorMaterial.materialId === preset.id : false}
                                        onClick={() => apply({ color: preset.color, materialId: preset.id })}
                                    />
                                ))}
                                {!presets.length && <p className='col-span-3 text-[11px] text-[#8d867a]'>No presets of this kind for this surface.</p>}
                            </div>
                        </Section>
                    </>
                )}

            <Section title='Vastu colour suggestions' defaultOpen={Boolean(roomZone)}>
                {roomZone
                    ? (
                        <div className='flex flex-col gap-2'>
                            <p className='text-[11.5px] text-[#d8cfbf]'>{room?.name} is in the <span className='font-semibold' style={{ color: ZONE_INFO[roomZone].color }}>{ZONE_INFO[roomZone].label}</span>.</p>
                            <div className='flex gap-2'>
                                {ZONE_COLOURS[roomZone].map(entry => (
                                    <button key={entry.color} type='button' onClick={() => room && actions.paintRoom(room.id, { wall: { color: entry.color, materialId: null } })} className='flex flex-1 flex-col items-center gap-1 rounded-md p-1.5 ring-1 ring-white/[0.06] hover:bg-white/6'>
                                        <span className='block h-8 w-full rounded' style={{ background: entry.color }} />
                                        <span className='text-[10px] text-[#cfc6b6]'>{entry.name}</span>
                                    </button>
                                ))}
                            </div>
                            <p className='text-[10.5px] leading-snug text-[#8d867a]'>Traditional colour associations from contemporary practice. They are suggestions, not requirements, and have no structural effect.</p>
                        </div>
                    )
                    : <p className='text-[11px] leading-snug text-[#8d867a]'>Select an enclosed room to see colours traditionally associated with its zone.</p>}
            </Section>
        </div>
    )
}
