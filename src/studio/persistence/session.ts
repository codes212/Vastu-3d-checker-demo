import type { Project } from '@/studio/model/types'

import Router from 'next/router'
import { produce } from 'immer'
import { createProject, nowIso } from '@/studio/model/factory'
import { analyseProject, analysisSnapshot } from '@/studio/vastu/engine'
import { useStudio } from '@/studio/store/studio'
import {
    createVersion,
    deleteRemoteProject,
    isApiError,
    loadProject,
    saveRemoteProject
} from '@/studio/persistence/api'

let saving: Promise<boolean> | null = null

const setUrlProject = (id: string | null) => {
    try {
        const query = id ? { project: id } : {}
        void Router.replace({ pathname: Router.pathname || '/', query }, undefined, { shallow: true, scroll: false })
    }
    catch {
        // the router is not ready yet; the URL will catch up on the next save
    }
}

const withSnapshot = (project: Project): Project => produce(project, draft => {
    draft.meta.lastAnalysis = analysisSnapshot(analyseProject(project))
    draft.meta.updatedAt = nowIso()
})

/** Saves the current project, creating it on first save. Concurrent calls share one request. */
export const saveNow = async (options: { silent?: boolean } = {}): Promise<boolean> => {
    if (saving) return saving

    const run = async (): Promise<boolean> => {
        const state = useStudio.getState()

        if (state.txBase) return false

        const revision = state.revision
        const project = withSnapshot({ ...state.project, meta: { ...state.project.meta, scratch: false } })

        state.setSaveState('saving')

        try {
            const result = await saveRemoteProject(project)
            const wasNew = !state.project.id

            useStudio.getState().markSaved(revision, result.id)

            if (wasNew) {
                setUrlProject(result.id)
                if (!options.silent) useStudio.getState().notify('Design saved to your studio.', 'success')
            }

            return true
        }
        catch (error) {
            const message = isApiError(error) ? error.message : 'The design could not be saved.'
            useStudio.getState().setSaveState('error', message)
            if (!options.silent) useStudio.getState().notify(message, 'error')
            return false
        }
    }

    saving = run().finally(() => {
        saving = null
    })

    return saving
}

export const openProject = async (id: string): Promise<boolean> => {
    const state = useStudio.getState()

    try {
        const project = await loadProject(id)
        state.setProject(project, { markSaved: true })
        useStudio.getState().markSaved(useStudio.getState().revision)
        state.setSimulation(null)
        state.setComparison(null)
        state.closeDialog()
        setUrlProject(id)
        return true
    }
    catch (error) {
        state.notify(isApiError(error) ? error.message : 'The design could not be opened.', 'error')
        return false
    }
}

export const startProject = (project: Project): void => {
    const state = useStudio.getState()
    state.setProject(project)
    state.setSimulation(null)
    state.setComparison(null)
    state.setSaveState('idle')
    setUrlProject(null)
}

export const newBlankProject = (options: Parameters<typeof createProject>[0] = {}): void => {
    startProject(createProject({ ...options, scratch: true }))
}

export const duplicateCurrent = async (): Promise<void> => {
    const state = useStudio.getState()
    const copy = produce(state.project, draft => {
        draft.id = null
        draft.name = `${state.project.name} copy`
        draft.meta.source = 'duplicate'
        draft.meta.createdAt = nowIso()
        draft.meta.scratch = false
    })

    startProject(copy)
    await saveNow()
}

export const removeProject = async (id: string): Promise<boolean> => {
    const state = useStudio.getState()

    try {
        await deleteRemoteProject(id)
        if (state.project.id === id) newBlankProject()
        state.notify('Design deleted.', 'success')
        return true
    }
    catch (error) {
        state.notify(isApiError(error) ? error.message : 'The design could not be deleted.', 'error')
        return false
    }
}

export const saveVersion = async (label: string, note?: string): Promise<boolean> => {
    const state = useStudio.getState()

    if (!state.project.id) {
        const saved = await saveNow({ silent: true })
        if (!saved) return false
    }

    const current = useStudio.getState().project
    const analysis = analyseProject(current)

    try {
        await createVersion(current.id!, label, current, {
            applicable: analysis.applicable,
            passed: analysis.passed,
            findings: analysis.findings.length,
            counts: analysis.counts
        }, note)
        useStudio.getState().notify(`Version "${label}" saved.`, 'success')
        return true
    }
    catch (error) {
        useStudio.getState().notify(isApiError(error) ? error.message : 'The version could not be saved.', 'error')
        return false
    }
}
