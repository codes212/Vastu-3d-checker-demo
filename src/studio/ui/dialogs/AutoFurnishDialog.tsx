import type { ReactNode } from 'react'
import type { Floor, PlacedObject } from '@/studio/model/types'
import type { FurnishBudget, FurnishResult, FurnishStyle, VastuIntent } from '@/studio/sim/autofurnish'

import { useState } from 'react'
import { Sofa, Undo2 } from 'lucide-react'
import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { pointInPolygon } from '@/studio/geometry/polygon'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { planFurnishing, STYLE_PALETTES } from '@/studio/sim/autofurnish'
import { Button, Dialog, Field, Segmented, Select, ToggleRow } from '@/studio/ui/primitives'

const REPLACEABLE = new Set(['furniture', 'kitchen', 'bath', 'decor', 'lighting', 'commercial'])

type Scope = 'selected' | 'floor' | 'all'

interface Outcome {
    placed: number
    rooms: number
    skipped: FurnishResult['skipped']
}

const insideAny = (object: PlacedObject, polygons: Array<Array<{ x: number, y: number }>>) => polygons.some(polygon => pointInPolygon(object.position, polygon))

export const AutoFurnishDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const selection = useStudio(state => state.selection)
    const floor = useStudio(state => getActiveFloor(state))
    const floorsCount = useStudio(state => state.project.floors.length)
    const selectedRoomIds = selection.filter(item => item.kind === 'room').map(item => item.id).filter(id => floor.rooms.some(room => room.id === id))
    const [scope, setScope] = useState<Scope>(selectedRoomIds.length ? 'selected' : 'floor')
    const [style, setStyle] = useState<FurnishStyle>('contemporary')
    const [budget, setBudget] = useState<FurnishBudget>('standard')
    const [vastu, setVastu] = useState<VastuIntent>('comply')
    const [decor, setDecor] = useState(true)
    const [replace, setReplace] = useState(true)
    const [outcome, setOutcome] = useState<Outcome | null>(null)

    const furnish = () => {
        const state = useStudio.getState()
        const project = state.project
        const targets: Array<{ floor: Floor, roomIds: string[] }> = scope === 'all'
            ? project.floors.map(entry => ({ floor: entry, roomIds: entry.rooms.map(room => room.id) }))
            : [{ floor: getActiveFloor(state), roomIds: scope === 'selected' ? selectedRoomIds : getActiveFloor(state).rooms.map(room => room.id) }]

        const plans: Array<{ floorId: string, keep: PlacedObject[], add: PlacedObject[] }> = []
        const skipped: FurnishResult['skipped'] = []
        let rooms = 0

        for (const target of targets) {
            if (!target.roomIds.length) continue

            const geometry = getFloorGeometry(target.floor)
            const polygons = target.roomIds.map(id => geometry.rooms.get(id)?.polygon).filter((polygon): polygon is Array<{ x: number, y: number }> => Boolean(polygon))
            const keep = replace
                ? target.floor.objects.filter(object => {
                    const asset = getAsset(object.assetId)
                    if (!asset || !REPLACEABLE.has(asset.category) || object.locked) return true
                    return !insideAny(object, polygons)
                })
                : target.floor.objects

            const working: Floor = { ...target.floor, objects: keep }
            const result = planFurnishing(project, working, { style, budget, vastu, includeDecor: decor, roomIds: target.roomIds })

            rooms += target.roomIds.length
            skipped.push(...result.skipped)
            plans.push({ floorId: target.floor.id, keep, add: result.objects })
        }

        if (!plans.length) {
            state.notify('There are no rooms to furnish. Draw or tag rooms first.', 'warning')
            return
        }

        const placed = plans.reduce((sum, plan) => sum + plan.add.length, 0)

        state.commit(draft => {
            for (const plan of plans) {
                const target = draft.floors.find(entry => entry.id === plan.floorId)
                if (target) target.objects = [...plan.keep, ...plan.add]
            }
        })

        setOutcome({ placed, rooms, skipped })
    }

    if (outcome) {
        return (
            <Dialog
                open
                onClose={close}
                width='md'
                title='Rooms furnished'
                description={`${outcome.placed} items placed in ${outcome.rooms} room${outcome.rooms === 1 ? '' : 's'}. Every piece is a normal object you can move, rotate, resize or delete.`}
                footer={(
                    <>
                        <Button
                            variant='ghost'
                            onClick={() => {
                                useStudio.getState().undo()
                                setOutcome(null)
                            }}
                        >
                            <Undo2 className='size-3.5' />
                            Undo and change options
                        </Button>
                        <Button variant='primary' onClick={close}>Done</Button>
                    </>
                )}
            >
                {outcome.skipped.length
                    ? (
                        <div className='flex flex-col gap-2'>
                            <p className='text-[12px] text-[#e3dacb]'>Some items were left out because they would collide with walls, doors or other furniture:</p>
                            <ul className='flex max-h-64 flex-col gap-1 overflow-y-auto'>
                                {outcome.skipped.map((entry, index) => (
                                    <li key={`${entry.room}-${entry.item}-${index}`} className='rounded-md bg-black/20 px-2.5 py-1.5 text-[11.5px] text-[#bdb4a5]'>
                                        <span className='font-medium text-[#efe6d4]'>{entry.room}:</span> {entry.item}, {entry.reason}.
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )
                    : <p className='text-[12px] text-[#8fdcb0]'>Everything planned for these rooms fitted without collisions.</p>}
            </Dialog>
        )
    }

    return (
        <Dialog
            open
            onClose={close}
            width='md'
            title='Auto-furnish'
            description='Places furniture against walls, in corners and room centres, clear of door swings and of each other. Orientation-sensitive pieces such as beds, stoves, desks and safes follow the Vastu option you pick.'
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button variant='primary' onClick={furnish}><Sofa className='size-3.5' />Furnish</Button>
                </>
            )}
        >
            <div className='flex flex-col gap-3'>
                <Field label='Rooms'>
                    <Segmented
                        ariaLabel='Rooms to furnish'
                        value={scope}
                        onChange={setScope}
                        options={[
                            ...(selectedRoomIds.length ? [{ value: 'selected' as const, label: `Selected (${selectedRoomIds.length})` }] : []),
                            { value: 'floor' as const, label: floor.name },
                            ...(floorsCount > 1 ? [{ value: 'all' as const, label: 'All floors' }] : [])
                        ]}
                    />
                </Field>
                <div className='grid gap-3 sm:grid-cols-2'>
                    <Field label='Style'>
                        <Select ariaLabel='Style' value={style} onChange={setStyle} options={(Object.keys(STYLE_PALETTES) as FurnishStyle[]).map(key => ({ value: key, label: STYLE_PALETTES[key].label }))} />
                    </Field>
                    <Field label='Budget' hint='Higher budgets add more pieces per room.'>
                        <Select ariaLabel='Budget' value={budget} onChange={setBudget} options={[{ value: 'basic', label: 'Basic' }, { value: 'standard', label: 'Standard' }, { value: 'premium', label: 'Premium' }]} />
                    </Field>
                </div>
                <Field label='Vastu orientation'>
                    <Select
                        ariaLabel='Vastu orientation'
                        value={vastu}
                        onChange={setVastu}
                        options={[
                            { value: 'comply', label: 'Follow the active rule set' },
                            { value: 'ignore', label: 'Ignore Vastu, only fit the space' },
                            { value: 'violate', label: 'Practice: deliberately break orientation rules' }
                        ]}
                    />
                </Field>
                <div className='flex flex-col'>
                    <ToggleRow label='Add decor' hint='Rugs, plants, lamps and paintings.' checked={decor} onChange={setDecor} />
                    <ToggleRow label='Replace existing furniture in these rooms' hint='Locked objects, Vastu remedies, structure and landscaping are kept.' checked={replace} onChange={setReplace} />
                </div>
            </div>
        </Dialog>
    )
}
