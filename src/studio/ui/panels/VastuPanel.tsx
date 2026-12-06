import type { ReactNode } from 'react'
import type { ZoneId } from '@/studio/model/types'

import { BookOpen, ScanSearch } from 'lucide-react'
import { actions } from '@/studio/store/actions'
import { useStudio } from '@/studio/store/studio'
import { ZONE_INFO, ZONES_9 } from '@/studio/vastu/directions'
import { analyseProject, complianceShare } from '@/studio/vastu/engine'
import { RULE_SET_NAME, RULE_SET_VERSION } from '@/studio/vastu/rules'
import { Button, Field, Section, Segmented, Select, ToggleRow } from '@/studio/ui/primitives'

export const VastuPanel = (): ReactNode => {
    const layers = useStudio(state => state.layers)
    const vastu = useStudio(state => state.project.vastu)
    const project = useStudio(state => state.project)
    const state = useStudio.getState()
    const analysis = analyseProject(project)
    const compliance = Math.round(complianceShare(analysis) * 100)

    return (
        <div>
            <Section title='Overlays'>
                <div className='flex flex-col'>
                    <ToggleRow label='Directional zones' hint='Press Z to toggle' checked={layers.zones} onChange={value => state.setLayers({ zones: value })} />
                    <ToggleRow label='Vastu Purusha Mandala' checked={layers.mandala} onChange={value => state.setLayers({ mandala: value, devatas: value ? layers.devatas : false })} />
                    <ToggleRow label='Devata names' hint='81-pada grid, when zoomed in' checked={layers.devatas} onChange={value => state.setLayers({ devatas: value, mandala: value ? true : layers.mandala })} />
                    <ToggleRow label='Brahmasthan' checked={layers.brahmasthan} onChange={value => state.setLayers({ brahmasthan: value })} />
                    <ToggleRow label='Compass' checked={layers.compass} onChange={value => state.setLayers({ compass: value })} />
                </div>
            </Section>

            <Section title='Methodology'>
                <div className='flex flex-col gap-2.5'>
                    <Field label='Zone divisions' hint={vastu.zoneSystem !== 8 ? 'Rules in this rule set are written for 8 directions; 16 and 32 divisions are shown for inspection.' : undefined}>
                        <Segmented ariaLabel='Zone divisions' size='xs' value={String(vastu.zoneSystem) as '8' | '16' | '32'} onChange={value => actions.setVastu({ zoneSystem: Number(value) as 8 | 16 | 32 })} options={[{ value: '8', label: '8' }, { value: '16', label: '16' }, { value: '32', label: '32' }]} />
                    </Field>
                    <Field label='Zone method' hint={vastu.zoneMethod === 'grid' ? 'A 3 by 3 grid over the reference boundary, as in the nine-square layout.' : 'Compass sectors radiating from the Brahmasthan centre.'}>
                        <Segmented ariaLabel='Zone method' size='xs' value={vastu.zoneMethod} onChange={value => actions.setVastu({ zoneMethod: value })} options={[{ value: 'radial', label: 'Radial sectors' }, { value: 'grid', label: '3 x 3 grid' }]} />
                    </Field>
                    <Field label='Mandala'>
                        <Segmented ariaLabel='Mandala grid' size='xs' value={vastu.mandala} onChange={value => actions.setVastu({ mandala: value })} options={[{ value: 'none', label: 'None' }, { value: '64', label: '64 pada' }, { value: '81', label: '81 pada' }]} />
                    </Field>
                    <Field label='Reference boundary'>
                        <Select ariaLabel='Reference boundary' value={vastu.reference} onChange={value => actions.setVastu({ reference: value })} options={[{ value: 'building', label: 'Building footprint' }, { value: 'plot', label: 'Plot boundary' }]} />
                    </Field>
                    <Field label='Brahmasthan centre' hint='Methods differ for irregular shapes; the choice is recorded with every analysis.'>
                        <Select ariaLabel='Brahmasthan centre' value={vastu.centreMethod} onChange={value => actions.setVastu({ centreMethod: value })} options={[{ value: 'bbox', label: 'Centre of the bounding box' }, { value: 'centroid', label: 'Area centroid' }]} />
                    </Field>
                    <Field label='Room zone assignment'>
                        <Select ariaLabel='Room zone assignment' value={vastu.assignment} onChange={value => actions.setVastu({ assignment: value })} options={[{ value: 'centroid', label: 'Zone of the room centre' }, { value: 'majority', label: 'Zone covering most of the room' }]} />
                    </Field>
                    <Field label='Grid alignment' hint='Align the grid and mandala to true North, or to the plan axes when the plot is skewed.'>
                        <Select ariaLabel='Grid alignment' value={vastu.gridAlignment} onChange={value => actions.setVastu({ gridAlignment: value })} options={[{ value: 'north', label: 'True North' }, { value: 'plan', label: 'Plan axes (nearest cardinal)' }]} />
                    </Field>
                </div>
            </Section>

            <Section title='Analysis'>
                <div className='flex flex-col gap-2'>
                    <div className='grid grid-cols-4 gap-1.5 text-center'>
                        <div className='rounded-md bg-black/25 px-1 py-2'>
                            <div className='text-[16px] font-semibold text-[#efe6d4]'>{compliance}%</div>
                            <div className='text-[9.5px] text-[#8d867a]'>checks pass</div>
                        </div>
                        <div className='rounded-md bg-[#d9574a]/12 px-1 py-2'>
                            <div className='text-[16px] font-semibold text-[#ff9d8f]'>{analysis.counts.major}</div>
                            <div className='text-[9.5px] text-[#8d867a]'>major</div>
                        </div>
                        <div className='rounded-md bg-[#e3b341]/12 px-1 py-2'>
                            <div className='text-[16px] font-semibold text-[#f2cd6e]'>{analysis.counts.moderate}</div>
                            <div className='text-[9.5px] text-[#8d867a]'>moderate</div>
                        </div>
                        <div className='rounded-md bg-[#6c9bd2]/12 px-1 py-2'>
                            <div className='text-[16px] font-semibold text-[#9cc0ea]'>{analysis.counts.minor}</div>
                            <div className='text-[9.5px] text-[#8d867a]'>advisory</div>
                        </div>
                    </div>
                    <Button size='sm' variant='primary' onClick={() => state.setInspector(true, 'analysis')}><ScanSearch className='size-3.5' />Open findings</Button>
                    <Button size='sm' onClick={() => state.openDialog({ type: 'rules' })}><BookOpen className='size-3.5' />Rule library</Button>
                    <p className='text-[10.5px] leading-snug text-[#8d867a]'>{RULE_SET_NAME}, version {RULE_SET_VERSION}. {vastu.disabledRules.length ? `${vastu.disabledRules.length} rules disabled in this project.` : 'All rules enabled.'}</p>
                </div>
            </Section>

            <Section title='Zone reference' defaultOpen={false}>
                <ul className='flex flex-col gap-2'>
                    {ZONES_9.map((zone: ZoneId) => (
                        <li key={zone} className='flex gap-2'>
                            <span className='mt-0.5 flex h-5 min-w-[28px] items-center justify-center rounded text-[10px] font-bold text-white' style={{ background: ZONE_INFO[zone].color }}>{zone}</span>
                            <div className='min-w-0'>
                                <p className='text-[11.5px] font-medium text-[#e3dacb]'>{ZONE_INFO[zone].label} <span className='font-normal text-[#8d867a]'>{ZONE_INFO[zone].sanskrit}, {ZONE_INFO[zone].dikpala}{ZONE_INFO[zone].element ? `, ${ZONE_INFO[zone].element}` : ''}</span></p>
                                <p className='text-[10.5px] leading-snug text-[#8d867a]'>{ZONE_INFO[zone].summary}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            </Section>
        </div>
    )
}
