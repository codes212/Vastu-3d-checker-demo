import type { ReactNode } from 'react'
import type { ProjectListItem } from '@/studio/persistence/api'

import { useEffect, useState } from 'react'
import { FilePlus2, Home, Loader2, Swords, Upload, Wand2 } from 'lucide-react'
import { useStudio } from '@/studio/store/studio'
import { listProjects } from '@/studio/persistence/api'
import { newBlankProject, openProject } from '@/studio/persistence/session'
import { generateLayout } from '@/studio/sim/simActions'
import { PlanThumb } from '@/studio/ui/PlanThumb'
import { Dialog } from '@/studio/ui/primitives'

const Choice = ({ icon, title, text, onClick }: { icon: ReactNode, title: string, text: string, onClick: () => void }): ReactNode => (
    <button
        type='button'
        onClick={onClick}
        className='group flex items-start gap-3 rounded-xl p-3 text-left ring-1 ring-white/[0.07] transition-colors hover:bg-white/[0.04] hover:ring-[#e0a043]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
    >
        <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#e0a043]/12 text-[#f3c47a] ring-1 ring-[#e0a043]/25 group-hover:bg-[#e0a043]/20'>{icon}</span>
        <span className='min-w-0'>
            <span className='block text-[13px] font-semibold text-[#f5ecdb]'>{title}</span>
            <span className='mt-0.5 block text-[11.5px] leading-snug text-[#a8a093]'>{text}</span>
        </span>
    </button>
)

export const WelcomeDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const openDialog = useStudio(state => state.openDialog)
    const setPanel = useStudio(state => state.setPanel)
    const [recent, setRecent] = useState<ProjectListItem[] | null>(null)

    useEffect(() => {
        listProjects().then(items => setRecent(items.slice(0, 4))).catch(() => setRecent([]))
    }, [])

    return (
        <Dialog
            open
            onClose={close}
            width='lg'
            title='Vastu Interactive Studio'
            description='Design, visualise, analyse, simulate, correct and compare. Draw or upload a plan, furnish it, walk through it in 3D and test it against a sourced Vastu rule set.'
        >
            <div className='grid gap-2 sm:grid-cols-2'>
                <Choice icon={<FilePlus2 className='size-4' />} title='Blank plot' text='Start from an empty plot with your dimensions and North direction.' onClick={() => openDialog({ type: 'new-project' })} />
                <Choice icon={<Upload className='size-4' />} title='Upload a floor plan' text='JPG, PNG, PDF, SVG or DXF. Calibrate, trace or detect walls, then confirm.' onClick={() => {
                    newBlankProject({ name: 'Uploaded plan' })
                    openDialog({ type: 'upload' })
                }} />
                <Choice icon={<Home className='size-4' />} title='Sample home' text='A furnished, Vastu-oriented 3BHK to explore every tool right away.' onClick={() => {
                    generateLayout({ template: '3bhk', intent: 'vastu', difficulty: 'intermediate', furnish: true, seed: 271828 })
                    close()
                }} />
                <Choice icon={<Wand2 className='size-4' />} title='Random chart generator' text='Generate a valid property: apartments, villas, offices, shops, industrial or irregular plots.' onClick={() => openDialog({ type: 'generator' })} />
                <Choice icon={<Swords className='size-4' />} title='Dosha simulator' text='Ten challenge modes on generated homes with hints and scoring.' onClick={() => {
                    setPanel('simulator')
                    close()
                }} />
            </div>

            <div className='mt-5'>
                <h3 className='mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#a8a093]'>Recent designs</h3>
                {!recent && <p className='flex items-center gap-2 text-[12px] text-[#8d867a]'><Loader2 className='size-3.5 animate-spin' />Loading</p>}
                {recent && !recent.length && <p className='text-[12px] text-[#8d867a]'>Saved designs will appear here.</p>}
                <div className='grid gap-2 sm:grid-cols-4'>
                    {recent?.map(item => (
                        <button key={item.id} type='button' onClick={() => void openProject(item.id)} className='flex flex-col gap-1.5 rounded-lg p-1.5 text-left ring-1 ring-white/[0.07] hover:bg-white/[0.04]'>
                            <PlanThumb preview={item.preview} className='aspect-[4/3] w-full rounded-md' />
                            <span className='truncate px-0.5 text-[11.5px] text-[#e3dacb]'>{item.name}</span>
                        </button>
                    ))}
                </div>
            </div>
        </Dialog>
    )
}
