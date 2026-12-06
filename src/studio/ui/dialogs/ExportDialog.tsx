import type { ReactNode } from 'react'

import { useRef, useState } from 'react'
import { Box, FileCode2, FileImage, FileJson, FileText, FileUp, Loader2, PenTool } from 'lucide-react'
import { normalizeProject, nowIso } from '@/studio/model/factory'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { startProject } from '@/studio/persistence/session'
import { analyseProject, analysisSnapshot } from '@/studio/vastu/engine'
import { viewportApi } from '@/studio/three/viewportApi'
import { downloadBlob, downloadText, dataUrlToBlob, safeFileName, svgToPng, wait } from '@/studio/export/download'
import { projectToDxf } from '@/studio/export/dxf'
import { renderPlanSvg } from '@/studio/export/planSvg'
import { buildReport } from '@/studio/export/report'
import { Button, Dialog, Field, Select, ToggleRow } from '@/studio/ui/primitives'

const ExportRow = ({ icon, title, text, action, busy, onClick }: { icon: ReactNode, title: string, text: string, action: string, busy?: boolean, onClick: () => void }): ReactNode => (
    <div className='flex items-center gap-3 rounded-lg p-2.5 ring-1 ring-white/[0.07]'>
        <span className='flex size-8 shrink-0 items-center justify-center rounded-md bg-white/6 text-[#e3dacb]'>{icon}</span>
        <span className='min-w-0 flex-1'>
            <span className='block text-[12.5px] font-medium text-[#efe6d4]'>{title}</span>
            <span className='block text-[11px] leading-snug text-[#8d867a]'>{text}</span>
        </span>
        <Button size='sm' onClick={onClick} disabled={busy}>{busy && <Loader2 className='size-3.5 animate-spin' />}{action}</Button>
    </div>
)

export const ExportDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const project = useStudio(state => state.project)
    const comparison = useStudio(state => state.comparison)
    const [floorId, setFloorId] = useState(useStudio.getState().activeFloorId)
    const [zones, setZones] = useState(true)
    const [mandala, setMandala] = useState(false)
    const [include3d, setInclude3d] = useState(true)
    const [includeMandala, setIncludeMandala] = useState(project.vastu.mandala !== 'none')
    const [busy, setBusy] = useState<string | null>(null)
    const fileRef = useRef<HTMLInputElement>(null)
    const floor = project.floors.find(entry => entry.id === floorId) ?? getActiveFloor(useStudio.getState())
    const base = safeFileName(`${project.name}-${floor.name}`)

    const run = async (key: string, task: () => Promise<void>) => {
        setBusy(key)
        try {
            await task()
        }
        catch (error) {
            console.error(error)
            useStudio.getState().notify((error as Error).message || 'The export failed.', 'error')
        }
        finally {
            setBusy(null)
        }
    }

    const planOptions = { width: 2400, zones, mandala, devatas: mandala && project.vastu.mandala === '81', objects: true, dimensions: true, title: project.name, subtitle: `${floor.name} | North ${Math.round(project.site.northAngle)}° from plan top` }

    const exportRaster = (format: 'image/png' | 'image/jpeg') => run(format, async () => {
        const { svg, width, height } = await renderPlanSvg(project, floor, planOptions)
        const data = await svgToPng(svg, width, height, '#f5f1ea', format)
        downloadBlob(dataUrlToBlob(data), `${base}.${format === 'image/png' ? 'png' : 'jpg'}`)
    })

    const exportSvg = () => run('svg', async () => {
        const { svg } = await renderPlanSvg(project, floor, planOptions)
        downloadText(svg, `${base}.svg`, 'image/svg+xml')
    })

    const export3d = () => run('3d', async () => {
        const state = useStudio.getState()
        if (!viewportApi.capture) {
            state.setViewMode('split')
            for (let i = 0; i < 30 && !viewportApi.capture; i++) await wait(150)
            await wait(500)
        }
        const data = viewportApi.capture?.()
        if (!data) throw new Error('The 3D view could not be captured. Open the 3D view and try again.')
        downloadBlob(dataUrlToBlob(data), `${safeFileName(project.name)}-3d.png`)
    })

    const exportDxf = () => run('dxf', async () => {
        downloadText(projectToDxf(project, floor), `${base}.dxf`, 'application/dxf')
    })

    const exportJson = () => run('json', async () => {
        const analysis = analyseProject(project)
        const payload = { ...project, meta: { ...project.meta, lastAnalysis: analysisSnapshot(analysis), updatedAt: nowIso() }, format: 'vastu-interactive-studio', formatVersion: 1 }
        downloadText(JSON.stringify(payload, null, 2), `${safeFileName(project.name)}.vastu.json`, 'application/json')
    })

    const exportPdf = () => run('pdf', async () => {
        await buildReport(project, { include3d, includeMandala, includeComparison: Boolean(comparison), floorIds: project.floors.map(entry => entry.id) })
    })

    const importJson = async (file: File | undefined) => {
        if (!file) return
        try {
            const parsed = JSON.parse(await file.text())
            const imported = normalizeProject({ ...parsed, id: null })
            imported.meta.source = 'import'
            imported.meta.scratch = true
            startProject(imported)
            useStudio.getState().notify(`Imported "${imported.name}". Save it to keep it in this studio.`, 'success')
            useStudio.getState().requestView2d('fit')
            close()
        }
        catch {
            useStudio.getState().notify('That file is not a readable project file.', 'error')
        }
    }

    return (
        <Dialog open onClose={close} width='lg' title='Export and reports' description='Every export reads the same project model, so plans, 3D views and findings always agree.'>
            <div className='flex flex-col gap-4'>
                <div className='grid gap-3 sm:grid-cols-3'>
                    <Field label='Floor for plan exports'>
                        <Select ariaLabel='Floor' value={floor.id} onChange={setFloorId} options={project.floors.map(entry => ({ value: entry.id, label: entry.name }))} />
                    </Field>
                    <div className='flex flex-col justify-end'>
                        <ToggleRow label='Zone overlay' checked={zones} onChange={setZones} />
                    </div>
                    <div className='flex flex-col justify-end'>
                        <ToggleRow label='Mandala overlay' checked={mandala} onChange={setMandala} />
                    </div>
                </div>

                <div className='flex flex-col gap-2'>
                    <ExportRow icon={<FileText className='size-4' />} title='PDF report' text='Cover summary, plans with zones, mandala, 3D views, room allocation, findings with sources, corrections, remedies and before/after.' action='Download PDF' busy={busy === 'pdf'} onClick={() => void exportPdf()} />
                    <div className='-mt-1 flex flex-wrap gap-4 px-2.5'>
                        <ToggleRow label='Include 3D views' checked={include3d} onChange={setInclude3d} />
                        <ToggleRow label='Include mandala pages' checked={includeMandala} onChange={setIncludeMandala} />
                    </div>
                    <ExportRow icon={<FileImage className='size-4' />} title='Plan image (PNG)' text='High resolution 2D plan with title, North arrow and scale bar.' action='PNG' busy={busy === 'image/png'} onClick={() => void exportRaster('image/png')} />
                    <ExportRow icon={<FileImage className='size-4' />} title='Plan image (JPG)' text='Smaller file for sharing.' action='JPG' busy={busy === 'image/jpeg'} onClick={() => void exportRaster('image/jpeg')} />
                    <ExportRow icon={<PenTool className='size-4' />} title='Plan vector (SVG)' text='Editable vector drawing of the plan.' action='SVG' busy={busy === 'svg'} onClick={() => void exportSvg()} />
                    <ExportRow icon={<Box className='size-4' />} title='3D view (PNG)' text='Captures the 3D viewport as it is framed now.' action='PNG' busy={busy === '3d'} onClick={() => void export3d()} />
                    <ExportRow icon={<FileCode2 className='size-4' />} title='CAD drawing (DXF)' text='Walls, openings, rooms, labels and furniture outlines on separate layers, in millimetres.' action='DXF' busy={busy === 'dxf'} onClick={() => void exportDxf()} />
                    <ExportRow icon={<FileJson className='size-4' />} title='Project file (JSON)' text='The complete project: geometry, objects, materials, Vastu configuration, analysis snapshot and simulation history.' action='JSON' busy={busy === 'json'} onClick={() => void exportJson()} />
                </div>

                <div className='flex items-center gap-3 rounded-lg bg-black/20 p-3'>
                    <FileUp className='size-4 shrink-0 text-[#bdb4a5]' />
                    <span className='min-w-0 flex-1 text-[11.5px] text-[#a8a093]'>Import a project file exported from this studio. It opens as a new, unsaved design.</span>
                    <Button size='sm' onClick={() => fileRef.current?.click()}>Import JSON</Button>
                    <input ref={fileRef} type='file' accept='.json,application/json' className='hidden' onChange={event => void importJson(event.target.files?.[0])} aria-label='Project file' />
                </div>
            </div>
        </Dialog>
    )
}
