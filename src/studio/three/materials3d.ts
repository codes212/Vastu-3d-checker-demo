import type { SurfaceFinish } from '@/studio/model/types'

import * as THREE from 'three'
import { getMaterialPreset } from '@/studio/model/materials'
import { getFabricTexture, getPresetTexture } from '@/studio/three/textures'

const cache = new Map<string, THREE.Material>()

export interface MatOptions {
    roughness?: number
    metalness?: number
    transparent?: boolean
    opacity?: number
    emissive?: string
    emissiveIntensity?: number
    map?: THREE.Texture | null
    side?: THREE.Side
    depthWrite?: boolean
    flat?: boolean
}

export const mat = (color: string, roughness = 0.7, metalness = 0, extra: Omit<MatOptions, 'roughness' | 'metalness'> = {}): THREE.MeshStandardMaterial => {
    const key = `std|${color}|${roughness}|${metalness}|${extra.transparent ?? ''}|${extra.opacity ?? ''}|${extra.emissive ?? ''}|${extra.emissiveIntensity ?? ''}|${extra.map?.uuid ?? ''}|${extra.side ?? ''}|${extra.depthWrite ?? ''}|${extra.flat ?? ''}`
    const cached = cache.get(key)
    if (cached) return cached as THREE.MeshStandardMaterial

    const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness,
        metalness,
        transparent: extra.transparent ?? false,
        opacity: extra.opacity ?? 1,
        emissive: extra.emissive ? new THREE.Color(extra.emissive) : new THREE.Color('#000000'),
        emissiveIntensity: extra.emissiveIntensity ?? 1,
        map: extra.map ?? null,
        side: extra.side ?? THREE.FrontSide,
        depthWrite: extra.depthWrite ?? true,
        flatShading: extra.flat ?? false
    })

    cache.set(key, material)

    return material
}

export const fabricMat = (color: string): THREE.MeshStandardMaterial => mat(color, 0.95, 0, { map: getFabricTexture() })

export const metalMat = (color: string, roughness = 0.35): THREE.MeshStandardMaterial => mat(color, roughness, 0.85)

export const glassMat = (tintColor = '#c9dfe8', opacity = 0.28): THREE.MeshStandardMaterial => mat(tintColor, 0.05, 0.1, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })

export const waterMat = (color = '#4f96b8', opacity = 0.75): THREE.MeshStandardMaterial => mat(color, 0.08, 0.2, { transparent: true, opacity, depthWrite: false })

export const glowMat = (color = '#fff1d0', intensity = 1.6): THREE.MeshStandardMaterial => mat(color, 0.4, 0, { emissive: color, emissiveIntensity: intensity })

export const mirrorMat = (): THREE.MeshStandardMaterial => mat('#dce5e8', 0.03, 1)

export const textureMat = (texture: THREE.Texture | null, roughness = 0.75, color = '#ffffff'): THREE.MeshStandardMaterial => mat(color, roughness, 0, { map: texture })

/** Material for a wall face, floor or ceiling finish chosen in the material editor. */
export const finishMaterial = (finish: SurfaceFinish, fallbackRoughness = 0.9): THREE.MeshStandardMaterial => {
    const preset = getMaterialPreset(finish.materialId)

    if (preset && preset.texture !== 'none') {
        const texture = getPresetTexture(preset)
        return mat('#ffffff', preset.roughness, preset.metalness, { map: texture })
    }

    if (preset) return mat(finish.color || preset.color, preset.roughness, preset.metalness)

    return mat(finish.color, fallbackRoughness, 0)
}

export const highlightMat = (): THREE.MeshStandardMaterial => mat('#d9574a', 0.6, 0, { transparent: true, opacity: 0.45, emissive: '#d9574a', emissiveIntensity: 0.6, depthWrite: false })

export const selectionMat = (): THREE.MeshStandardMaterial => mat('#3f74d8', 0.6, 0, { transparent: true, opacity: 0.25, emissive: '#3f74d8', emissiveIntensity: 0.5, depthWrite: false })
