import type { ReactNode } from 'react'

import { useState } from 'react'
import {
    Check,
    ChevronDown,
    CircleAlert,
    CloudUpload,
    Columns2,
    Compass,
    Download,
    FileJson,
    FileText,
    FolderOpen,
    History,
    Image as ImageIcon,
    Info,
    Keyboard,
    Loader2,
    Moon,
    Redo2,
    ScanSearch,
    Save,
    Shapes,
    Sparkles,
    Square,
    Sun,
    Swords,
    Undo2,
    Upload,
    Wand2
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/lib/theme'
import { formatAngle, UNIT_OPTIONS } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { useStudio } from '@/studio/store/studio'
import { analyseProject } from '@/studio/vastu/engine'
import { saveNow } from '@/studio/persistence/session'
import {
    Button,
    CommitInput,
    IconButton,
    Menu,
    NumberInput,
    Popover,
    Segmented,
    Select,
    Slider
} from '@/studio/ui/primitives'

const SaveIndicator = (): ReactNode => {
    const saveState = useStudio(state => state.saveState)
    const saveError = useStudio(state => state.saveError)
    const revision = useStudio(state => state.revision)
    const savedRevision = useStudio(state => state.savedRevision)
    const projectId = useStudio(state => state.project.id)
    const scratch = useStudio(state => state.project.meta.scratch)
    const dirty = revision !== savedRevision

    let label = 'Saved'
    let icon: ReactNode = <Check className='size-3.5 text-[#6fcf97]' />

    if (saveState === 'saving') {
        label = 'Saving'
        icon = <Loader2 className='size-3.5 animate-spin text-[#e0a043]' />
    }
    else if (saveState === 'error') {
        label = 'Not saved'
        icon = <CircleAlert className='size-3.5 text-[#ff8a7a]' />
    }
    else if (!projectId || scratch) {
        label = 'Not saved yet'
        icon = <CloudUpload className='size-3.5 text-[#bdb4a5]' />
    }
    else if (dirty) {
        label = 'Unsaved changes'
        icon = <CloudUpload className='size-3.5 text-[#e0a043]' />
    }

    return (
        <span className='hidden items-center gap-1.5 whitespace-nowrap text-[11px] text-[#a8a093] lg:inline-flex' title={saveError ?? undefined} aria-live='polite'>
            {icon}
            {label}
        </span>
    )
}

const NorthControl = (): ReactNode => {
    const northAngle = useStudio(state => state.project.site.northAngle)
    const [draft, setDraft] = useState<number | null>(null)
    const value = draft ?? northAngle

    return (
        <Popover
            align='center'
            width={270}
            trigger={props => (
                <button
                    type='button'
                    {...props}
                    className='flex h-8 items-center gap-1.5 rounded-md px-2 text-[12px] text-[#e3dacb] hover:bg-white/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
                    aria-label={`North direction, ${formatAngle(northAngle)}`}
                >
                    <Compass className='size-4 text-[#e0a043]' style={{ transform: `rotate(${northAngle}deg)` }} />
                    <span className='whitespace-nowrap font-mono'>N {formatAngle(northAngle)}</span>
                </button>
            )}
        >
            {() => (
                <div className='flex flex-col gap-3'>
                    <div>
                        <p className='text-[12px] font-medium text-[#efe6d4]'>Project North</p>
                        <p className='mt-0.5 text-[11px] leading-snug text-[#8d867a]'>Bearing of North measured clockwise from the top of the plan. It drives every zone, mandala and orientation check, and the sun path.</p>
                    </div>
                    <Slider
                        label='North angle'
                        min={0}
                        max={359}
                        step={1}
                        value={value}
                        onChange={next => {
                            setDraft(next)
                            useStudio.getState().beginTransaction()
                            useStudio.getState().live(project => {
                                project.site.northAngle = next
                            })
                        }}
                        onCommit={() => {
                            setDraft(null)
                            useStudio.getState().endTransaction()
                        }}
                    />
                    <div className='flex items-center gap-2'>
                        <NumberInput value={northAngle} min={0} max={359.9} suffix='°' onCommit={next => actions.setNorth(next)} ariaLabel='North angle in degrees' className='w-24' />
                        <div className='flex gap-1'>
                            {[0, 90, 180, 270].map(angle => (
                                <Button key={angle} size='xs' variant={Math.round(northAngle) === angle ? 'primary' : 'secondary'} onClick={() => actions.setNorth(angle)}>
                                    {angle === 0 ? 'Up' : angle === 90 ? 'Right' : angle === 180 ? 'Down' : 'Left'}
                                </Button>
                            ))}
                        </div>
                    </div>
                    <p className='text-[11px] text-[#8d867a]'>Tip: you can also drag the compass on the plan.</p>
                </div>
            )}
        </Popover>
    )
}

export const TopBar = (): ReactNode => {
    const [theme, toggleTheme] = useTheme()
    const name = useStudio(state => state.project.name)
    const units = useStudio(state => state.project.units)
    const viewMode = useStudio(state => state.viewMode)
    const quality = useStudio(state => state.renderQuality)
    const canUndo = useStudio(state => state.past.length > 0)
    const canRedo = useStudio(state => state.future.length > 0)
    const project = useStudio(state => state.project)
    const state = useStudio.getState()

    const analysis = analyseProject(project)
    const findings = analysis.findings.filter(finding => finding.severity !== 'minor').length

    return (
        <header className='flex h-11 shrink-0 items-center gap-1 border-b border-black/40 bg-chrome px-2 text-[#efe6d4]'>
            <div className='flex items-center gap-2 pr-2'>
                <div className='flex size-7 items-center justify-center rounded-md bg-[#e0a043]/15 ring-1 ring-[#e0a043]/40'>
                    <svg viewBox='0 0 24 24' className='size-4' aria-hidden='true'>
                        <rect x='3' y='3' width='18' height='18' fill='none' stroke='#e0a043' strokeWidth='1.6' />
                        <rect x='9' y='9' width='6' height='6' fill='#e0a043' />
                        <path d='M3 9h18M3 15h18M9 3v18M15 3v18' stroke='#e0a043' strokeWidth='0.8' opacity='0.6' />
                    </svg>
                </div>
                <span className='hidden whitespace-nowrap font-heading text-[15px] font-semibold tracking-tight text-[#f5ecdb] xl:inline'>Vastu Studio</span>
            </div>

            <div className='mx-1 h-6 w-px bg-white/10' />

            <div className='flex min-w-0 items-center gap-2'>
                <CommitInput value={name} onCommit={actions.renameProject} ariaLabel='Project name' className='h-7 w-[min(240px,28vw)] border-transparent bg-transparent font-medium hover:border-white/10 focus:bg-black/30' />
                <SaveIndicator />
                <Button size='sm' variant='secondary' onClick={() => void saveNow()} aria-label='Save design'>
                    <Save className='size-3.5' />
                    <span className='hidden md:inline'>Save</span>
                </Button>
            </div>

            <div className='mx-1 h-6 w-px bg-white/10' />

            <IconButton label='Undo' shortcut='Ctrl Z' disabled={!canUndo} onClick={() => state.undo()}><Undo2 className='size-4' /></IconButton>
            <IconButton label='Redo' shortcut='Ctrl Shift Z' disabled={!canRedo} onClick={() => state.redo()}><Redo2 className='size-4' /></IconButton>
            <IconButton label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}>{theme === 'dark' ? <Sun className='size-4' /> : <Moon className='size-4' />}</IconButton>

            <div className='flex-1' />

            <Segmented
                ariaLabel='View mode'
                value={viewMode}
                onChange={mode => state.setViewMode(mode)}
                options={[
                    { value: '2d', label: <><Square className='size-3.5' />2D</>, title: '2D plan (2)' },
                    { value: 'split', label: <><Columns2 className='size-3.5' />Split</>, title: 'Plan and 3D side by side (4)' },
                    { value: '3d', label: <><Shapes className='size-3.5' />3D</>, title: '3D model (3)' }
                ]}
            />

            <div className='flex-1' />

            <NorthControl />

            <Select
                ariaLabel='Measurement units'
                value={units}
                onChange={value => actions.setUnits(value)}
                options={UNIT_OPTIONS.map(option => ({ value: option.value, label: option.short }))}
                className='hidden w-[74px] md:block'
            />

            <Select
                ariaLabel='Render quality'
                value={quality}
                onChange={value => state.setRenderQuality(value)}
                options={[{ value: 'draft', label: 'Draft' }, { value: 'standard', label: 'Standard' }, { value: 'realistic', label: 'Realistic' }]}
                className='hidden w-[104px] lg:block'
            />

            <Button
                size='sm'
                variant='primary'
                className='ml-1'
                onClick={() => {
                    state.setInspector(true, 'analysis')
                    state.setLayers({ zones: true })
                }}
            >
                <ScanSearch className='size-3.5' />
                <span className='hidden sm:inline'>Analyse Vastu</span>
                {findings > 0 && <span className='rounded bg-black/20 px-1 text-[10px] font-bold'>{findings}</span>}
            </Button>

            <Menu
                align='end'
                width={250}
                trigger={props => (
                    <Button size='sm' variant='secondary' {...props}>
                        <Sparkles className='size-3.5' />
                        <span className='hidden lg:inline'>Tools</span>
                        <ChevronDown className='size-3' />
                    </Button>
                )}
                items={[
                    { label: 'Dosha simulator', icon: <Swords className='size-3.5' />, hint: 'Challenges on generated homes', onSelect: () => state.setPanel('simulator') },
                    { label: 'Random chart generator', icon: <Wand2 className='size-3.5' />, hint: 'Valid layouts from templates', onSelect: () => state.openDialog({ type: 'generator' }) },
                    { label: 'Auto-furnish', icon: <Sparkles className='size-3.5' />, hint: 'Furnish rooms by style and budget', onSelect: () => state.openDialog({ type: 'autofurnish' }) },
                    { label: 'Suggest remedies', icon: <Sparkles className='size-3.5' />, hint: 'Corrections and remedies with preview', onSelect: () => state.openDialog({ type: 'remedies' }) },
                    { separator: true, label: 'sep-1' },
                    { label: 'Upload a floor plan', icon: <Upload className='size-3.5' />, onSelect: () => state.openDialog({ type: 'upload' }) },
                    { label: 'Rule library', icon: <FileText className='size-3.5' />, onSelect: () => state.openDialog({ type: 'rules' }) },
                    { label: 'Keyboard shortcuts', icon: <Keyboard className='size-3.5' />, shortcut: '?', onSelect: () => state.openDialog({ type: 'shortcuts' }) },
                    { label: 'About and method', icon: <Info className='size-3.5' />, onSelect: () => state.openDialog({ type: 'about' }) }
                ]}
            />

            <Menu
                align='end'
                width={240}
                trigger={props => (
                    <Button size='sm' variant='secondary' {...props}>
                        <Download className='size-3.5' />
                        <span className='hidden lg:inline'>Export</span>
                        <ChevronDown className='size-3' />
                    </Button>
                )}
                items={[
                    { label: 'Export and reports', icon: <FileText className='size-3.5' />, hint: 'PDF, PNG, JPG, SVG, DXF, JSON', onSelect: () => state.openDialog({ type: 'export' }) },
                    { label: 'Versions', icon: <History className='size-3.5' />, hint: 'Save, compare and restore', onSelect: () => state.openDialog({ type: 'versions' }) },
                    { separator: true, label: 'sep-2' },
                    { label: 'Open designs', icon: <FolderOpen className='size-3.5' />, onSelect: () => state.setPanel('projects') },
                    { label: 'New design', icon: <ImageIcon className='size-3.5' />, onSelect: () => state.openDialog({ type: 'welcome' }) },
                    { label: 'Import project file', icon: <FileJson className='size-3.5' />, onSelect: () => state.openDialog({ type: 'export' }) }
                ]}
            />
        </header>
    )
}

export const viewLabel = (mode: string): string => mode === '2d' ? '2D plan' : mode === '3d' ? '3D model' : 'Split view'

export const cnTopBar = cn
