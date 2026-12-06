import type { ReactNode } from 'react'
import type { ProjectListItem } from '@/studio/persistence/api'

import { useCallback, useEffect, useState } from 'react'
import {
    Copy,
    FilePlus2,
    FolderOpen,
    History,
    Loader2,
    RefreshCw,
    Save,
    Trash2,
    Upload,
    Wand2
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudio } from '@/studio/store/studio'
import { isApiError, listProjects } from '@/studio/persistence/api'
import { duplicateCurrent, openProject, removeProject, saveNow } from '@/studio/persistence/session'
import { PlanThumb } from '@/studio/ui/PlanThumb'
import { Button, EmptyState, Section, ToggleRow } from '@/studio/ui/primitives'

const relativeTime = (iso: string): string => {
    const date = new Date(iso)
    const seconds = Math.round((Date.now() - date.getTime()) / 1000)
    if (seconds < 60) return 'just now'
    const minutes = Math.round(seconds / 60)
    if (minutes < 60) return `${minutes} min ago`
    const hours = Math.round(minutes / 60)
    if (hours < 24) return `${hours} h ago`
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const ProjectsPanel = (): ReactNode => {
    const project = useStudio(state => state.project)
    const autosave = useStudio(state => state.autosave)
    const savedRevision = useStudio(state => state.savedRevision)
    const [items, setItems] = useState<ProjectListItem[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
    const state = useStudio.getState()

    const refresh = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            setItems(await listProjects())
        }
        catch (caught) {
            setError(isApiError(caught) ? caught.message : 'Your designs could not be loaded.')
        }
        finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void refresh()
    }, [refresh, savedRevision])

    return (
        <div>
            <Section title='Current design'>
                <div className='flex flex-col gap-2'>
                    <p className='truncate text-[13px] font-semibold text-[#efe6d4]'>{project.name}</p>
                    <p className='text-[11px] text-[#8d867a]'>
                        {project.id ? (project.meta.scratch ? 'Saved as a scratch copy' : 'Saved in your studio') : 'Not saved yet'}
                        {' | '}
                        {project.floors.length} floor{project.floors.length === 1 ? '' : 's'}
                    </p>
                    <div className='grid grid-cols-2 gap-1.5'>
                        <Button size='sm' variant='primary' onClick={() => void saveNow()}><Save className='size-3.5' />Save</Button>
                        <Button size='sm' onClick={() => state.openDialog({ type: 'versions' })}><History className='size-3.5' />Versions</Button>
                        <Button size='sm' onClick={() => void duplicateCurrent()}><Copy className='size-3.5' />Duplicate</Button>
                        <Button size='sm' onClick={() => state.openDialog({ type: 'export' })}><Upload className='size-3.5' />Import or export</Button>
                    </div>
                    <ToggleRow label='Autosave' hint='Saves a couple of seconds after each change once the design has been saved.' checked={autosave} onChange={value => state.setAutosave(value)} />
                </div>
            </Section>

            <Section title='Start something new'>
                <div className='grid grid-cols-2 gap-1.5'>
                    <Button size='sm' onClick={() => state.openDialog({ type: 'new-project' })}><FilePlus2 className='size-3.5' />Blank plot</Button>
                    <Button size='sm' onClick={() => state.openDialog({ type: 'upload' })}><Upload className='size-3.5' />Upload plan</Button>
                    <Button size='sm' onClick={() => state.openDialog({ type: 'generator' })}><Wand2 className='size-3.5' />Generate</Button>
                    <Button size='sm' onClick={() => state.openDialog({ type: 'welcome' })}><FolderOpen className='size-3.5' />Welcome</Button>
                </div>
            </Section>

            <Section
                title='Your designs'
                actions={(
                    <button type='button' onClick={() => void refresh()} className='rounded p-1 text-[#8d867a] hover:bg-white/8 hover:text-white' aria-label='Refresh designs'>
                        {loading ? <Loader2 className='size-3.5 animate-spin' /> : <RefreshCw className='size-3.5' />}
                    </button>
                )}
            >
                {error && <p className='rounded-md bg-[#d9574a]/12 p-2 text-[11px] text-[#ff9d8f]'>{error}</p>}
                {items && !items.length && !error && <EmptyState icon={<FolderOpen className='size-6' />} title='No saved designs yet'>Save the current design to keep it in this studio. Designs are stored for this browser.</EmptyState>}
                <ul className='flex flex-col gap-1.5'>
                    {items?.map(item => (
                        <li key={item.id} className={cn('group flex gap-2 rounded-lg p-1.5 ring-1 transition-colors', item.id === project.id ? 'bg-[#e0a043]/10 ring-[#e0a043]/40' : 'ring-white/[0.06] hover:bg-white/5')}>
                            <button type='button' onClick={() => void openProject(item.id)} className='flex min-w-0 flex-1 gap-2 text-left' aria-label={`Open ${item.name}`}>
                                <PlanThumb preview={item.preview} className='size-14 shrink-0 rounded-md' />
                                <span className='flex min-w-0 flex-col justify-center'>
                                    <span className='truncate text-[12px] font-medium text-[#efe6d4]'>{item.name}</span>
                                    <span className='text-[10.5px] text-[#8d867a]'>{item.roomsCount} rooms, {item.floorsCount} floor{item.floorsCount === 1 ? '' : 's'}</span>
                                    <span className='text-[10.5px] text-[#7d766b]'>{relativeTime(item.updatedAt)}</span>
                                </span>
                            </button>
                            {confirmDelete === item.id
                                ? (
                                    <div className='flex flex-col justify-center gap-1'>
                                        <Button size='xs' variant='danger' onClick={async () => {
                                            await removeProject(item.id)
                                            setConfirmDelete(null)
                                            void refresh()
                                        }}>Delete</Button>
                                        <Button size='xs' variant='ghost' onClick={() => setConfirmDelete(null)}>Keep</Button>
                                    </div>
                                )
                                : (
                                    <button type='button' onClick={() => setConfirmDelete(item.id)} className='self-center rounded p-1.5 text-[#8d867a] opacity-0 hover:bg-white/8 hover:text-[#ff9d8f] focus-visible:opacity-100 group-hover:opacity-100' aria-label={`Delete ${item.name}`}>
                                        <Trash2 className='size-3.5' />
                                    </button>
                                )}
                        </li>
                    ))}
                </ul>
                <p className='mt-2 text-[10.5px] leading-snug text-[#7d766b]'>Designs are kept privately for this browser. Export a project file to move a design to another device.</p>
            </Section>
        </div>
    )
}
