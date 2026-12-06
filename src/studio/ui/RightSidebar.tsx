import type { ReactNode } from 'react'

import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { AnalysisPanel } from '@/studio/ui/AnalysisPanel'
import { PropertiesPanel } from '@/studio/ui/Inspector'
import { IconButton } from '@/studio/ui/primitives'

/** Right-hand inspector with the selection properties and the Vastu analysis. */
export const RightSidebar = (): ReactNode => {
    const open = useStudio(state => state.inspectorOpen)
    const tab = useStudio(state => state.inspectorTab)
    const project = useStudio(state => state.project)
    const state = useStudio.getState()
    const findings = analyseProject(project).findings.length

    if (!open) {
        return (
            <div className='flex w-10 shrink-0 flex-col items-center border-l border-black/40 bg-chrome py-2'>
                <IconButton label='Open the inspector' tooltipSide='left' onClick={() => state.setInspector(true)}>
                    <PanelRightOpen className='size-4' />
                </IconButton>
            </div>
        )
    }

    return (
        <aside className='flex w-[312px] shrink-0 flex-col border-l border-black/40 bg-panel max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-30 max-xl:shadow-2xl' aria-label='Inspector'>
            <div className='flex h-10 shrink-0 items-center gap-1 border-b border-white/[0.06] px-2'>
                <div role='tablist' aria-label='Inspector' className='flex flex-1 gap-1'>
                    {(['properties', 'analysis'] as const).map(key => (
                        <button
                            key={key}
                            type='button'
                            role='tab'
                            aria-selected={tab === key}
                            onClick={() => state.setInspector(true, key)}
                            className={cn(
                                'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]',
                                tab === key ? 'bg-white/10 text-[#f5ecdb]' : 'text-[#a8a093] hover:text-[#efe6d4]'
                            )}
                        >
                            {key === 'properties' ? 'Properties' : 'Vastu analysis'}
                            {key === 'analysis' && findings > 0 && <span className='rounded bg-[#d9574a]/25 px-1 text-[10px] font-bold text-[#ff9d8f]'>{findings}</span>}
                        </button>
                    ))}
                </div>
                <IconButton label='Close the inspector' tooltipSide='left' size='sm' onClick={() => state.setInspector(false)}>
                    <PanelRightClose className='size-4' />
                </IconButton>
            </div>
            <div className='studio-scroll min-h-0 flex-1 overflow-y-auto' role='tabpanel'>
                {tab === 'properties' ? <PropertiesPanel /> : <AnalysisPanel />}
            </div>
        </aside>
    )
}
