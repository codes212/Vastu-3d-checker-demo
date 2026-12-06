import type { ReactNode } from 'react'
import type { Finding } from '@/studio/vastu/engine'
import type { Severity } from '@/studio/vastu/rules'

import { useState } from 'react'
import { ChevronDown, CircleAlert, Info, ShieldCheck, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { useStudio } from '@/studio/store/studio'
import { ZONE_INFO, zoneLabel } from '@/studio/vastu/directions'
import { analyseProject, complianceShare } from '@/studio/vastu/engine'
import { BASIS_LABELS, CONFIDENCE_LABELS, getRule, RULE_SET_NAME, RULE_SET_VERSION, SEVERITY_LABELS } from '@/studio/vastu/rules'
import { Badge, Button, Section } from '@/studio/ui/primitives'

const tone = (severity: Severity) => severity === 'major' ? 'major' : severity === 'moderate' ? 'moderate' : 'minor'

const focusFinding = (finding: Finding) => {
    const state = useStudio.getState()

    if (state.activeFloorId !== finding.floorId) state.setActiveFloor(finding.floorId)

    state.setHighlight({
        roomIds: finding.subject.kind === 'room' ? [finding.subject.id] : [],
        objectIds: finding.subject.kind === 'object' ? [finding.subject.id] : [],
        openingIds: finding.subject.kind === 'opening' ? [finding.subject.id] : [],
        zone: finding.zone,
        floorId: finding.floorId
    })

    const floor = state.project.floors.find(entry => entry.id === finding.floorId)
    if (!floor) return

    let target: { x: number, y: number } | null = null

    if (finding.subject.kind === 'room') {
        target = getFloorGeometry(floor).rooms.get(finding.subject.id)?.centroid ?? floor.rooms.find(room => room.id === finding.subject.id)?.anchor ?? null
        state.select([{ kind: 'room', id: finding.subject.id }])
    }
    if (finding.subject.kind === 'object') {
        target = floor.objects.find(object => object.id === finding.subject.id)?.position ?? null
        state.select([{ kind: 'object', id: finding.subject.id }])
    }
    if (finding.subject.kind === 'opening') {
        state.select([{ kind: 'opening', id: finding.subject.id }])
    }

    if (target) state.requestView2d('focus', target)
    state.requestCamera('focus')
}

const FindingCard = ({ finding, highlighted }: { finding: Finding, highlighted: boolean }): ReactNode => {
    const [open, setOpen] = useState(false)
    const rule = getRule(finding.ruleId)

    return (
        <li className={cn('rounded-lg ring-1 transition-colors', highlighted ? 'bg-[#d9574a]/10 ring-[#d9574a]/40' : 'bg-black/20 ring-white/[0.05] hover:ring-white/10')}>
            <button type='button' onClick={() => focusFinding(finding)} className='flex w-full flex-col gap-1 px-2.5 pb-1.5 pt-2 text-left'>
                <span className='flex items-center gap-1.5'>
                    <Badge tone={tone(finding.severity)}>{SEVERITY_LABELS[finding.severity]}</Badge>
                    {finding.zone && <span className='rounded px-1 text-[9.5px] font-bold text-white' style={{ background: ZONE_INFO[finding.zone].color }}>{finding.zone}</span>}
                    <span className='truncate text-[11.5px] font-medium text-[#efe6d4]'>{finding.ruleName}</span>
                </span>
                <span className='text-[11px] leading-snug text-[#bdb4a5]'>{finding.message}</span>
                <span className='text-[10px] text-[#7d766b]'>{finding.floorName} | click to locate</span>
            </button>
            {rule && (
                <>
                    <button type='button' onClick={() => setOpen(!open)} aria-expanded={open} className='flex w-full items-center gap-1 border-t border-white/[0.05] px-2.5 py-1 text-[10.5px] text-[#a8a093] hover:text-[#e3dacb]'>
                        <ChevronDown className={cn('size-3 transition-transform', !open && '-rotate-90')} />
                        Why, sources and remedies
                    </button>
                    {open && (
                        <div className='flex flex-col gap-2 px-2.5 pb-2.5 text-[11px] leading-snug'>
                            <p className='text-[#d8cfbf]'>{rule.explanation}</p>
                            <div className='flex flex-wrap gap-1'>
                                <Badge tone='info'>{BASIS_LABELS[rule.basis]}</Badge>
                                <Badge tone='info'>{CONFIDENCE_LABELS[rule.confidence]}</Badge>
                                <Badge tone='neutral'>{rule.id}</Badge>
                            </div>
                            <div>
                                <p className='font-semibold text-[#8fdcb0]'>Architectural correction</p>
                                <ul className='mt-0.5 list-disc pl-4 text-[#bdb4a5]'>
                                    {rule.corrections.map(correction => <li key={correction}>{correction}</li>)}
                                </ul>
                            </div>
                            {rule.remedies.length > 0 && (
                                <div>
                                    <p className='font-semibold text-[#f3c47a]'>Traditional remedies</p>
                                    <ul className='mt-0.5 list-disc pl-4 text-[#bdb4a5]'>
                                        {rule.remedies.map(remedy => (
                                            <li key={remedy.text}>
                                                {remedy.text}
                                                {remedy.assetId && <span className='text-[#8d867a]'> ({getAsset(remedy.assetId)?.name})</span>}
                                                {remedy.limits && <span className='block text-[10.5px] text-[#8d867a]'>{remedy.limits}</span>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {rule.exceptions.length > 0 && <p className='text-[#8d867a]'><span className='font-semibold'>Known exceptions: </span>{rule.exceptions.join(' ')}</p>}
                            <p className='text-[10.5px] text-[#7d766b]'><span className='font-semibold'>Source: </span>{rule.source}</p>
                            <p className='text-[10.5px] text-[#7d766b]'><span className='font-semibold'>Severity: </span>{rule.severityReason}</p>
                        </div>
                    )}
                </>
            )}
        </li>
    )
}

export const AnalysisPanel = (): ReactNode => {
    const project = useStudio(state => state.project)
    const highlight = useStudio(state => state.highlight)
    const [filter, setFilter] = useState<'all' | Severity>('all')
    const analysis = analyseProject(project)
    const compliance = Math.round(complianceShare(analysis) * 100)
    const findings = filter === 'all' ? analysis.findings : analysis.findings.filter(finding => finding.severity === filter)
    const state = useStudio.getState()

    return (
        <div>
            <Section title='Overall analysis'>
                <div className='flex flex-col gap-2.5'>
                    <div className='flex items-center gap-3'>
                        <div className='relative size-16 shrink-0'>
                            <svg viewBox='0 0 36 36' className='size-16 -rotate-90' aria-hidden='true'>
                                <circle cx='18' cy='18' r='15.5' fill='none' stroke='rgba(255,255,255,0.08)' strokeWidth='3.5' />
                                <circle cx='18' cy='18' r='15.5' fill='none' stroke={compliance >= 85 ? '#4caf7a' : compliance >= 60 ? '#e3b341' : '#d9574a'} strokeWidth='3.5' strokeDasharray={`${(compliance / 100) * 97.4} 97.4`} strokeLinecap='round' />
                            </svg>
                            <span className='absolute inset-0 flex items-center justify-center text-[14px] font-semibold text-[#efe6d4]'>{compliance}%</span>
                        </div>
                        <div className='min-w-0 text-[11px] leading-snug text-[#a8a093]'>
                            <p className='text-[12px] font-medium text-[#efe6d4]'>{analysis.passed} of {analysis.applicable} applicable checks pass</p>
                            <p>{analysis.findings.length} findings in {project.floors.length} floor{project.floors.length === 1 ? '' : 's'}. Counted, not weighted.</p>
                        </div>
                    </div>
                    <div className='grid grid-cols-4 gap-1'>
                        {(['all', 'major', 'moderate', 'minor'] as const).map(key => (
                            <button
                                key={key}
                                type='button'
                                onClick={() => setFilter(key)}
                                className={cn('rounded-md py-1 text-[10.5px] ring-1', filter === key ? 'bg-[#efe6d4] text-[#1c1b19] ring-transparent' : 'text-[#bdb4a5] ring-white/10 hover:text-white')}
                                aria-pressed={filter === key}
                            >
                                {key === 'all' ? `All ${analysis.findings.length}` : `${SEVERITY_LABELS[key]} ${analysis.counts[key]}`}
                            </button>
                        ))}
                    </div>
                    <div className='flex gap-1.5'>
                        <Button size='sm' variant='primary' className='flex-1' onClick={() => state.openDialog({ type: 'remedies' })} disabled={!analysis.findings.length}><Sparkles className='size-3.5' />Suggest remedies</Button>
                        {highlight && <Button size='sm' variant='ghost' onClick={() => state.setHighlight(null)}>Clear highlight</Button>}
                    </div>
                </div>
            </Section>

            {analysis.notices.length > 0 && (
                <Section title='Notes'>
                    <ul className='flex flex-col gap-1.5'>
                        {analysis.notices.map(notice => (
                            <li key={notice} className='flex gap-1.5 text-[11px] leading-snug text-[#f2cd6e]'>
                                <Info className='mt-0.5 size-3.5 shrink-0' />
                                {notice}
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            <Section title='Detected doshas'>
                {!findings.length && (
                    <p className='flex items-center gap-2 text-[11.5px] text-[#8fdcb0]'>
                        <ShieldCheck className='size-4' />
                        {analysis.findings.length ? 'No findings in this filter.' : 'No findings: every applicable check passes.'}
                    </p>
                )}
                <ul className='flex flex-col gap-1.5'>
                    {findings.map(finding => (
                        <FindingCard
                            key={finding.id}
                            finding={finding}
                            highlighted={Boolean(highlight && (highlight.roomIds.includes(finding.subject.id) || highlight.objectIds.includes(finding.subject.id) || highlight.openingIds.includes(finding.subject.id)))}
                        />
                    ))}
                </ul>
            </Section>

            <Section title='Rooms by zone' defaultOpen={false}>
                <ul className='flex flex-col gap-1'>
                    {project.floors.flatMap(floor => floor.rooms.map(room => ({ floor, room }))).map(({ floor, room }) => {
                        const info = analysis.rooms[room.id]
                        return (
                            <li key={room.id} className='flex items-center justify-between gap-2 text-[11px]'>
                                <span className='truncate text-[#d8cfbf]'>{room.name} <span className='text-[#7d766b]'>{project.floors.length > 1 ? `(${floor.name})` : ''}</span></span>
                                {info?.zone
                                    ? <span className='shrink-0 rounded px-1.5 text-[10px] font-bold text-white' style={{ background: ZONE_INFO[info.zone].color }}>{zoneLabel(info.zone)}</span>
                                    : <span className='shrink-0 text-[10px] text-[#ff9d8f]'>not enclosed</span>}
                            </li>
                        )
                    })}
                </ul>
            </Section>

            {analysis.entrances.length > 0 && (
                <Section title='Main entrance' defaultOpen={false}>
                    {analysis.entrances.map(entrance => (
                        <p key={entrance.openingId} className='text-[11px] leading-snug text-[#d8cfbf]'>
                            {zoneLabel(entrance.zone)}, bearing {Math.round(entrance.bearing)}°{entrance.pada ? `, outer pada ${entrance.pada.side}${entrance.pada.index} (${entrance.pada.name})` : ''}.
                        </p>
                    ))}
                </Section>
            )}

            <div className='flex gap-2 px-3 py-3 text-[10.5px] leading-snug text-[#7d766b]'>
                <CircleAlert className='mt-0.5 size-3.5 shrink-0' />
                {RULE_SET_NAME}, version {RULE_SET_VERSION}. Every finding cites its basis and source; Vastu schools differ, and severity reflects how consistently a rule is repeated, not a measured effect.
            </div>
        </div>
    )
}
