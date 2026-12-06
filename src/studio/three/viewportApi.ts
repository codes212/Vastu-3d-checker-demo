import type { Vec2 } from '@/studio/model/types'

/** Bridges imperative 3D viewport features (drops, screenshots) to the rest of the UI. */
export const viewportApi: {
    dropToPlan: ((clientX: number, clientY: number) => Vec2 | null) | null
    capture: ((width?: number, height?: number) => string | null) | null
} = {
    dropToPlan: null,
    capture: null
}

export const cameraMemory: { position: [number, number, number] | null, target: [number, number, number] | null, projectKey: string | null } = {
    position: null,
    target: null,
    projectKey: null
}
