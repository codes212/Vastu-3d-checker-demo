import type { ReactNode } from 'react'
import type { RuleDef, Severity } from '@/studio/vastu/rules'

import { useMemo, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAsset } from '@/studio/assets/catalog'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { actions } from '@/studio/store/actions'
import { useStudio } from '@/studio/store/studio'
import { listZones, ZONE_INFO } from '@/studio/vastu/directions'
import {
    BASIS_LABELS,
    CONFIDENCE_LABELS,
    RULE_SET_NAME,
    RULE_SET_VERSION,
    RULES,
    SEVERITY_LABELS
} from '@/studio/vastu/rules'
import { Badge, Button, Dialog, Select, Switch, inputClass } from '@/studio/ui/primitives'

const CATEGORY_LABELS: Record<RuleDef['category'], string> = {
    'room placement': 'Room placement',
    entrance: 'Entrance',
    brahmasthan: 'Brahmasthan',
    water: 'Water',
    weight: 'Weight and height',
    orientation: 'Orientation',
    shape: 'Building shape',
    objects: 'Objects and decor',
    commercial: 'Commercial and industrial'
}

const severityTone = (severity: Severity) => severity === 'major' ? 'major' : severity === 'moderate' ? 'moderate' : 'minor'

export const describeSubject = (rule: RuleDef): string => {
    const subject = rule.subject
    if (subject.kind === 'room') return `Rooms: ${subject.types.map(type => getRoomTypeInfo(type).label).join(', ')}`
    if (subject.kind === 'entrance') return 'The main entrance door'
    if (subject.kind === 'footprint') return 'The building footprint'
    if (subject.kind === 'object-guidance') return 'Objects (guidance only)'

    const names = [
        ...(subject.assetIds ?? []).map(id => getAsset(id)?.name ?? id),
        ...(subject.tags ?? []).map(tag => `anything tagged "${tag}"`)
    ]
    return `Objects: ${names.join(', ') || 'any'}`
}

export const describeCheck = (rule: RuleDef): string => {
    const check = rule.check

    if (check.type === 'zone-avoid') return `Flagged when it sits in the ${listZones(check.zones)}.`
    if (check.type === 'zone-prefer') return `Flagged when it is outside the ${listZones(check.zones)}.`
    if (check.type === 'centre-clear') return `Flagged when more than ${Math.round(check.minShare * 100)}% of it overlaps the Brahmasthan.`
    if (check.type === 'facing-avoid') return `Flagged when its ${check.vector === 'back' ? 'back (the head of a bed, or the way the cook faces at a stove)' : 'front'} points ${listZones(check.directions)}.`
    if (check.type === 'facing-prefer') return `Flagged unless its ${check.vector === 'back' ? 'back (the head of a bed, or the way the cook faces at a stove)' : 'front'} points ${listZones(check.directions)}.`
    if (check.type === 'corner-cut') return `Flagged when the ${ZONE_INFO[check.corner].label} corner of the footprint is missing by more than ${Math.round(check.maxMissing * 100)}%.`
    if (check.type === 'indoors') return 'Flagged when it is placed inside a room.'
    return 'Guidance only: shown as advice, never counted as a finding.'
}

const RuleRow = ({ rule, enabled }: { rule: RuleDef, enabled: boolean }): ReactNode => {
    const [open, setOpen] = useState(false)

    return (
        <li className={cn('rounded-lg ring-1 ring-white/[0.06]', enabled ? 'bg-black/20' : 'bg-black/10 opacity-70')}>
            <div className='flex items-start gap-2 p-2.5'>
                <button type='button' onClick={() => setOpen(!open)} aria-expanded={open} className='flex min-w-0 flex-1 items-start gap-2 text-left'>
                    <ChevronDown className={cn('mt-0.5 size-3.5 shrink-0 text-[#8d867a] transition-transform', !open && '-rotate-90')} />
                    <span className='min-w-0 flex-1'>
                        <span className='flex flex-wrap items-center gap-1.5'>
                            <span className='text-[12.5px] font-medium text-[#efe6d4]'>{rule.name}</span>
                            <Badge tone={severityTone(rule.severity)}>{SEVERITY_LABELS[rule.severity]}</Badge>
                            <Badge tone='info'>{CONFIDENCE_LABELS[rule.confidence]}</Badge>
                        </span>
                        <span className='mt-0.5 block text-[11px] leading-snug text-[#a8a093]'>{describeCheck(rule)}</span>
                        <span className='block font-mono text-[10px] text-[#7d766b]'>{rule.id} | {CATEGORY_LABELS[rule.category]}</span>
                    </span>
                </button>
                <Switch checked={enabled} onChange={value => actions.toggleRule(rule.id, value)} label={`${enabled ? 'Disable' : 'Enable'} rule ${rule.name}`} />
            </div>
            {open && (
                <div className='flex flex-col gap-2 border-t border-white/[0.05] px-3 pb-3 pt-2 text-[11.5px] leading-relaxed'>
                    <p className='text-[#d8cfbf]'>{rule.explanation}</p>
                    <dl className='grid gap-x-3 gap-y-1 text-[11px] sm:grid-cols-[110px_1fr]'>
                        <dt className='text-[#8d867a]'>Applies to</dt>
                        <dd className='text-[#d8cfbf]'>{describeSubject(rule)}</dd>
                        <dt className='text-[#8d867a]'>School</dt>
                        <dd className='text-[#d8cfbf]'>{rule.school}</dd>
                        <dt className='text-[#8d867a]'>Basis</dt>
                        <dd className='text-[#d8cfbf]'>{BASIS_LABELS[rule.basis]}</dd>
                        <dt className='text-[#8d867a]'>Severity reason</dt>
                        <dd className='text-[#d8cfbf]'>{rule.severityReason}</dd>
                        <dt className='text-[#8d867a]'>Source</dt>
                        <dd className='text-[#d8cfbf]'>{rule.source}</dd>
                    </dl>
                    {rule.corrections.length > 0 && (
                        <div>
                            <p className='text-[11px] font-semibold text-[#8fdcb0]'>Architectural correction</p>
                            <ul className='mt-0.5 list-disc pl-4 text-[#bdb4a5]'>
                                {rule.corrections.map(correction => <li key={correction}>{correction}</li>)}
                            </ul>
                        </div>
                    )}
                    {rule.remedies.length > 0 && (
                        <div>
                            <p className='text-[11px] font-semibold text-[#f3c47a]'>Traditional remedial suggestions</p>
                            <ul className='mt-0.5 list-disc pl-4 text-[#bdb4a5]'>
                                {rule.remedies.map(remedy => (
                                    <li key={remedy.text}>
                                        {remedy.text}
                                        {remedy.limits && <span className='block text-[10.5px] text-[#8d867a]'>{remedy.limits}</span>}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {rule.exceptions.length > 0 && (
                        <p className='text-[#8d867a]'><span className='font-semibold text-[#a8a093]'>Known exceptions: </span>{rule.exceptions.join(' ')}</p>
                    )}
                </div>
            )}
        </li>
    )
}

export const RulesDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const disabledRules = useStudio(state => state.project.vastu.disabledRules)
    const [query, setQuery] = useState('')
    const [category, setCategory] = useState<'all' | RuleDef['category']>('all')
    const [severity, setSeverity] = useState<'all' | Severity>('all')
    const disabled = useMemo(() => new Set(disabledRules), [disabledRules])

    const rules = useMemo(() => {
        const needle = query.trim().toLowerCase()
        return RULES.filter(rule => {
            if (category !== 'all' && rule.category !== category) return false
            if (severity !== 'all' && rule.severity !== severity) return false
            if (!needle) return true
            return [rule.id, rule.name, rule.explanation, describeSubject(rule)].some(text => text.toLowerCase().includes(needle))
        })
    }, [query, category, severity])

    const categories = Array.from(new Set(RULES.map(rule => rule.category)))

    return (
        <Dialog
            open
            onClose={close}
            width='xl'
            title='Rule library'
            description={`${RULE_SET_NAME}, version ${RULE_SET_VERSION}. ${RULES.length} documented rules, each with its school, basis, source, confidence and known exceptions. Disabled rules are skipped for this project only.`}
            footer={(
                <>
                    <span className='mr-auto text-[11px] text-[#8d867a]'>{disabled.size ? `${disabled.size} rules disabled in this project.` : 'All rules enabled.'}</span>
                    {disabled.size > 0 && <Button size='sm' variant='ghost' onClick={() => actions.setVastu({ disabledRules: [] })}>Enable all</Button>}
                    <Button size='sm' variant='primary' onClick={close}>Done</Button>
                </>
            )}
        >
            <div className='flex flex-col gap-3'>
                <div className='flex flex-wrap gap-2'>
                    <div className='relative min-w-[200px] flex-1'>
                        <Search className='pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-[#8d867a]' />
                        <input className={cn(inputClass, 'pl-7')} value={query} onChange={event => setQuery(event.target.value)} placeholder='Search rules, rooms or objects' aria-label='Search rules' data-autofocus />
                    </div>
                    <Select ariaLabel='Category' className='w-48' value={category} onChange={setCategory} options={[{ value: 'all', label: 'All categories' }, ...categories.map(value => ({ value, label: CATEGORY_LABELS[value] }))]} />
                    <Select ariaLabel='Severity' className='w-36' value={severity} onChange={setSeverity} options={[{ value: 'all', label: 'All severities' }, { value: 'major', label: 'Major' }, { value: 'moderate', label: 'Moderate' }, { value: 'minor', label: 'Advisory' }]} />
                </div>
                <p className='text-[11px] leading-snug text-[#8d867a]'>Severity describes how consistently a rule is repeated across sources and whether it touches a principal zone. It is not a measured effect, and the studio never combines findings into a weighted score.</p>
                {rules.length
                    ? (
                        <ul className='flex flex-col gap-1.5'>
                            {rules.map(rule => <RuleRow key={rule.id} rule={rule} enabled={!disabled.has(rule.id)} />)}
                        </ul>
                    )
                    : <p className='py-6 text-center text-[12px] text-[#8d867a]'>No rules match this search.</p>}
            </div>
        </Dialog>
    )
}
