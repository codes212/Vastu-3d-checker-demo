import type { ReactNode } from 'react'
import type { PanelId } from '@/studio/store/studio'

import {
    Armchair,
    Compass,
    FolderOpen,
    Gem,
    Layers,
    Palette,
    PencilRuler,
    Swords,
    X
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudio } from '@/studio/store/studio'
import { IconButton } from '@/studio/ui/primitives'
import { LayersPanel } from '@/studio/ui/panels/LayersPanel'
import { LibraryPanel } from '@/studio/ui/panels/LibraryPanel'
import { MaterialsPanel } from '@/studio/ui/panels/MaterialsPanel'
import { ProjectsPanel } from '@/studio/ui/panels/ProjectsPanel'
import { SimulatorPanel } from '@/studio/ui/panels/SimulatorPanel'
import { StructurePanel } from '@/studio/ui/panels/StructurePanel'
import { VastuPanel } from '@/studio/ui/panels/VastuPanel'

const ITEMS: Array<{ id: PanelId, label: string, icon: ReactNode, title: string }> = [
    { id: 'projects', label: 'Projects', icon: <FolderOpen className='size-[18px]' />, title: 'Projects and saved designs' },
    { id: 'structure', label: 'Build', icon: <PencilRuler className='size-[18px]' />, title: 'Plot, floors, walls, rooms, doors, windows and plan upload' },
    { id: 'library', label: 'Furniture', icon: <Armchair className='size-[18px]' />, title: 'Furniture, decoration, lighting and landscaping' },
    { id: 'remedies', label: 'Vastu objects', icon: <Gem className='size-[18px]' />, title: 'Vastu objects, paintings, yantras and remedies' },
    { id: 'materials', label: 'Materials', icon: <Palette className='size-[18px]' />, title: 'Wall colours, floor finishes and textures' },
    { id: 'vastu', label: 'Vastu zones', icon: <Compass className='size-[18px]' />, title: 'Zones, mandala, methodology and rules' },
    { id: 'simulator', label: 'Simulator', icon: <Swords className='size-[18px]' />, title: 'Dosha simulator and random chart generator' },
    { id: 'layers', label: 'Layers', icon: <Layers className='size-[18px]' />, title: 'Visibility of plan layers' }
]

const TITLES: Record<PanelId, string> = {
    projects: 'Projects',
    structure: 'Build',
    library: 'Furniture and decor',
    remedies: 'Vastu objects and remedies',
    materials: 'Materials and colours',
    vastu: 'Vastu zones and analysis',
    simulator: 'Dosha simulator',
    layers: 'Layers'
}

export const LeftRail = (): ReactNode => {
    const panel = useStudio(state => state.panel)
    const togglePanel = useStudio(state => state.togglePanel)

    return (
        <nav className='flex w-12 shrink-0 flex-col items-center gap-1 border-r border-black/40 bg-chrome py-2' aria-label='Studio panels'>
            {ITEMS.map(item => (
                <IconButton
                    key={item.id}
                    label={item.title}
                    tooltipSide='right'
                    size='lg'
                    active={panel === item.id}
                    onClick={() => togglePanel(item.id)}
                    className={cn(panel === item.id && 'bg-[#e0a043]/15')}
                >
                    {item.icon}
                </IconButton>
            ))}
        </nav>
    )
}

export const PanelHost = (): ReactNode => {
    const panel = useStudio(state => state.panel)
    const setPanel = useStudio(state => state.setPanel)

    if (!panel) return null

    return (
        <aside className='flex w-[296px] shrink-0 flex-col border-r border-black/40 bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:left-12 max-lg:z-30 max-lg:shadow-2xl' aria-label={TITLES[panel]}>
            <div className='flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] px-3'>
                <h2 className='text-[12.5px] font-semibold text-[#efe6d4]'>{TITLES[panel]}</h2>
                <button type='button' onClick={() => setPanel(null)} className='rounded p-1 text-[#8d867a] hover:bg-white/8 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]' aria-label='Close panel'>
                    <X className='size-4' />
                </button>
            </div>
            <div className='studio-scroll min-h-0 flex-1 overflow-y-auto'>
                {panel === 'projects' && <ProjectsPanel />}
                {panel === 'structure' && <StructurePanel />}
                {panel === 'library' && <LibraryPanel categories={['furniture', 'kitchen', 'bath', 'decor', 'lighting', 'landscape', 'structure', 'commercial']} />}
                {panel === 'remedies' && <LibraryPanel categories={['vastu']} vastu />}
                {panel === 'materials' && <MaterialsPanel />}
                {panel === 'vastu' && <VastuPanel />}
                {panel === 'simulator' && <SimulatorPanel />}
                {panel === 'layers' && <LayersPanel />}
            </div>
        </aside>
    )
}
