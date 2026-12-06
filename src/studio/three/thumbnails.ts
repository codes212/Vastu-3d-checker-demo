import type { AssetDef } from '@/studio/assets/types'

import * as THREE from 'three'
import { defaultMaterials } from '@/studio/assets/catalog'
import { buildAssetModel, disposeModel } from '@/studio/three/builders'

/*
 * Renders library previews from the same procedural models the scene uses, with a
 * single shared offscreen WebGL renderer so the library never opens extra contexts.
 */

const SIZE = 160
const results = new Map<string, string>()
const listeners = new Map<string, Set<(url: string) => void>>()
const queue: AssetDef[] = []
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let busy = false
let failed = false

const ensureRenderer = (): boolean => {
    if (failed) return false
    if (renderer) return true

    try {
        const canvas = document.createElement('canvas')
        canvas.width = SIZE
        canvas.height = SIZE
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
        renderer.setPixelRatio(1)
        renderer.setSize(SIZE, SIZE, false)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.05

        scene = new THREE.Scene()
        scene.add(new THREE.HemisphereLight('#fff8ec', '#8c7b66', 1.6))
        const key = new THREE.DirectionalLight('#ffffff', 2.2)
        key.position.set(3, 5, 4)
        scene.add(key)
        const rim = new THREE.DirectionalLight('#dfe9ff', 0.8)
        rim.position.set(-4, 3, -3)
        scene.add(rim)

        camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100)
        return true
    }
    catch {
        failed = true
        renderer = null
        return false
    }
}

const renderOne = (asset: AssetDef): string | null => {
    if (!renderer || !scene || !camera) return null

    const model = buildAssetModel(asset, asset.size, defaultMaterials(asset))
    model.rotation.y = asset.mount === 'wall' ? 0 : -Math.PI / 6
    scene.add(model)

    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const centre = box.getCenter(new THREE.Vector3())
    const radius = Math.max(size.x, size.y, size.z) * 0.62 + 0.001
    const distance = radius / Math.sin((camera.fov * Math.PI) / 360) * 1.05
    const elevation = asset.mount === 'wall' ? 0.12 : 0.55

    camera.position.set(centre.x + distance * 0.35, centre.y + distance * elevation, centre.z + distance * 0.95)
    camera.lookAt(centre)
    camera.near = distance / 50
    camera.far = distance * 10
    camera.updateProjectionMatrix()

    renderer.render(scene, camera)
    const url = renderer.domElement.toDataURL('image/png')

    scene.remove(model)
    disposeModel(model)

    return url
}

const pump = () => {
    if (busy) return
    const next = queue.shift()
    if (!next) return

    busy = true

    const run = () => {
        try {
            if (!results.has(next.id) && ensureRenderer()) {
                const url = renderOne(next)
                if (url) {
                    results.set(next.id, url)
                    listeners.get(next.id)?.forEach(listener => listener(url))
                }
            }
        }
        catch (error) {
            console.error('Thumbnail rendering failed', error)
        }
        finally {
            busy = false
            window.setTimeout(pump, 16)
        }
    }

    const idle = (window as unknown as { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback
    if (idle) idle(run, { timeout: 400 })
    else window.setTimeout(run, 16)
}

export const getThumbnail = (asset: AssetDef): string | null => results.get(asset.id) ?? null

export const requestThumbnail = (asset: AssetDef, listener: (url: string) => void): (() => void) => {
    const existing = results.get(asset.id)
    if (existing) {
        listener(existing)
        return () => undefined
    }

    if (!listeners.has(asset.id)) listeners.set(asset.id, new Set())
    listeners.get(asset.id)!.add(listener)

    if (!queue.some(entry => entry.id === asset.id)) queue.push(asset)
    pump()

    return () => {
        listeners.get(asset.id)?.delete(listener)
    }
}

export const thumbnailsSupported = (): boolean => !failed
