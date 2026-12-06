import type { ReactNode } from 'react'

import { useState } from 'react'
import { Lightbulb, LogOut, PanelLeftOpen, Swords } from 'lucide-react'
import { useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { evaluateChallenge, getChallenge } from '@/studio/sim/challenges'
import { exitChallenge, giveHint } from '@/studio/sim/simActions'
import { Button } from '@/studio/ui/primitives'

/** Compact challenge status over the canvases, for when the simulator panel is closed. */
export const SimulationBar = (): ReactNode => {
    const simulation = useStudio(state => state.simulation)
    const project = useStudio(state => state.project)
    const panel = useStudio(state => state.panel)
    const [hint, setHint] = useState<string | null>(null)

    if (!simulation || panel === 'simulator') return null

    const info = getChallenge(simulation.mode)
    const status = evaluateChallenge(simulation, project, analyseProject(project))

    return (
        <div className='pointer-events-auto flex max-w-[calc(100%-1rem)] flex-col gap-1 rounded-lg border border-[#e0a043]/30 bg-[#1f1d1a]/95 px-2.5 py-1.5 text-[11.5px] text-[#e3dacb] shadow-xl backdrop-blur'>
            <div className='flex flex-wrap items-center gap-2'>
                <Swords className='size-3.5 text-[#e0a043]' />
                <span className='font-semibold text-[#f5ecdb]'>{info.title}</span>
                <span className='text-[#a8a093]'>{status.headline}</span>
                <span className='font-mono text-[#f3c47a]'>{status.score} pts</span>
                <span className='text-[10.5px] text-[#7d766b]'>moves {simulation.moves}{simulation.maxMoves ? ` of ${simulation.maxMoves}` : ''}</span>
                <div className='flex items-center gap-1'>
                    {!info.usesQuiz && !simulation.completed && <Button size='xs' onClick={() => setHint(giveHint())}><Lightbulb className='size-3' />Hint</Button>}
                    <Button size='xs' onClick={() => useStudio.getState().setPanel('simulator')}><PanelLeftOpen className='size-3' />Challenge panel</Button>
                    <Button size='xs' variant='ghost' onClick={exitChallenge} aria-label='Exit challenge'><LogOut className='size-3' /></Button>
                </div>
            </div>
            {hint && <p className='max-w-[520px] text-[11px] leading-snug text-[#f3d7a8]'>{hint}</p>}
        </div>
    )
}
