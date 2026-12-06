import { useEffect } from 'react'
import { useStudio } from '@/studio/store/studio'
import { saveNow } from '@/studio/persistence/session'

/**
 * Saves saved projects a couple of seconds after the last change. Scratch designs wait
 * for a manual save, and remedies under review are never written over the original
 * until the user keeps them.
 */
export const useAutosave = (): void => {
    const revision = useStudio(state => state.revision)
    const savedRevision = useStudio(state => state.savedRevision)
    const projectId = useStudio(state => state.project.id)
    const scratch = useStudio(state => state.project.meta.scratch)
    const autosave = useStudio(state => state.autosave)
    const transacting = useStudio(state => state.txBase !== null)
    const reviewing = useStudio(state => state.comparison?.source === 'remedy')

    useEffect(() => {
        if (!autosave || !projectId || scratch || transacting || reviewing || revision === savedRevision) return

        const timer = window.setTimeout(() => {
            void saveNow({ silent: true })
        }, 2200)

        return () => window.clearTimeout(timer)
    }, [revision, savedRevision, projectId, scratch, autosave, transacting, reviewing])

    useEffect(() => {
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            const state = useStudio.getState()
            if (state.revision !== state.savedRevision && state.project.id && !state.project.meta.scratch) {
                event.preventDefault()
            }
        }

        window.addEventListener('beforeunload', onBeforeUnload)
        return () => window.removeEventListener('beforeunload', onBeforeUnload)
    }, [])
}
