import type { ReactNode } from 'react'
import type { RemedySuggestion } from '@/studio/sim/autoremedy'
import type { Finding } from '@/studio/vastu/engine'

import { useMemo, useState } from 'react'
import { castDraft, produce } from 'immer'
import { Check, Hammer, Info, MoveRight, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { nowIso } from '@/studio/model/factory'
import { useStudio } from '@/studio/store/studio'
import { saveNow, startProject } from '@/studio/persistence/session'
import { applySuggestions, suggestRemedies } from '@/studio/sim/autoremedy'
import { ZONE_INFO } from '@/studio/vastu/directions'
import { analyseProject } from '@/studio/vastu/engine'
import { SEVERITY_LABELS } from '@/studio/vastu/rules'
import { Badge, Button, Dialog, EmptyState, Segmented } from '@/studio/ui/primitives'

type Filter = 'all' | RemedySuggestion['category']

const CHANGE_KINDS = new Set<RemedySuggestion['kind']>(['architectural', 'relocate', 'rotate'])

const categoryTone = (category: RemedySuggestion['category']) => category === 'Architectural correction' ? 'success' : category === 'Rearrangement' ? 'info' : 'accent'

const categoryIcon = (category: RemedySuggestion['category']) => category === 'Architectural correction'
    ? <Hammer className='size-3' />
    : category === 'Rearrangement'
        ? <MoveRight className='size-3' />
        : <Sparkles className='size-3' />

const SuggestionRow = ({ suggestion, selected, onToggle, onApplyOne }: { suggestion: RemedySuggestion, selected: boolean, onToggle: () => void, onApplyOne: () => void }): ReactNode => {
    const applicable = Boolean(suggestion.apply)

    return (
        <li className={cn('flex gap-2.5 rounded-md p-2 ring-1 transition-colors', selected ? 'bg-[#e0a043]/10 ring-[#e0a043]/40' : 'bg-black/15 ring-white/[0.05]')}>
            {applicable
                ? (
                    <button
                        type='button'
                        role='checkbox'
                        aria-checked={selected}
                        aria-label={`Select: ${suggestion.title}`}
                        onClick={onToggle}
                        className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded ring-1', selected ? 'bg-[#e0a043] text-[#1c1b19] ring-[#e0a043]' : 'ring-white/25 hover:ring-white/50')}
                    >
                        {selected && <Check className='size-3' />}
                    </button>
                )
                : <Info className='mt-0.5 size-4 shrink-0 text-[#8d867a]' />}
            <div className='min-w-0 flex-1'>
                <div className='flex flex-wrap items-center gap-1.5'>
                    <Badge tone={categoryTone(suggestion.category)}>{categoryIcon(suggestion.category)}{suggestion.category}</Badge>
                    <span className='text-[12px] font-medium text-[#efe6d4]'>{suggestion.title}</span>
                </div>
                <p className='mt-0.5 text-[11px] leading-snug text-[#bdb4a5]'>{suggestion.description}</p>
                {suggestion.limits && <p className='mt-0.5 text-[10.5px] leading-snug text-[#8d867a]'>{suggestion.limits}</p>}
                {!applicable && <p className='mt-0.5 text-[10.5px] text-[#8d867a]'>Advice only: this needs a design or construction decision, so nothing is changed automatically.</p>}
            </div>
            {applicable && <Button size='xs' variant='ghost' className='self-start' onClick={onApplyOne}>Apply only this</Button>}
        </li>
    )
}

const FindingGroup = ({ finding, items, selected, onToggle, onApplyOne }: { finding: Finding, items: RemedySuggestion[], selected: Set<string>, onToggle: (suggestion: RemedySuggestion) => void, onApplyOne: (suggestion: RemedySuggestion) => void }): ReactNode => (
    <section className='rounded-lg bg-black/20 p-2.5 ring-1 ring-white/[0.06]'>
        <div className='mb-2 flex flex-wrap items-center gap-1.5'>
            <Badge tone={finding.severity === 'major' ? 'major' : finding.severity === 'moderate' ? 'moderate' : 'minor'}>{SEVERITY_LABELS[finding.severity]}</Badge>
            {finding.zone && <span className='rounded px-1 text-[9.5px] font-bold text-white' style={{ background: ZONE_INFO[finding.zone].color }}>{finding.zone}</span>}
            <span className='text-[12.5px] font-semibold text-[#f5ecdb]'>{finding.ruleName}</span>
            <span className='text-[10.5px] text-[#7d766b]'>{finding.floorName}</span>
        </div>
        <p className='mb-2 text-[11px] leading-snug text-[#a8a093]'>{finding.message}</p>
        <ul className='flex flex-col gap-1.5'>
            {items.map(item => (
                <SuggestionRow key={item.id} suggestion={item} selected={selected.has(item.id)} onToggle={() => onToggle(item)} onApplyOne={() => onApplyOne(item)} />
            ))}
        </ul>
    </section>
)

export const RemediesDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const project = useStudio(state => state.project)
    const [filter, setFilter] = useState<Filter>('all')
    const [target, setTarget] = useState<'this' | 'copy'>('this')
    const [selected, setSelected] = useState<Set<string>>(() => new Set())
    const [busy, setBusy] = useState(false)

    const analysis = analyseProject(project)
    const suggestions = useMemo(() => suggestRemedies(project), [project])

    const groups = analysis.findings
        .map(finding => ({ finding, items: suggestions.filter(item => item.findingId === finding.id && (filter === 'all' || item.category === filter)) }))
        .filter(group => group.items.length)

    const counts = {
        'Architectural correction': suggestions.filter(item => item.category === 'Architectural correction').length,
        Rearrangement: suggestions.filter(item => item.category === 'Rearrangement').length,
        'Traditional remedy': suggestions.filter(item => item.category === 'Traditional remedy').length
    }

    const toggle = (suggestion: RemedySuggestion) => {
        setSelected(current => {
            const next = new Set(current)
            if (next.has(suggestion.id)) {
                next.delete(suggestion.id)
                return next
            }

            if (CHANGE_KINDS.has(suggestion.kind)) {
                for (const other of suggestions) {
                    if (other.id !== suggestion.id && other.findingId === suggestion.findingId && CHANGE_KINDS.has(other.kind)) next.delete(other.id)
                }
            }

            next.add(suggestion.id)
            return next
        })
    }

    const selectRearrangements = () => {
        const next = new Set<string>()
        const usedFindings = new Set<string>()
        for (const suggestion of suggestions) {
            if (!suggestion.apply || suggestion.category === 'Traditional remedy') continue
            if (usedFindings.has(suggestion.findingId)) continue
            usedFindings.add(suggestion.findingId)
            next.add(suggestion.id)
        }
        setSelected(next)
    }

    const apply = async (chosen: RemedySuggestion[]) => {
        const applicable = chosen.filter(item => item.apply)
        if (!applicable.length || busy) return

        setBusy(true)
        const state = useStudio.getState()

        if (target === 'this' && state.project.id && !state.project.meta.scratch && state.revision !== state.savedRevision) {
            await saveNow({ silent: true })
        }

        const before = useStudio.getState().project
        const after = applySuggestions(before, applicable)
        const beforeCount = analyseProject(before).findings.length
        const afterCount = analyseProject(after).findings.length
        const traditional = applicable.filter(item => item.category === 'Traditional remedy').length
        const outcome = `${applicable.length} change${applicable.length === 1 ? '' : 's'} applied. Findings: ${beforeCount} before, ${afterCount} after.${traditional ? ' Traditional remedies do not clear findings.' : ''}`

        if (target === 'copy') {
            const copy = produce(after, draft => {
                draft.id = null
                draft.name = `${before.name} (corrected)`
                draft.meta.source = 'duplicate'
                draft.meta.scratch = true
                draft.meta.createdAt = nowIso()
            })
            startProject(copy)
            useStudio.getState().setComparison({ baseline: before, label: 'the original design', showing: 'after', source: 'version' })
            useStudio.getState().notify(`Opened as a new, unsaved design; the original is untouched. ${outcome}`, 'success')
        }
        else {
            useStudio.getState().commit(draft => {
                draft.floors = castDraft(after.floors)
            })
            useStudio.getState().setComparison({ baseline: before, label: 'before the remedies', showing: 'after', source: 'remedy' })
            useStudio.getState().notify(`${outcome} Review with Before and After, then keep or revert.`, 'success')
        }

        useStudio.getState().setHighlight(null)
        setBusy(false)
        close()
    }

    const selectedList = suggestions.filter(item => selected.has(item.id))

    return (
        <Dialog
            open
            onClose={close}
            width='xl'
            title='Corrections and remedies'
            description='Each finding lists architectural corrections first, then rearrangements, then traditional remedies. Applying them is reversible and you can review the result with a before and after comparison.'
            footer={(
                <>
                    <span className='mr-auto hidden text-[11px] text-[#8d867a] sm:inline'>{selected.size} selected</span>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button onClick={selectRearrangements} disabled={!suggestions.some(item => item.apply && item.category !== 'Traditional remedy')}>Select one fix per finding</Button>
                    <Button variant='primary' onClick={() => void apply(selectedList)} disabled={!selected.size || busy}>Apply selected</Button>
                </>
            )}
        >
            {!analysis.findings.length
                ? <EmptyState icon={<Check className='size-6' />} title='No findings to correct'>Every applicable check in the active rule set passes.</EmptyState>
                : (
                    <div className='flex flex-col gap-3'>
                        <div className='flex flex-wrap items-center gap-2'>
                            <Segmented
                                ariaLabel='Filter suggestions'
                                size='xs'
                                value={filter}
                                onChange={setFilter}
                                options={[
                                    { value: 'all', label: `All ${suggestions.length}` },
                                    { value: 'Architectural correction', label: `Architectural ${counts['Architectural correction']}` },
                                    { value: 'Rearrangement', label: `Rearrange ${counts.Rearrangement}` },
                                    { value: 'Traditional remedy', label: `Traditional ${counts['Traditional remedy']}` }
                                ]}
                            />
                            <div className='flex-1' />
                            <span className='text-[11px] text-[#8d867a]'>Apply to</span>
                            <Segmented
                                ariaLabel='Apply to'
                                size='xs'
                                value={target}
                                onChange={setTarget}
                                options={[{ value: 'this', label: 'This design' }, { value: 'copy', label: 'A new copy' }]}
                            />
                        </div>

                        <p className='flex gap-2 rounded-md bg-[#e0a043]/8 p-2.5 text-[11px] leading-snug text-[#e9d6b4]'>
                            <Info className='mt-0.5 size-3.5 shrink-0' />
                            Architectural corrections change the layout and are what actually resolve a finding. Traditional remedies are placed as objects or finishes for reference: they do not change the architecture, and the analysis keeps reporting the underlying finding.
                        </p>

                        {groups.length
                            ? groups.map(group => (
                                <FindingGroup
                                    key={group.finding.id}
                                    finding={group.finding}
                                    items={group.items}
                                    selected={selected}
                                    onToggle={toggle}
                                    onApplyOne={suggestion => void apply([suggestion])}
                                />
                            ))
                            : <p className='py-6 text-center text-[12px] text-[#8d867a]'>No suggestions in this category.</p>}

                        {analysis.findings.length > 0 && !suggestions.length && (
                            <p className='text-[11.5px] text-[#a8a093]'>The findings here have no automatic suggestion. Open each one in the analysis panel for its corrections and sources.</p>
                        )}
                    </div>
                )}
        </Dialog>
    )
}
