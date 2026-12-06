import type { ReactNode } from 'react'

import { useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { Loader2 } from 'lucide-react'
import { Canvas2D } from '@/studio/editor2d/Canvas2D'
import { useAutosave } from '@/studio/hooks/useAutosave'
import { useShortcuts } from '@/studio/hooks/useShortcuts'
import { openProject } from '@/studio/persistence/session'
import { generateLayout } from '@/studio/sim/simActions'
import { useStudio } from '@/studio/store/studio'
import { CanvasTools } from '@/studio/ui/CanvasTools'
import { ComparisonBar } from '@/studio/ui/ComparisonBar'
import { DialogHost } from '@/studio/ui/dialogs/DialogHost'
import { LeftRail, PanelHost } from '@/studio/ui/LeftRail'
import { RightSidebar } from '@/studio/ui/RightSidebar'
import { SimulationBar } from '@/studio/ui/SimulationBar'
import { StatusBar } from '@/studio/ui/StatusBar'
import { Toast } from '@/studio/ui/Toast'
import { TopBar } from '@/studio/ui/TopBar'
import { ViewBoundary } from '@/studio/ui/ViewBoundary'

const Scene3D = dynamic(() => import('@/studio/three/Scene3D'), {
    ssr: false,
    loading: () => (
        <div className='flex h-full w-full items-center justify-center gap-2 bg-[#e8e2d6] text-[12px] text-[#6b6257]'>
            <Loader2 className='size-4 animate-spin' />
            Loading the 3D studio
        </div>
    )
})

/** Opens the design named in the address, or the welcome dialog on a fresh visit. */
const useInitialProject = (): void => {
    const router = useRouter()
    const started = useRef(false)

    useEffect(() => {
        if (!router.isReady || started.current) return
        started.current = true

        const id = typeof router.query.project === 'string' ? router.query.project : null
        if (id) {
            void openProject(id).then(ok => {
                if (!ok) useStudio.getState().openDialog({ type: 'welcome' })
            })
            return
        }

        if (router.query.sample !== undefined) {
            generateLayout({ template: '3bhk', intent: 'vastu', difficulty: 'intermediate', furnish: true, seed: 271828 })
            return
        }

        useStudio.getState().openDialog({ type: 'welcome' })
    }, [router.isReady, router.query.project, router.query.sample])
}

export const StudioApp = (): ReactNode => {
    const viewMode = useStudio(state => state.viewMode)
    const hasBar = useStudio(state => Boolean(state.comparison) || (Boolean(state.simulation) && state.panel !== 'simulator'))

    useShortcuts()
    useAutosave()
    useInitialProject()

    return (
        <div className='flex h-dvh flex-col overflow-hidden bg-canvas text-[#efe6d4]'>
            <TopBar />
            <div className='relative flex min-h-0 flex-1'>
                <LeftRail />
                <PanelHost />
                <main className='relative flex min-w-0 flex-1 flex-col' aria-label='Design workspace'>
                    {hasBar && (
                        <div className='flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-black/40 bg-chrome/95 px-2 py-1.5'>
                            <ComparisonBar />
                            <SimulationBar />
                        </div>
                    )}
                    <div className='flex min-h-0 flex-1'>
                        {viewMode !== '3d' && (
                            <section className='relative min-w-0 flex-1' aria-label='2D plan'>
                                <ViewBoundary name='plan editor'>
                                    <Canvas2D className='h-full w-full' />
                                    <CanvasTools />
                                </ViewBoundary>
                            </section>
                        )}
                        {viewMode === 'split' && <div className='w-px shrink-0 bg-black/50' aria-hidden='true' />}
                        {viewMode !== '2d' && (
                            <section className='relative min-w-0 flex-1' aria-label='3D model'>
                                <ViewBoundary name='3D studio'>
                                    <Scene3D className='h-full w-full' />
                                </ViewBoundary>
                            </section>
                        )}
                    </div>
                </main>
                <RightSidebar />
            </div>
            <StatusBar />
            <DialogHost />
            <Toast />
        </div>
    )
}

export default StudioApp
