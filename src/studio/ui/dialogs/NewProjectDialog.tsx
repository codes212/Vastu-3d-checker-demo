import type { ReactNode } from 'react'
import type { LengthUnit, PropertyType } from '@/studio/model/types'

import { useState } from 'react'
import { MM_PER_FOOT, UNIT_OPTIONS } from '@/studio/model/units'
import { useStudio } from '@/studio/store/studio'
import { newBlankProject } from '@/studio/persistence/session'
import { Button, Dialog, Field, LengthInput, NumberInput, Select, inputClass } from '@/studio/ui/primitives'

export const NewProjectDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const [name, setName] = useState('New Vastu design')
    const [units, setUnits] = useState<LengthUnit>('ft-in')
    const [width, setWidth] = useState(30 * MM_PER_FOOT)
    const [depth, setDepth] = useState(40 * MM_PER_FOOT)
    const [north, setNorth] = useState(0)
    const [propertyType, setPropertyType] = useState<PropertyType>('custom')

    const create = () => {
        newBlankProject({ name: name.trim() || 'New Vastu design', plotWidth: width, plotDepth: depth, northAngle: north, units, propertyType })
        const state = useStudio.getState()
        state.setTool('room')
        state.setPanel('structure')
        state.requestView2d('fit')
        close()
    }

    return (
        <Dialog
            open
            onClose={close}
            title='New blank plot'
            description='Set the plot and its orientation. You can change every value later.'
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button variant='primary' onClick={create}>Create plot</Button>
                </>
            )}
        >
            <div className='grid gap-3 sm:grid-cols-2'>
                <Field label='Design name' className='sm:col-span-2'>
                    <input className={inputClass} value={name} onChange={event => setName(event.target.value)} data-autofocus aria-label='Design name' />
                </Field>
                <Field label='Units'>
                    <Select ariaLabel='Units' value={units} onChange={setUnits} options={UNIT_OPTIONS.map(option => ({ value: option.value, label: option.label }))} />
                </Field>
                <Field label='Property type'>
                    <Select ariaLabel='Property type' value={propertyType} onChange={setPropertyType} options={[{ value: 'custom', label: 'Custom' }, { value: '1bhk', label: '1BHK' }, { value: '2bhk', label: '2BHK' }, { value: '3bhk', label: '3BHK' }, { value: '4bhk', label: '4BHK' }, { value: 'house', label: 'Independent house' }, { value: 'villa', label: 'Villa' }, { value: 'apartment', label: 'Apartment' }, { value: 'office', label: 'Office' }, { value: 'shop', label: 'Shop' }, { value: 'commercial', label: 'Commercial' }, { value: 'industrial', label: 'Industrial' }]} />
                </Field>
                <Field label='Plot width' hint="Examples: 30', 9.14m, 914cm">
                    <LengthInput value={width} units={units} min={2000} max={500000} onCommit={setWidth} ariaLabel='Plot width' />
                </Field>
                <Field label='Plot depth'>
                    <LengthInput value={depth} units={units} min={2000} max={500000} onCommit={setDepth} ariaLabel='Plot depth' />
                </Field>
                <Field label='North direction' hint='Degrees clockwise from the top of the plan. 0 means North is up.' className='sm:col-span-2'>
                    <div className='flex items-center gap-2'>
                        <NumberInput value={north} min={0} max={359.9} suffix='°' onCommit={setNorth} ariaLabel='North angle' className='w-28' />
                        {[0, 90, 180, 270].map(angle => (
                            <Button key={angle} size='xs' variant={north === angle ? 'primary' : 'secondary'} onClick={() => setNorth(angle)}>
                                {angle === 0 ? 'North up' : angle === 90 ? 'North right' : angle === 180 ? 'North down' : 'North left'}
                            </Button>
                        ))}
                    </div>
                </Field>
            </div>
        </Dialog>
    )
}
