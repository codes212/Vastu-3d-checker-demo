import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export interface BuildParams {
    w: number
    d: number
    h: number
    materials: Record<string, string>
    variant?: string
    slots: Record<string, string>
}

export type Builder = (params: BuildParams) => THREE.Group

/** Colour for a material slot, falling back to the asset default and then a neutral. */
export const slot = (params: BuildParams, id: string, fallback = '#b9a88f'): string => params.materials[id] ?? params.slots[id] ?? fallback

export const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, shadows = true): THREE.Mesh => {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(x, y, z)
    m.castShadow = shadows
    m.receiveShadow = shadows
    return m
}

/** Box placed by its bottom face: y is the bottom height. */
export const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, radius = 0): THREE.Mesh => {
    const safeW = Math.max(0.002, w)
    const safeH = Math.max(0.002, h)
    const safeD = Math.max(0.002, d)
    const r = Math.min(radius, safeW / 2 - 0.0005, safeH / 2 - 0.0005, safeD / 2 - 0.0005)
    const geometry = r > 0.002 ? new RoundedBoxGeometry(safeW, safeH, safeD, 3, r) : new THREE.BoxGeometry(safeW, safeH, safeD)
    return mesh(geometry, material, x, y + safeH / 2, z)
}

export const cyl = (rTop: number, rBottom: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, segments = 24): THREE.Mesh => mesh(new THREE.CylinderGeometry(Math.max(0.001, rTop), Math.max(0.001, rBottom), Math.max(0.001, h), segments), material, x, y + h / 2, z)

export const sphere = (r: number, material: THREE.Material, x = 0, y = 0, z = 0, scale: [number, number, number] = [1, 1, 1], segments = 20): THREE.Mesh => {
    const m = mesh(new THREE.SphereGeometry(Math.max(0.001, r), segments, Math.round(segments * 0.7)), material, x, y, z)
    m.scale.set(scale[0], scale[1], scale[2])
    return m
}

export const lathe = (profile: Array<[number, number]>, material: THREE.Material, x = 0, y = 0, z = 0, segments = 32): THREE.Mesh => {
    const points = profile.map(([r, height]) => new THREE.Vector2(Math.max(0.0005, r), height))
    return mesh(new THREE.LatheGeometry(points, segments), material, x, y, z)
}

export const tube = (points: Array<[number, number, number]>, radius: number, material: THREE.Material, segments = 24): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    return mesh(new THREE.TubeGeometry(curve, segments, radius, 10, false), material)
}

export const plane = (w: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => mesh(new THREE.PlaneGeometry(Math.max(0.001, w), Math.max(0.001, h)), material, x, y, z, false)

export const group = (...children: THREE.Object3D[]): THREE.Group => {
    const g = new THREE.Group()
    for (const child of children) g.add(child)
    return g
}

export const rotateY = <T extends THREE.Object3D>(object: T, radians: number): T => {
    object.rotation.y = radians
    return object
}

export const at = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T => {
    object.position.set(x, y, z)
    return object
}

export const legs = (w: number, d: number, h: number, size: number, material: THREE.Material, inset = 0.04, round = false): THREE.Mesh[] => {
    const xs = [-w / 2 + inset + size / 2, w / 2 - inset - size / 2]
    const zs = [-d / 2 + inset + size / 2, d / 2 - inset - size / 2]
    const result: THREE.Mesh[] = []

    for (const x of xs) {
        for (const z of zs) {
            result.push(round ? cyl(size / 2, size / 2.6, h, material, x, 0, z, 12) : box(size, h, size, material, x, 0, z))
        }
    }

    return result
}

export const clampDim = (value: number, min: number, max = Infinity): number => Math.min(max, Math.max(min, value))
