import type { ReactNode } from 'react'
import type { Layers } from '@/studio/store/studio'

import { Eye } from 'lucide-react'
import { actions } from '@/studio/store/actions'
import { useActiveFloor, useStudio } from '@/studio/store/studio'
import { Button, Section, ToggleRow } from '@/studio/ui/primitives'

const ENTRIES: Array<{ key: keyof Layers, label: string, hint?: string }> = [
    { key: 'grid', label: 'Grid' },
    { key: 'underlay', label: 'Uploaded plan' },
    { key: 'ghostFloor', label: 'Floor below (ghost)' },
    { key: 'roomLabels', label: 'Room labels' },
    { key: 'wallLengths', label: 'Wall lengths' },
    { key: 'dimensions', label: 'Dimensions' },
    { key: 'objects', label: 'Furniture and objects' },
    { key: 'setbacks', label: 'Setback lines' },
    { key: 'zones', label: 'Directional zones' },
    { key: 'mandala', label: 'Vastu Purusha Mandala' },
    { key: 'devatas', label: 'Devata names' },
    { key: 'brahmasthan', label: 'Brahmasthan' },
    { key: 'compass', label: 'Compass' }
]

export const LayersPanel = (): ReactNode => {
    const layers = useStudio(state => state.layers)
    const setLayers = useStudio(state => state.setLayers)
    const floor = useActiveFloor()
    const hidden = floor.objects.filter(object => object.hidden).length + floor.walls.filter(wall => wall.hidden).length

    return (
        <div>
            <Section title='Visible layers'>
                <div className='flex flex-col'>
                    {ENTRIES.map(entry => (
                        <ToggleRow key={entry.key} label={entry.label} hint={entry.hint} checked={layers[entry.key]} onChange={value => setLayers({ [entry.key]: value } as Partial<Layers>)} />
                    ))}
                </div>
            </Section>
            <Section title='Hidden items'>
                <div className='flex items-center justify-between gap-2'>
                    <span className='text-[11.5px] text-[#a8a093]'>{hidden ? `${hidden} hidden on this floor` : 'Nothing hidden on this floor'}</span>
                    <Button size='sm' disabled={!hidden} onClick={() => actions.showAllHidden()}><Eye className='size-3.5' />Show all</Button>
                </div>
            </Section>
        </div>
    )
}
