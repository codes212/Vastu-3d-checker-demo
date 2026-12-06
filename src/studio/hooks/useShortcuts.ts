import { useEffect } from 'react'
import { actions } from '@/studio/store/actions'
import { useStudio } from '@/studio/store/studio'
import { saveNow } from '@/studio/persistence/session'

const isTyping = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

let clipboard: string | null = null

/** Global keyboard shortcuts for the studio. Tools inside the canvases handle their own keys first. */
export const useShortcuts = (): void => {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (isTyping(event.target)) return

            const state = useStudio.getState()
            if (state.walk) return

            const mod = event.ctrlKey || event.metaKey
            const key = event.key.toLowerCase()

            if (mod && key === 'z' && !event.shiftKey) {
                event.preventDefault()
                state.undo()
                return
            }

            if ((mod && key === 'z' && event.shiftKey) || (mod && key === 'y')) {
                event.preventDefault()
                state.redo()
                return
            }

            if (mod && key === 's') {
                event.preventDefault()
                void saveNow()
                return
            }

            if (mod && key === 'd') {
                event.preventDefault()
                actions.duplicateSelection()
                return
            }

            if (mod && key === 'a') {
                event.preventDefault()
                const floor = state.project.floors.find(entry => entry.id === state.activeFloorId)
                if (floor) state.select(floor.objects.filter(object => !object.hidden).map(object => ({ kind: 'object' as const, id: object.id })))
                return
            }

            if (mod && key === 'c') {
                const floor = state.project.floors.find(entry => entry.id === state.activeFloorId)
                const objects = floor?.objects.filter(object => state.selection.some(item => item.kind === 'object' && item.id === object.id)) ?? []
                if (objects.length) clipboard = JSON.stringify(objects)
                return
            }

            if (mod && key === 'v' && clipboard) {
                event.preventDefault()
                try {
                    const objects = JSON.parse(clipboard) as Array<{ assetId: string, position: { x: number, y: number } }>
                    const offset = Math.max(state.gridSize * 2, 300)
                    state.commitFloor(draft => {
                        for (const object of objects) {
                            draft.objects.push({ ...(object as never as typeof draft.objects[number]), id: `obj_${Math.random().toString(16).slice(2, 14)}`, position: { x: object.position.x + offset, y: object.position.y + offset }, locked: false, wallId: null })
                        }
                    })
                }
                catch {
                    clipboard = null
                }
                return
            }

            if (mod) return

            if (key === 'delete' || key === 'backspace') {
                if (state.selection.length) {
                    event.preventDefault()
                    actions.deleteItems(state.selection)
                }
                return
            }

            if (key === 'escape') {
                if (state.tool !== 'select') state.setTool('select')
                else if (state.selection.length) state.clearSelection()
                else if (state.highlight) state.setHighlight(null)
                return
            }

            if (key.startsWith('arrow') && state.selection.length) {
                event.preventDefault()
                const step = (event.shiftKey ? 10 : 1) * (state.snap ? state.gridSize / 2 : 10)
                const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0
                const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0
                actions.nudgeSelection(dx, dy)
                return
            }

            const toolKeys: Record<string, Parameters<typeof state.setTool>[0]> = {
                v: 'select',
                h: 'pan',
                l: 'wall',
                b: 'room',
                p: 'polygon',
                t: 'tag',
                d: 'door',
                n: 'window',
                o: 'opening',
                m: 'measure'
            }

            if (key === 'w') {
                state.setTransformMode('move')
                return
            }
            if (key === 'e') {
                state.setTransformMode('rotate')
                return
            }
            if (key === 'r') {
                if (event.shiftKey) {
                    actions.rotateSelection(90)
                    return
                }
                state.setTransformMode('resize')
                return
            }
            if (key === '2') {
                state.setViewMode('2d')
                return
            }
            if (key === '3') {
                state.setViewMode('3d')
                return
            }
            if (key === '4') {
                state.setViewMode('split')
                return
            }
            if (key === 'f') {
                state.requestView2d('fit')
                state.requestCamera('fit')
                return
            }
            if (key === 'z' && !event.shiftKey) {
                state.setLayers({ zones: !state.layers.zones })
                return
            }
            if (key === 'g') {
                state.setGrid({ snap: !state.snap })
                state.notify(`Snapping ${!state.snap ? 'on' : 'off'}`, 'info')
                return
            }
            if (key === '?') {
                state.openDialog({ type: 'shortcuts' })
                return
            }

            const tool = toolKeys[key]
            if (tool) {
                state.setTool(tool)
                if (tool !== 'select' && tool !== 'pan' && state.viewMode === '3d') state.setViewMode('split')
            }
        }

        window.addEventListener('keydown', onKeyDown)

        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])
}
