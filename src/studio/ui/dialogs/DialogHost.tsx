import type { ReactNode } from 'react'

import { useStudio } from '@/studio/store/studio'
import { RULE_SET_NAME, RULE_SET_VERSION, RULES } from '@/studio/vastu/rules'
import { AutoFurnishDialog } from '@/studio/ui/dialogs/AutoFurnishDialog'
import { ExportDialog } from '@/studio/ui/dialogs/ExportDialog'
import { GeneratorDialog } from '@/studio/ui/dialogs/GeneratorDialog'
import { NewProjectDialog } from '@/studio/ui/dialogs/NewProjectDialog'
import { CalibrateDialog, DetectWallsDialog, UploadDialog } from '@/studio/ui/dialogs/PlanDialogs'
import { RemediesDialog } from '@/studio/ui/dialogs/RemediesDialog'
import { RulesDialog } from '@/studio/ui/dialogs/RulesDialog'
import { ShortcutsDialog } from '@/studio/ui/dialogs/ShortcutsDialog'
import { VersionsDialog } from '@/studio/ui/dialogs/VersionsDialog'
import { WelcomeDialog } from '@/studio/ui/dialogs/WelcomeDialog'
import { Button, Dialog } from '@/studio/ui/primitives'

const AboutDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)

    return (
        <Dialog open onClose={close} width='md' title='About the studio and its method' footer={<Button variant='primary' onClick={close}>Close</Button>}>
            <div className='flex flex-col gap-3 text-[12px] leading-relaxed text-[#d8cfbf]'>
                <p>Every view reads one canonical model measured in millimetres. The plan, the 3D model, the analysis, the simulator and every export are different views of that same data, so they never drift apart.</p>
                <p><span className='font-semibold text-[#f5ecdb]'>Rule set.</span> {RULE_SET_NAME}, version {RULE_SET_VERSION}, with {RULES.length} documented rules. Each rule names its school, its basis (classical text, contemporary practice, folk tradition or Feng Shui crossover), a source, how consistently it is repeated and its known exceptions. Rules can be disabled per project.</p>
                <p><span className='font-semibold text-[#f5ecdb]'>Zones and mandala.</span> Directions are measured from the centre of the plot or the building, on 8, 16 or 32 divisions, as radial sectors or a 3 by 3 grid. The Brahmasthan is the central third of each side for the 81 pada and 3 by 3 methods, and the central quarter for the 64 pada mandala. All of these are settings in the Vastu panel.</p>
                <p><span className='font-semibold text-[#f5ecdb]'>No invented scores.</span> The overall figure is the share of applicable checks that pass. Findings are counted, never weighted into a single grade, and severity describes how widely a rule is repeated rather than a measured effect.</p>
                <p><span className='font-semibold text-[#f5ecdb]'>Remedies.</span> Architectural corrections change the layout. Traditional remedies are shown with their limits and never clear a finding, because a decorative object does not change the architecture.</p>
                <p><span className='font-semibold text-[#f5ecdb]'>3D models.</span> Furniture, fixtures and Vastu objects are original procedural models built for this studio and drawn to their real dimensions. They are simplified stand-ins for licensed models, and each asset can point to a detailed model file later.</p>
                <p className='text-[11px] text-[#8d867a]'>This studio supports learning and design exploration. It is not a substitute for a structural engineer, an architect or a consultant of your chosen Vastu school.</p>
            </div>
        </Dialog>
    )
}

/** Renders whichever dialog the store asks for. */
export const DialogHost = (): ReactNode => {
    const dialog = useStudio(state => state.dialog)

    if (!dialog) return null

    switch (dialog.type) {
        case 'welcome':
            return <WelcomeDialog />
        case 'new-project':
            return <NewProjectDialog />
        case 'upload':
            return <UploadDialog />
        case 'calibrate':
            return <CalibrateDialog a={dialog.a} b={dialog.b} />
        case 'detect-walls':
            return <DetectWallsDialog />
        case 'generator':
            return <GeneratorDialog />
        case 'export':
            return <ExportDialog />
        case 'versions':
            return <VersionsDialog />
        case 'rules':
            return <RulesDialog />
        case 'shortcuts':
            return <ShortcutsDialog />
        case 'autofurnish':
            return <AutoFurnishDialog />
        case 'remedies':
            return <RemediesDialog />
        case 'about':
            return <AboutDialog />
        default:
            return null
    }
}
