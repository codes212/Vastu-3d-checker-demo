import type { ReactNode } from 'react'
import type { PropertyType } from '@/studio/model/types'
import type { FurnishStyle } from '@/studio/sim/autofurnish'
import type { Difficulty, LayoutIntent } from '@/studio/sim/generator'

import { useState } from 'react'
import { Shuffle, Wand2 } from 'lucide-react'
import { MM_PER_FOOT } from '@/studio/model/units'
import { useStudio } from '@/studio/store/studio'
import { STYLE_PALETTES } from '@/studio/sim/autofurnish'
import { describeIntent } from '@/studio/sim/generator'
import { newSeed } from '@/studio/sim/rng'
import { generateLayout } from '@/studio/sim/simActions'
import { TEMPLATE_LIST, TEMPLATES } from '@/studio/sim/templates'
import { Button, Dialog, Field, LengthInput, NumberInput, Select, ToggleRow } from '@/studio/ui/primitives'

export const GeneratorDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const units = useStudio(state => state.project.units)
    const [template, setTemplate] = useState<Exclude<PropertyType, 'custom'>>('3bhk')
    const [intent, setIntent] = useState<LayoutIntent>('vastu')
    const [difficulty, setDifficulty] = useState<Difficulty>('intermediate')
    const [furnish, setFurnish] = useState(true)
    const [style, setStyle] = useState<FurnishStyle>('contemporary')
    const [seed, setSeed] = useState(() => newSeed())
    const [customPlot, setCustomPlot] = useState(false)
    const [plotWidth, setPlotWidth] = useState(40 * MM_PER_FOOT)
    const [plotDepth, setPlotDepth] = useState(60 * MM_PER_FOOT)
    const [northMode, setNorthMode] = useState<'random' | 'fixed'>('random')
    const [north, setNorth] = useState(0)
    const info = TEMPLATES[template]

    const generate = () => {
        const result = generateLayout({
            template,
            intent,
            difficulty,
            seed,
            furnish,
            style,
            northAngle: northMode === 'fixed' ? north : null,
            plotWidth: customPlot ? plotWidth : null,
            plotDepth: customPlot ? plotDepth : null
        })

        const state = useStudio.getState()
        state.notify(result.intended.length ? `Generated with ${result.intended.length} planned issues. Open the analysis to see what the rule set finds.` : 'Layout generated. Every room, wall and object is editable.', 'success')
        if (intent === 'doshas' || intent === 'challenge') state.setInspector(true, 'analysis')
        close()
    }

    return (
        <Dialog
            open
            onClose={close}
            width='lg'
            title='Random chart generator'
            description='Builds a valid, editable property from validated templates: proportioned rooms rotated to a North, shared walls, connected doors, windows on outside walls, furniture and site services.'
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button variant='primary' onClick={generate}><Wand2 className='size-3.5' />Generate</Button>
                </>
            )}
        >
            <div className='grid gap-3 sm:grid-cols-2'>
                <Field label='Property type' hint={info.description}>
                    <Select ariaLabel='Property type' value={template} onChange={setTemplate} options={TEMPLATE_LIST.map(entry => ({ value: entry.id, label: entry.label }))} />
                </Field>
                <Field label='Layout'>
                    <Select ariaLabel='Layout intent' value={intent} onChange={setIntent} options={(['normal', 'vastu', 'doshas', 'remedies', 'challenge'] as LayoutIntent[]).map(value => ({ value, label: describeIntent(value) }))} />
                </Field>
                <Field label='Difficulty' hint='Controls the number of planned issues and whether North is tilted.'>
                    <Select ariaLabel='Difficulty' value={difficulty} onChange={setDifficulty} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }, { value: 'expert', label: 'Expert' }]} />
                </Field>
                <Field label='Scenario number'>
                    <div className='flex gap-1.5'>
                        <NumberInput value={seed} min={1} max={999999} decimals={0} onCommit={value => setSeed(Math.round(value))} ariaLabel='Scenario number' className='flex-1' />
                        <Button size='sm' variant='ghost' onClick={() => setSeed(newSeed())} aria-label='New random number'><Shuffle className='size-3.5' /></Button>
                    </div>
                </Field>
                <div className='flex flex-col gap-2 sm:col-span-2'>
                    <ToggleRow label='Custom plot size' hint={`Template range: ${info.plot.w[0]} to ${info.plot.w[1]} ft by ${info.plot.d[0]} to ${info.plot.d[1]} ft.`} checked={customPlot} onChange={setCustomPlot} />
                    {customPlot && (
                        <div className='grid grid-cols-2 gap-2'>
                            <Field label='Plot width'>
                                <LengthInput value={plotWidth} units={units} min={4000} max={200000} onCommit={setPlotWidth} ariaLabel='Plot width' />
                            </Field>
                            <Field label='Plot depth'>
                                <LengthInput value={plotDepth} units={units} min={4000} max={200000} onCommit={setPlotDepth} ariaLabel='Plot depth' />
                            </Field>
                        </div>
                    )}
                </div>
                <Field label='Orientation'>
                    <Select ariaLabel='Orientation mode' value={northMode} onChange={setNorthMode} options={[{ value: 'random', label: 'Random North' }, { value: 'fixed', label: 'Fixed North' }]} />
                </Field>
                {northMode === 'fixed'
                    ? (
                        <Field label='North angle'>
                            <NumberInput value={north} min={0} max={359.9} suffix='°' onCommit={setNorth} ariaLabel='North angle' />
                        </Field>
                    )
                    : <div />}
                <div className='sm:col-span-2'>
                    <ToggleRow label='Furnish every room' checked={furnish} onChange={setFurnish} />
                </div>
                {furnish && (
                    <Field label='Interior style'>
                        <Select ariaLabel='Interior style' value={style} onChange={setStyle} options={(Object.keys(STYLE_PALETTES) as FurnishStyle[]).map(key => ({ value: key, label: STYLE_PALETTES[key].label }))} />
                    </Field>
                )}
            </div>
            <p className='mt-4 text-[11px] leading-snug text-[#8d867a]'>The current design is replaced. Generated designs stay unsaved until you save them.</p>
        </Dialog>
    )
}
