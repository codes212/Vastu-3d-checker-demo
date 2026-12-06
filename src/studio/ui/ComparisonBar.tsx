import type { ReactNode } from 'react'

import { castDraft, produce } from 'immer'
import { Check, CopyPlus, RotateCcw, X } from 'lucide-react'
import { nowIso } from '@/studio/model/factory'
import { useStudio } from '@/studio/store/studio'
import { saveNow, startProject } from '@/studio/persistence/session'
import { analyseProject, complianceShare } from '@/studio/vastu/engine'
import { Button, Segmented } from '@/studio/ui/primitives'

const summary = (findings: number, major: number, share: number) => `${findings} finding${findings === 1 ? '' : 's'}${major ? `, ${major} major` : ''}, ${share}% of checks pass`

/** Before and after switch shown over the canvases whenever a comparison is active. */
export const ComparisonBar = (): ReactNode => {
    const comparison = useStudio(state => state.comparison)
    const project = useStudio(state => state.project)

    if (!comparison) return null

    const before = analyseProject(comparison.baseline)
    const after = analyseProject(project)
    const state = useStudio.getState()

    const keep = () => {
        state.setComparison(null)
        state.notify('Changes kept.', 'success')
    }

    const revert = () => {
        const baseline = comparison.baseline
        state.commit(draft => {
            draft.floors = castDraft(baseline.floors)
            draft.site = castDraft(baseline.site)
        })
        state.setComparison(null)
        state.notify('Reverted to the state before the remedies. Undo brings them back.', 'info')
    }

    const saveAsNew = async () => {
        const current = useStudio.getState().project
        const copy = produce(current, draft => {
            draft.id = null
            draft.name = `${current.name} (corrected)`
            draft.meta.source = 'duplicate'
            draft.meta.scratch = false
            draft.meta.createdAt = nowIso()
        })
        startProject(copy)
        useStudio.getState().setComparison({ baseline: comparison.baseline, label: 'the original design', showing: 'after', source: 'version' })
        const ok = await saveNow({ silent: true })
        useStudio.getState().notify(ok ? 'Saved the corrected layout as a new design. The original was not changed.' : 'The new design could not be saved. Try Save again.', ok ? 'success' : 'error')
    }

    return (
        <div className='pointer-events-auto flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#1f1d1a]/95 px-2.5 py-1.5 text-[11.5px] text-[#e3dacb] shadow-xl backdrop-blur'>
            <Segmented
                ariaLabel='Before or after'
                size='xs'
                value={comparison.showing}
                onChange={showing => state.setComparison({ ...comparison, showing })}
                options={[{ value: 'before', label: 'Before' }, { value: 'after', label: 'After' }]}
            />
            <div className='flex min-w-0 flex-col leading-tight'>
                <span className='truncate text-[11px] text-[#a8a093]'>
                    Comparing with {comparison.label}
                </span>
                <span className='truncate'>
                    <span className={comparison.showing === 'before' ? 'font-semibold text-[#efe6d4]' : ''}>{summary(before.findings.length, before.counts.major, Math.round(complianceShare(before) * 100))}</span>
                    <span className='px-1.5 text-[#7d766b]'>to</span>
                    <span className={comparison.showing === 'after' ? 'font-semibold text-[#efe6d4]' : ''}>{summary(after.findings.length, after.counts.major, Math.round(complianceShare(after) * 100))}</span>
                </span>
            </div>
            {comparison.source === 'remedy'
                ? (
                    <div className='flex items-center gap-1'>
                        <Button size='xs' variant='primary' onClick={keep}><Check className='size-3' />Keep</Button>
                        <Button size='xs' onClick={revert}><RotateCcw className='size-3' />Revert</Button>
                        <Button size='xs' onClick={() => void saveAsNew()}><CopyPlus className='size-3' />Save as new design</Button>
                    </div>
                )
                : <Button size='xs' variant='ghost' onClick={() => state.setComparison(null)} aria-label='Close comparison'><X className='size-3.5' />Close</Button>}
        </div>
    )
}
