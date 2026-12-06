import type { ReactNode } from 'react'
import type { VersionListItem } from '@/studio/persistence/api'

import { useCallback, useEffect, useState } from 'react'
import { produce } from 'immer'
import { Columns2, Copy, History, Loader2, RotateCcw, Save, Trash2 } from 'lucide-react'
import { nowIso } from '@/studio/model/factory'
import { useStudio } from '@/studio/store/studio'
import { deleteVersion, isApiError, listVersions, loadVersion } from '@/studio/persistence/api'
import { saveNow, saveVersion, startProject } from '@/studio/persistence/session'
import { Badge, Button, Dialog, EmptyState, Field, inputClass } from '@/studio/ui/primitives'

const formatDate = (iso: string): string => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return iso
    return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const VersionRow = ({ version, busy, onCompare, onRestore, onCopy, onDelete }: { version: VersionListItem, busy: boolean, onCompare: () => void, onRestore: () => void, onCopy: () => void, onDelete: () => void }): ReactNode => {
    const [confirm, setConfirm] = useState<'restore' | 'delete' | null>(null)
    const summary = version.summary
    const share = summary?.applicable ? Math.round(((summary.passed ?? 0) / summary.applicable) * 100) : null

    return (
        <li className='rounded-lg bg-black/20 p-2.5 ring-1 ring-white/[0.06]'>
            <div className='flex items-start gap-2'>
                <div className='min-w-0 flex-1'>
                    <p className='truncate text-[12.5px] font-medium text-[#efe6d4]'>{version.label}</p>
                    <p className='text-[10.5px] text-[#8d867a]'>{formatDate(version.createdAt)}</p>
                    {version.note && <p className='mt-1 text-[11px] leading-snug text-[#bdb4a5]'>{version.note}</p>}
                    {summary && (
                        <div className='mt-1.5 flex flex-wrap gap-1'>
                            {share !== null && <Badge tone={share >= 85 ? 'success' : share >= 60 ? 'moderate' : 'major'}>{share}% of checks pass</Badge>}
                            {typeof summary.findings === 'number' && <Badge tone='neutral'>{summary.findings} findings</Badge>}
                            {summary.counts?.major ? <Badge tone='major'>{summary.counts.major} major</Badge> : null}
                        </div>
                    )}
                </div>
                {busy && <Loader2 className='size-4 animate-spin text-[#e0a043]' />}
            </div>

            {confirm
                ? (
                    <div className='mt-2 flex flex-wrap items-center gap-2 rounded-md bg-black/25 p-2'>
                        <span className='min-w-0 flex-1 text-[11px] text-[#e3dacb]'>
                            {confirm === 'restore'
                                ? 'Replace the current design with this version? You can undo it afterwards.'
                                : 'Delete this version permanently?'}
                        </span>
                        <Button size='xs' variant='ghost' onClick={() => setConfirm(null)}>Cancel</Button>
                        <Button
                            size='xs'
                            variant={confirm === 'delete' ? 'danger' : 'primary'}
                            onClick={() => {
                                const action = confirm
                                setConfirm(null)
                                if (action === 'restore') onRestore()
                                else onDelete()
                            }}
                        >
                            {confirm === 'restore' ? 'Restore' : 'Delete'}
                        </Button>
                    </div>
                )
                : (
                    <div className='mt-2 flex flex-wrap gap-1.5'>
                        <Button size='xs' onClick={onCompare} disabled={busy}><Columns2 className='size-3' />Compare</Button>
                        <Button size='xs' onClick={() => setConfirm('restore')} disabled={busy}><RotateCcw className='size-3' />Restore</Button>
                        <Button size='xs' onClick={onCopy} disabled={busy}><Copy className='size-3' />Open as copy</Button>
                        <Button size='xs' variant='ghost' onClick={() => setConfirm('delete')} disabled={busy} aria-label={`Delete version ${version.label}`}><Trash2 className='size-3' /></Button>
                    </div>
                )}
        </li>
    )
}

export const VersionsDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)
    const projectId = useStudio(state => state.project.id)
    const scratch = useStudio(state => state.project.meta.scratch)
    const [versions, setVersions] = useState<VersionListItem[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [label, setLabel] = useState('')
    const [note, setNote] = useState('')
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState<string | null>(null)
    const saved = Boolean(projectId) && !scratch

    const refresh = useCallback(async () => {
        if (!projectId) return
        try {
            setError(null)
            setVersions(await listVersions(projectId))
        }
        catch (problem) {
            setError(isApiError(problem) ? problem.message : 'The versions could not be loaded.')
            setVersions([])
        }
    }, [projectId])

    useEffect(() => {
        if (saved) void refresh()
    }, [saved, refresh])

    const createSnapshot = async () => {
        setSaving(true)
        const name = label.trim() || `Version ${(versions?.length ?? 0) + 1}`
        const ok = await saveVersion(name, note.trim() || undefined)
        setSaving(false)
        if (ok) {
            setLabel('')
            setNote('')
            await refresh()
        }
    }

    const withVersion = async (versionId: string, task: (version: Awaited<ReturnType<typeof loadVersion>>) => void) => {
        const id = useStudio.getState().project.id
        if (!id) return
        setBusyId(versionId)
        try {
            task(await loadVersion(id, versionId))
        }
        catch (problem) {
            useStudio.getState().notify(isApiError(problem) ? problem.message : 'The version could not be opened.', 'error')
        }
        finally {
            setBusyId(null)
        }
    }

    const compare = (version: VersionListItem) => void withVersion(version.id, loaded => {
        const state = useStudio.getState()
        state.setComparison({ baseline: loaded.project, label: `version "${loaded.label}"`, showing: 'before', source: 'version' })
        state.notify(`Comparing with "${loaded.label}". Use the Before and After switch above the canvas.`, 'info')
        close()
    })

    const restore = (version: VersionListItem) => void withVersion(version.id, loaded => {
        const state = useStudio.getState()
        const current = state.project
        const restored = produce(loaded.project, draft => {
            draft.id = current.id
            draft.name = current.name
            draft.meta.scratch = false
            draft.meta.updatedAt = nowIso()
        })
        state.setProject(restored, { keepHistory: true })
        state.setComparison(null)
        state.requestView2d('fit')
        state.notify(`Restored "${loaded.label}". Undo brings the previous design back.`, 'success')
        close()
    })

    const openCopy = (version: VersionListItem) => void withVersion(version.id, loaded => {
        const copy = produce(loaded.project, draft => {
            draft.id = null
            draft.name = `${useStudio.getState().project.name} (${loaded.label})`
            draft.meta.source = 'duplicate'
            draft.meta.scratch = true
            draft.meta.createdAt = nowIso()
        })
        startProject(copy)
        useStudio.getState().requestView2d('fit')
        useStudio.getState().notify('Opened the version as a new, unsaved design. The original is unchanged.', 'success')
        close()
    })

    const remove = async (version: VersionListItem) => {
        const id = useStudio.getState().project.id
        if (!id) return
        setBusyId(version.id)
        try {
            await deleteVersion(id, version.id)
            setVersions(current => current?.filter(entry => entry.id !== version.id) ?? null)
        }
        catch (problem) {
            useStudio.getState().notify(isApiError(problem) ? problem.message : 'The version could not be deleted.', 'error')
        }
        finally {
            setBusyId(null)
        }
    }

    return (
        <Dialog open onClose={close} width='md' title='Versions' description='Named snapshots of this design. Compare any of them with the current state, restore one, or branch it into a separate design.'>
            {!saved
                ? (
                    <EmptyState icon={<History className='size-6' />} title='Save the design to start keeping versions'>
                        <p>Versions are stored with the saved design.</p>
                        <Button
                            size='sm'
                            variant='primary'
                            className='mt-3'
                            onClick={async () => {
                                setSaving(true)
                                await saveNow()
                                setSaving(false)
                            }}
                            disabled={saving}
                        >
                            {saving ? <Loader2 className='size-3.5 animate-spin' /> : <Save className='size-3.5' />}
                            Save design
                        </Button>
                    </EmptyState>
                )
                : (
                    <div className='flex flex-col gap-4'>
                        <div className='flex flex-col gap-2 rounded-lg bg-black/20 p-3 ring-1 ring-white/[0.06]'>
                            <Field label='New version name'>
                                <input className={inputClass} value={label} onChange={event => setLabel(event.target.value)} placeholder={`Version ${(versions?.length ?? 0) + 1}`} maxLength={80} aria-label='Version name' />
                            </Field>
                            <Field label='Note (optional)'>
                                <input className={inputClass} value={note} onChange={event => setNote(event.target.value)} placeholder='What changed in this version' maxLength={240} aria-label='Version note' />
                            </Field>
                            <div className='flex justify-end'>
                                <Button size='sm' variant='primary' onClick={() => void createSnapshot()} disabled={saving}>
                                    {saving ? <Loader2 className='size-3.5 animate-spin' /> : <Save className='size-3.5' />}
                                    Save version
                                </Button>
                            </div>
                        </div>

                        {error && <p className='text-[11.5px] text-[#ff9d8f]'>{error}</p>}

                        {versions === null
                            ? <p className='flex items-center gap-2 text-[12px] text-[#a8a093]'><Loader2 className='size-3.5 animate-spin' />Loading versions</p>
                            : versions.length === 0
                                ? <p className='text-[12px] text-[#8d867a]'>No versions yet. Save one before trying a big change so you can always compare or go back.</p>
                                : (
                                    <ul className='flex flex-col gap-2'>
                                        {versions.map(version => (
                                            <VersionRow
                                                key={version.id}
                                                version={version}
                                                busy={busyId === version.id}
                                                onCompare={() => compare(version)}
                                                onRestore={() => restore(version)}
                                                onCopy={() => openCopy(version)}
                                                onDelete={() => void remove(version)}
                                            />
                                        ))}
                                    </ul>
                                )}
                    </div>
                )}
        </Dialog>
    )
}
