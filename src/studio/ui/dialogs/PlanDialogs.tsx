import type { ReactNode } from 'react'
import type { Underlay, Vec2 } from '@/studio/model/types'
import type { LoadedPlan } from '@/studio/import/planImport'
import type { DetectedWall } from '@/studio/import/wallDetect'

import { useRef, useState } from 'react'
import { FileUp, Loader2, ScanLine, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { bbox } from '@/studio/geometry/polygon'
import { dist } from '@/studio/geometry/vec'
import { createWall } from '@/studio/model/factory'
import { formatLength, parseLength } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { isApiError, uploadPlanImage } from '@/studio/persistence/api'
import { ACCEPTED_PLAN_TYPES, loadPlanFile } from '@/studio/import/planImport'
import { detectWalls } from '@/studio/import/wallDetect'
import { Button, Dialog, Field, Slider, ToggleRow, inputClass } from '@/studio/ui/primitives'

export const UploadDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const units = useStudio(state => state.project.units)
    const plot = useStudio(state => state.project.site.plot)
    const [plan, setPlan] = useState<LoadedPlan | null>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [knownWidth, setKnownWidth] = useState('')
    const [convertLines, setConvertLines] = useState(false)
    const [dragging, setDragging] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const plotBox = bbox(plot)

    const handleFile = async (file: File | undefined) => {
        if (!file) return
        setError(null)
        setBusy(true)
        try {
            setPlan(await loadPlanFile(file))
        }
        catch (caught) {
            setError((caught as Error).message)
        }
        finally {
            setBusy(false)
        }
    }

    const place = async () => {
        if (!plan) return
        setBusy(true)
        setError(null)
        const state = useStudio.getState()

        try {
            if (plan.kind === 'vector') {
                const scale = plan.dxf.unitScale
                const underlay: Underlay = {
                    kind: 'vector',
                    src: null,
                    localOnly: false,
                    fileName: plan.fileName,
                    naturalWidth: plan.dxf.bounds.maxX,
                    naturalHeight: plan.dxf.bounds.maxY,
                    position: { x: plotBox.minX, y: plotBox.minY },
                    scale,
                    rotation: 0,
                    opacity: 0.8,
                    visible: true,
                    locked: false,
                    calibrated: plan.dxf.unitLabel !== 'unknown units (assumed millimetres)',
                    segments: plan.dxf.segments.slice(0, 12000)
                }

                actions.setUnderlay(underlay)

                if (convertLines) {
                    const walls = plan.dxf.segments
                        .map(([x1, y1, x2, y2]) => ({ a: { x: plotBox.minX + x1 * scale, y: plotBox.minY + y1 * scale }, b: { x: plotBox.minX + x2 * scale, y: plotBox.minY + y2 * scale } }))
                        .filter(segment => dist(segment.a, segment.b) >= 300)
                        .slice(0, 800)
                        .map(segment => createWall(segment.a, segment.b, 'interior'))
                    actions.addWalls(walls)
                    state.notify(`${walls.length} walls created from DXF lines. Review them before analysing.`, 'success')
                }
                else {
                    state.notify('DXF placed as a tracing underlay. Trace over it with the wall or room tools.', 'success')
                }

                state.requestView2d('fit')
                close()
                return
            }

            let src = plan.objectUrl
            let localOnly = true

            try {
                src = await uploadPlanImage(plan.blob)
                localOnly = false
            }
            catch (caught) {
                state.notify(isApiError(caught) ? caught.message : 'The plan could not be stored, so it is kept for this session only.', 'warning')
            }

            const known = knownWidth.trim() ? parseLength(knownWidth, units) : null
            const scale = known && known > 0 ? known / plan.width : (plotBox.maxX - plotBox.minX) / plan.width

            const underlay: Underlay = {
                kind: 'image',
                src,
                localOnly,
                fileName: plan.fileName,
                naturalWidth: plan.width,
                naturalHeight: plan.height,
                position: { x: plotBox.minX, y: plotBox.minY },
                scale,
                rotation: 0,
                opacity: 0.6,
                visible: true,
                locked: false,
                calibrated: Boolean(known),
                segments: []
            }

            actions.setUnderlay(underlay)
            state.setPanel('structure')
            state.requestView2d('fit')

            if (!known) {
                state.setTool('calibrate')
                state.notify('Plan placed. Now click both ends of a dimension you know (for example a labelled wall) to calibrate the scale.', 'info')
            }
            else {
                state.notify('Plan placed at the given width. Trace walls with the wall or room tools, or use Detect walls.', 'success')
            }

            close()
        }
        catch (caught) {
            setError((caught as Error).message || 'The plan could not be placed.')
        }
        finally {
            setBusy(false)
        }
    }

    return (
        <Dialog
            open
            onClose={close}
            width='lg'
            title='Upload a floor plan'
            description='The plan becomes a tracing underlay on the active floor. Uploaded plans are never treated as accurate until you calibrate and confirm the geometry.'
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button variant='primary' disabled={!plan || busy} onClick={() => void place()}>
                        {busy && <Loader2 className='size-3.5 animate-spin' />}
                        Place on the plan
                    </Button>
                </>
            )}
        >
            <div className='flex flex-col gap-4'>
                <div
                    onDragOver={event => {
                        event.preventDefault()
                        setDragging(true)
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={event => {
                        event.preventDefault()
                        setDragging(false)
                        void handleFile(event.dataTransfer.files[0])
                    }}
                    className={cn('flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors', dragging ? 'border-[#e0a043] bg-[#e0a043]/8' : 'border-white/15 bg-black/20')}
                >
                    {busy && !plan ? <Loader2 className='size-6 animate-spin text-[#e0a043]' /> : <FileUp className='size-6 text-[#bdb4a5]' />}
                    <p className='text-[13px] text-[#efe6d4]'>Drop a plan here or</p>
                    <Button size='sm' onClick={() => inputRef.current?.click()}>Choose a file</Button>
                    <input ref={inputRef} type='file' accept={ACCEPTED_PLAN_TYPES} className='hidden' onChange={event => void handleFile(event.target.files?.[0])} aria-label='Plan file' />
                    <p className='text-[11px] text-[#8d867a]'>JPG, PNG, WebP, SVG, PDF (first page) or DXF</p>
                </div>

                {error && <p className='flex gap-2 rounded-md bg-[#d9574a]/12 p-2.5 text-[12px] text-[#ff9d8f]'><TriangleAlert className='size-4 shrink-0' />{error}</p>}

                {plan?.kind === 'image' && (
                    <div className='grid gap-4 sm:grid-cols-[1fr_220px]'>
                        <div className='overflow-hidden rounded-lg bg-white ring-1 ring-white/10'>
                            <img src={plan.objectUrl} alt={`Preview of ${plan.fileName}`} className='max-h-72 w-full object-contain' />
                        </div>
                        <div className='flex flex-col gap-3'>
                            <p className='text-[12px] text-[#e3dacb]'>{plan.fileName}</p>
                            <p className='text-[11px] text-[#8d867a]'>{plan.width} × {plan.height} px{plan.source === 'pdf' ? ', first page of the PDF' : plan.source === 'svg' ? ', converted from SVG' : ''}</p>
                            <Field label='Known overall width (optional)' hint={`Leave empty to fit the plot width (${formatLength(plotBox.maxX - plotBox.minX, units)}) and calibrate next.`}>
                                <input className={inputClass} value={knownWidth} onChange={event => setKnownWidth(event.target.value)} placeholder="e.g. 32'6&quot; or 9.9m" aria-label='Known overall width of the image' />
                            </Field>
                        </div>
                    </div>
                )}

                {plan?.kind === 'vector' && (
                    <div className='flex flex-col gap-2 rounded-lg bg-black/20 p-3'>
                        <p className='text-[12px] text-[#e3dacb]'>{plan.fileName}: {plan.dxf.segments.length.toLocaleString('en-US')} line segments in {plan.dxf.unitLabel}.</p>
                        <p className='text-[11px] text-[#8d867a]'>Drawing extent {formatLength(plan.dxf.bounds.maxX * plan.dxf.unitScale, units)} × {formatLength(plan.dxf.bounds.maxY * plan.dxf.unitScale, units)}.</p>
                        <ToggleRow label='Also convert lines to walls' hint='Works best for single-line drawings; double-line walls produce pairs of walls to clean up.' checked={convertLines} onChange={setConvertLines} />
                    </div>
                )}
            </div>
        </Dialog>
    )
}

export const CalibrateDialog = ({ a, b }: { a: Vec2, b: Vec2 }): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const units = useStudio(state => state.project.units)
    const [value, setValue] = useState('')
    const [rescale, setRescale] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const measured = dist(a, b)
    const floor = getActiveFloor(useStudio.getState())
    const hasGeometry = floor.walls.length > 0 || floor.objects.length > 0

    const apply = () => {
        const real = parseLength(value, units)
        if (!real || real <= 0) {
            setError(`Type the real length, for example 12'6" or 3.81m.`)
            return
        }

        const factor = real / measured
        actions.calibrateUnderlay(a, b, real)

        if (rescale && hasGeometry && Math.abs(factor - 1) > 0.001) {
            useStudio.getState().commitFloor(draft => {
                const scalePoint = (p: Vec2): Vec2 => ({ x: Math.round(a.x + (p.x - a.x) * factor), y: Math.round(a.y + (p.y - a.y) * factor) })
                for (const wall of draft.walls) {
                    wall.a = scalePoint(wall.a)
                    wall.b = scalePoint(wall.b)
                }
                for (const opening of draft.openings) opening.offset = Math.round(opening.offset * factor)
                for (const room of draft.rooms) room.anchor = scalePoint(room.anchor)
                for (const object of draft.objects) object.position = scalePoint(object.position)
                for (const dimension of draft.dimensions) {
                    dimension.a = scalePoint(dimension.a)
                    dimension.b = scalePoint(dimension.b)
                }
            })
        }

        useStudio.getState().setTool('select')
        close()
    }

    return (
        <Dialog
            open
            onClose={close}
            width='sm'
            title='Calibrate the plan'
            description={`The two points are ${formatLength(measured, units, { precise: true })} apart at the current scale. Enter their real distance.`}
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button variant='primary' onClick={apply}>Calibrate</Button>
                </>
            )}
        >
            <div className='flex flex-col gap-3'>
                <Field label='Real length'>
                    <input
                        className={inputClass}
                        value={value}
                        onChange={event => setValue(event.target.value)}
                        onKeyDown={event => {
                            if (event.key === 'Enter') apply()
                        }}
                        placeholder="12'6&quot;, 3.81m or 3810mm"
                        data-autofocus
                        aria-label='Real length between the two points'
                    />
                </Field>
                {hasGeometry && <ToggleRow label='Also rescale what is already drawn on this floor' checked={rescale} onChange={setRescale} />}
                {error && <p className='text-[11.5px] text-[#ff9d8f]'>{error}</p>}
            </div>
        </Dialog>
    )
}

export const DetectWallsDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const units = useStudio(state => state.project.units)
    const floor = getActiveFloor(useStudio.getState())
    const underlay = floor.underlay
    const [auto, setAuto] = useState(true)
    const [darkness, setDarkness] = useState(110)
    const [minLength, setMinLength] = useState(0.05)
    const [walls, setWalls] = useState<DetectedWall[] | null>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [replace, setReplace] = useState(floor.walls.length === 0)

    const run = async () => {
        if (!underlay) return
        setBusy(true)
        setError(null)
        try {
            const result = await detectWalls(underlay, { darkness, minLengthRatio: minLength, autoThreshold: auto })
            setWalls(result.walls)
            if (!result.walls.length) setError('No straight walls were found. Try a lower minimum length, a manual darkness, or trace the walls by hand.')
        }
        catch (caught) {
            setError((caught as Error).message)
        }
        finally {
            setBusy(false)
        }
    }

    const add = () => {
        if (!walls?.length) return
        const created = walls.map(wall => createWall(wall.a, wall.b, wall.thickness >= 200 ? 'exterior' : 'interior', { thickness: wall.thickness }))

        useStudio.getState().commitFloor(draft => {
            if (replace) {
                draft.walls = []
                draft.openings = []
            }
            draft.walls.push(...created)
        })

        useStudio.getState().notify(`${created.length} walls added from the plan. Check them against the drawing, then name the rooms with the name area tool (T).`, 'success')
        useStudio.getState().setTool('tag')
        close()
    }

    const totalLength = walls?.reduce((sum, wall) => sum + dist(wall.a, wall.b), 0) ?? 0

    return (
        <Dialog
            open
            onClose={close}
            title='Detect walls'
            description='Finds straight, horizontal and vertical walls in the uploaded image. Results are suggestions: review them against the drawing before analysing.'
            footer={(
                <>
                    <Button variant='ghost' onClick={close}>Cancel</Button>
                    <Button onClick={() => void run()} disabled={busy || !underlay}>{busy ? <Loader2 className='size-3.5 animate-spin' /> : <ScanLine className='size-3.5' />}Detect</Button>
                    <Button variant='primary' disabled={!walls?.length} onClick={add}>Add {walls?.length ?? 0} walls</Button>
                </>
            )}
        >
            <div className='flex flex-col gap-3'>
                {!underlay?.calibrated && <p className='rounded-md bg-[#e3b341]/12 p-2 text-[11.5px] text-[#f2cd6e]'>The plan is not calibrated yet, so wall lengths and thickness will follow the estimated scale.</p>}
                <ToggleRow label='Automatic darkness threshold' checked={auto} onChange={setAuto} />
                {!auto && (
                    <Field label={`Darkness threshold ${darkness}`}>
                        <Slider label='Darkness threshold' min={30} max={220} value={darkness} onChange={setDarkness} />
                    </Field>
                )}
                <Field label={`Minimum wall length ${Math.round(minLength * 100)}% of the image`}>
                    <Slider label='Minimum wall length' min={0.02} max={0.2} step={0.01} value={minLength} onChange={setMinLength} />
                </Field>
                <ToggleRow label='Replace the walls already on this floor' checked={replace} onChange={setReplace} />
                {walls && walls.length > 0 && <p className='text-[12px] text-[#8fdcb0]'>Found {walls.length} walls, {formatLength(totalLength, units)} in total.</p>}
                {error && <p className='text-[11.5px] text-[#ff9d8f]'>{error}</p>}
            </div>
        </Dialog>
    )
}
