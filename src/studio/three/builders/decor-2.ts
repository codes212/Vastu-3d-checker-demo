import type { Builder } from '@/studio/three/builders/helpers'

import * as THREE from 'three'
import { shade, tint } from '@/studio/editor2d/symbols'
import {
    at,
    box,
    cyl,
    group,
    lathe,
    mesh,
    plane,
    slot,
    sphere,
    tube
} from '@/studio/three/builders/helpers'
import {
    fabricMat,
    glassMat,
    glowMat,
    mat,
    metalMat,
    mirrorMat,
    textureMat,
    waterMat
} from '@/studio/three/materials3d'
import { getArtTexture, getPlaqueTexture, getPresetTexture } from '@/studio/three/textures'
import { getMaterialPreset } from '@/studio/model/materials'

export const buildPainting: Builder = params => {
    const { w, d, h } = params
    const frame = mat(slot(params, 'wood', '#6b4a2f'), 0.5)
    const g = group()
    const border = Math.min(0.05, Math.min(w, h) * 0.06)

    g.add(box(w, h, d, frame, 0, 0, 0, 0.004))
    g.add(box(w - border * 2, h - border * 2, 0.004, mat('#f4efe4', 0.9), 0, border, d / 2))
    const art = plane(w - border * 2 - 0.03, h - border * 2 - 0.03, textureMat(getArtTexture(params.variant ?? 'abstract'), 0.8), 0, h / 2, d / 2 + 0.004)
    g.add(art)

    return g
}

const quadruped = (body: THREE.Material, options: { length: number, height: number, width: number, neck: number, head: number, running?: boolean, horns?: boolean, ears?: number, trunk?: boolean, tail?: boolean }): THREE.Group => {
    const g = group()
    const { length, height, width } = options
    const legH = height * 0.48
    const bodyY = legH + height * 0.16

    g.add(sphere(0.5, body, 0, bodyY, 0, [width, height * 0.36, length], 20))

    const legPositions: Array<[number, number, number]> = [
        [-width * 0.28, 0, length * 0.32],
        [width * 0.28, 0, length * 0.32],
        [-width * 0.28, 0, -length * 0.32],
        [width * 0.28, 0, -length * 0.32]
    ]

    legPositions.forEach(([x, , z], index) => {
        const leg = cyl(width * 0.09, width * 0.07, legH + height * 0.05, body, x, 0, z, 10)
        if (options.running) {
            const swing = index < 2 ? (index === 0 ? -0.7 : -0.25) : (index === 2 ? 0.45 : 0.15)
            leg.rotation.x = swing
            leg.position.y = (legH + height * 0.05) / 2 + Math.abs(swing) * 0.02
        }
        g.add(leg)
    })

    const neck = cyl(width * 0.16, width * 0.22, options.neck, body, 0, 0, 0, 12)
    neck.rotation.x = options.running ? 0.75 : 0.55
    neck.position.set(0, bodyY + options.neck * 0.32, length * 0.42)
    g.add(neck)

    const headZ = length * 0.42 + options.neck * 0.62
    const headY = bodyY + options.neck * 0.62
    g.add(sphere(0.5, body, 0, headY, headZ, [width * 0.42, options.head * 0.7, options.head], 16))

    if (options.horns) {
        for (const sx of [-1, 1]) {
            const horn = cyl(0.002, width * 0.05, width * 0.35, body, sx * width * 0.2, headY + options.head * 0.15, headZ - options.head * 0.1, 8)
            horn.rotation.z = -sx * 0.9
            g.add(horn)
        }
    }

    if (options.ears) {
        for (const sx of [-1, 1]) g.add(sphere(0.5, body, sx * width * 0.28, headY, headZ - options.head * 0.2, [options.ears * 0.15, options.ears, options.ears * 0.85], 12))
    }

    if (options.trunk) {
        g.add(tube([
            [0, headY - options.head * 0.1, headZ + options.head * 0.35],
            [0, headY - options.head * 0.45, headZ + options.head * 0.55],
            [0, headY - options.head * 0.3, headZ + options.head * 0.85],
            [0, headY + options.head * 0.15, headZ + options.head * 0.95]
        ], width * 0.07, body, 20))
        for (const sx of [-1, 1]) {
            const tusk = cyl(0.002, width * 0.035, options.head * 0.45, mat('#f3ecdc', 0.4), sx * width * 0.1, headY - options.head * 0.35, headZ + options.head * 0.35, 8)
            tusk.rotation.x = 1.2
            g.add(tusk)
        }
    }

    if (options.tail !== false) {
        const tail = cyl(width * 0.02, width * 0.05, height * 0.4, body, 0, 0, 0, 8)
        tail.rotation.x = options.running ? -1.1 : -0.25
        tail.position.set(0, bodyY, -length * 0.55)
        g.add(tail)
    }

    return g
}

export const buildStatue: Builder = params => {
    const { w, d, h } = params
    const metal = metalMat(slot(params, 'metal', '#b0823d'), 0.32)
    const plinth = mat('#3a332c', 0.6)
    const g = group()
    const base = Math.min(0.04, h * 0.12)

    switch (params.variant) {
        case 'horse': {
            g.add(box(w, base, d, plinth, 0, 0, 0, 0.006))
            const horse = quadruped(metal, { length: w * 0.75, height: h - base, width: d * 0.6, neck: (h - base) * 0.42, head: w * 0.22, running: true })
            horse.rotation.y = Math.PI / 2
            at(horse, 0, base, 0)
            g.add(horse)
            return g
        }

        case 'bull':
        case 'cow': {
            g.add(box(w, base, d, plinth, 0, 0, 0, 0.006))
            const adult = quadruped(metal, { length: w * (params.variant === 'cow' ? 0.6 : 0.78), height: h - base, width: d * 0.62, neck: (h - base) * 0.25, head: w * 0.18, horns: true })
            adult.rotation.y = Math.PI / 2
            at(adult, params.variant === 'cow' ? -w * 0.12 : 0, base, 0)
            g.add(adult)
            if (params.variant === 'cow') {
                const calf = quadruped(metal, { length: w * 0.32, height: (h - base) * 0.55, width: d * 0.38, neck: (h - base) * 0.15, head: w * 0.1 })
                calf.rotation.y = Math.PI / 2 + 0.3
                at(calf, w * 0.3, base, d * 0.05)
                g.add(calf)
            }
            return g
        }

        case 'elephant': {
            for (const sx of [-1, 1]) {
                const elephant = quadruped(metal, { length: w * 0.36, height: h * 0.95, width: d * 0.75, neck: h * 0.08, head: w * 0.2, ears: h * 0.28, trunk: true })
                at(elephant, sx * w * 0.25, 0, 0)
                elephant.rotation.y = sx > 0 ? -0.15 : 0.15
                g.add(elephant)
            }
            return g
        }

        case 'tortoise': {
            g.add(cyl(Math.max(w, d) * 0.55, Math.max(w, d) * 0.55, 0.01, metal, 0, 0, 0, 32))
            g.add(sphere(0.5, metal, 0, 0.012, 0, [w * 0.85, h * 1.4, d * 0.8], 20))
            g.add(sphere(0.5, metal, 0, h * 0.25, d * 0.48, [w * 0.25, h * 0.45, d * 0.25], 14))
            for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(sphere(0.5, metal, sx * w * 0.38, h * 0.12, sz * d * 0.28, [w * 0.18, h * 0.25, d * 0.2], 10))
            return g
        }

        case 'ganesh': {
            const gold = metal
            const lotus = metalMat(tint(slot(params, 'metal', '#c08b3a'), 0.15), 0.35)
            g.add(cyl(w * 0.5, w * 0.48, h * 0.08, lotus, 0, 0, 0, 24))
            for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2
                const petal = sphere(0.5, lotus, Math.cos(angle) * w * 0.42, h * 0.1, Math.sin(angle) * w * 0.42, [w * 0.18, h * 0.08, w * 0.1], 10)
                petal.rotation.y = -angle
                g.add(petal)
            }
            g.add(sphere(0.5, gold, 0, h * 0.25, 0, [w * 0.85, h * 0.24, d * 0.75], 16))
            g.add(sphere(0.5, gold, 0, h * 0.43, d * 0.06, [w * 0.62, h * 0.3, d * 0.55], 18))
            g.add(sphere(0.5, gold, 0, h * 0.68, d * 0.05, [w * 0.42, h * 0.24, d * 0.42], 18))
            for (const sx of [-1, 1]) g.add(sphere(0.5, gold, sx * w * 0.26, h * 0.68, 0, [w * 0.05, h * 0.2, d * 0.28], 12))
            g.add(tube([
                [0, h * 0.64, d * 0.24],
                [0, h * 0.52, d * 0.32],
                [w * 0.08, h * 0.44, d * 0.3],
                [w * 0.14, h * 0.48, d * 0.26]
            ], w * 0.045, gold, 16))
            g.add(cyl(0.002, w * 0.14, h * 0.18, gold, 0, h * 0.78, d * 0.04, 12))
            for (const sx of [-1, 1]) {
                const upper = cyl(w * 0.05, w * 0.06, h * 0.22, gold, sx * w * 0.36, h * 0.38, d * 0.05, 8)
                upper.rotation.z = sx * 0.6
                g.add(upper)
                const lower = cyl(w * 0.05, w * 0.06, h * 0.2, gold, sx * w * 0.3, h * 0.28, d * 0.2, 8)
                lower.rotation.x = 1.1
                g.add(lower)
            }
            g.add(sphere(w * 0.07, mat('#f2c76e', 0.4), w * 0.3, h * 0.33, d * 0.38))
            return g
        }

        default:
            g.add(box(w, h, d, metal, 0, 0, 0, 0.01))
            return g
    }
}

export const buildPlaque: Builder = params => {
    const { w, d, h } = params
    const color = slot(params, 'metal', slot(params, 'accent', '#c49a4a'))
    const texture = getPlaqueTexture(params.variant ?? 'om', color)
    const g = group()

    if (params.variant === 'compass') {
        const disc = cyl(w / 2, w / 2, Math.max(0.004, h), metalMat(color, 0.4), 0, 0, 0, 48)
        g.add(disc)
        const top = new THREE.Mesh(new THREE.CircleGeometry(w / 2 - 0.01, 48), textureMat(texture, 0.45))
        top.rotation.x = -Math.PI / 2
        top.position.y = Math.max(0.004, h) + 0.001
        top.receiveShadow = true
        g.add(top)
        return g
    }

    g.add(box(w, h, d, metalMat(shade(color, 0.2), 0.4), 0, 0, 0, 0.004))
    g.add(plane(w - 0.02, h - 0.02, textureMat(texture, 0.5), 0, h / 2, d / 2 + 0.001))

    return g
}

export const buildPyramid: Builder = params => {
    const { w, h } = params
    const copper = metalMat(slot(params, 'metal', '#b87333'), 0.3)
    const geometry = new THREE.ConeGeometry(w / Math.SQRT2, h, 4, 1)
    geometry.rotateY(Math.PI / 4)
    return group(mesh(geometry, copper, 0, h / 2, 0))
}

export const buildStrip: Builder = params => {
    const { w, d, h } = params
    const copper = metalMat(slot(params, 'metal', '#b87333'), 0.28)
    return group(box(w, Math.max(0.002, h), d, copper, 0, 0, 0))
}

export const buildMirror: Builder = params => {
    const { w, d, h } = params
    const frameColor = slot(params, 'wood', slot(params, 'metal', '#6b4a2f'))
    const frame = params.variant === 'round' ? metalMat(frameColor, 0.3) : mat(frameColor, 0.5)
    const g = group()

    if (params.variant === 'round') {
        const r = Math.min(w, h) / 2
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r - 0.02, 0.025, 12, 48), frame)
        ring.position.set(0, r, 0)
        ring.castShadow = true
        g.add(ring)
        const glass = new THREE.Mesh(new THREE.CircleGeometry(r - 0.03, 48), mirrorMat())
        glass.position.set(0, r, 0.004)
        g.add(glass)
        return g
    }

    g.add(box(w, h, d, frame, 0, 0, 0, 0.006))
    g.add(box(w - 0.08, h - 0.08, 0.004, mirrorMat(), 0, 0.04, d / 2))

    return g
}

export const buildCrystal: Builder = params => {
    const { w, h } = params
    const crystal = mat(slot(params, 'body', '#d8d4f0'), 0.08, 0.1, { transparent: true, opacity: 0.75 })
    const g = group(cyl(w * 0.45, w * 0.5, h * 0.12, mat('#6f6758', 0.8), 0, 0, 0, 12))
    const spikes: Array<[number, number, number, number]> = [[0, 0, 1, 0], [0.18, 0.1, 0.7, 0.3], [-0.2, 0.05, 0.75, -0.35], [0.05, -0.2, 0.6, 0.2], [-0.1, 0.2, 0.55, -0.2]]

    for (const [x, z, scaleH, tilt] of spikes) {
        const geometry = new THREE.ConeGeometry(w * 0.12, h * scaleH, 6)
        const spike = mesh(geometry, crystal, x * w, h * 0.1 + (h * scaleH) / 2, z * w)
        spike.rotation.z = tilt
        g.add(spike)
    }

    return g
}

export const buildChime: Builder = params => {
    const { w, h } = params
    const metal = metalMat(slot(params, 'metal', '#b9b6b0'), 0.25)
    const string = mat('#3a3632', 0.8)
    const g = group()
    const topY = h

    g.add(cyl(w * 0.4, w * 0.4, 0.02, mat('#7a5537', 0.6), 0, topY - 0.08, 0, 24))
    g.add(cyl(0.002, 0.002, 0.08, string, 0, topY - 0.08, 0, 4))

    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2
        const length = h * (0.35 + i * 0.07)
        g.add(cyl(0.012, 0.012, length, metal, Math.cos(angle) * w * 0.3, topY - 0.12 - length, Math.sin(angle) * w * 0.3, 10))
    }

    g.add(cyl(w * 0.15, w * 0.15, 0.01, mat('#7a5537', 0.6), 0, topY - h * 0.75, 0, 16))

    return g
}

export const buildFountain: Builder = params => {
    const { w, h } = params
    const stone = mat(slot(params, 'body', '#8f8a82'), 0.8)
    const water = waterMat('#6fb2d0', 0.7)
    const g = group()
    const r = w / 2

    g.add(lathe([[0, 0], [r, 0], [r, h * 0.18], [r * 0.9, h * 0.2], [r * 0.85, h * 0.06], [0, h * 0.06]], stone, 0, 0, 0))
    g.add(cyl(r * 0.85, r * 0.85, 0.005, water, 0, h * 0.15, 0, 32))
    g.add(cyl(r * 0.15, r * 0.2, h * 0.45, stone, 0, h * 0.06, 0, 16))
    g.add(lathe([[0, 0], [r * 0.55, 0.02], [r * 0.6, h * 0.1], [r * 0.5, h * 0.1], [0, h * 0.04]], stone, 0, h * 0.5, 0))
    g.add(cyl(r * 0.48, r * 0.48, 0.004, water, 0, h * 0.58, 0, 24))
    g.add(cyl(r * 0.08, r * 0.1, h * 0.25, stone, 0, h * 0.6, 0, 12))
    g.add(sphere(r * 0.12, stone, 0, h * 0.88, 0))
    g.add(cyl(0.004, r * 0.25, h * 0.32, mat('#cfe6f0', 0.1, 0, { transparent: true, opacity: 0.35 }), 0, h * 0.55, 0, 16))

    return g
}

export const buildUrli: Builder = params => {
    const { w, h } = params
    const brass = metalMat(slot(params, 'metal', '#b38b4f'), 0.3)
    const r = w / 2
    const g = group(lathe([[0, 0], [r * 0.45, 0], [r * 0.8, h * 0.25], [r, h * 0.85], [r * 0.95, h * 0.9], [r * 0.75, h * 0.3], [0, h * 0.1]], brass))
    g.add(cyl(r * 0.92, r * 0.92, 0.004, waterMat('#4f8fa8', 0.85), 0, h * 0.78, 0, 32))
    const colors = ['#e8735a', '#f3c64f', '#f7f2ea', '#d24d6e']

    for (let i = 0; i < 9; i++) {
        const angle = i * 2.4
        const distance = r * (0.15 + (i % 3) * 0.22)
        g.add(sphere(r * 0.08, mat(colors[i % colors.length], 0.7), Math.cos(angle) * distance, h * 0.8, Math.sin(angle) * distance, [1, 0.45, 1], 10))
    }

    return g
}

const foliage = (g: THREE.Group, color: string, count: number, radius: number, centreY: number, spread: number, seed: number) => {
    let a = seed
    const rand = () => {
        a = (a * 9301 + 49297) % 233280
        return a / 233280
    }

    for (let i = 0; i < count; i++) {
        const leaf = mat(i % 3 === 0 ? tint(color, 0.15) : i % 3 === 1 ? shade(color, 0.12) : color, 0.85, 0, { flat: true })
        const geometry = new THREE.IcosahedronGeometry(radius * (0.6 + rand() * 0.5), 1)
        const m = mesh(geometry, leaf, (rand() - 0.5) * spread, centreY + (rand() - 0.5) * spread * 0.8, (rand() - 0.5) * spread)
        g.add(m)
    }
}

export const buildPlant: Builder = params => {
    const { w, h } = params
    const potColor = slot(params, 'body', '#b5694a')
    const leaf = slot(params, 'accent', '#5d8c42')
    const g = group()
    const r = w / 2

    switch (params.variant) {
        case 'shrub':
            foliage(g, leaf, 9, r * 0.55, h * 0.5, w * 0.6, 7)
            return g

        case 'tulsi': {
            const planter = mat(potColor, 0.85)
            const planterH = h * 0.55
            g.add(box(w * 0.82, planterH * 0.2, w * 0.82, planter, 0, 0, 0, 0.01))
            g.add(box(w * 0.66, planterH * 0.65, w * 0.66, planter, 0, planterH * 0.2, 0, 0.01))
            g.add(box(w * 0.86, planterH * 0.15, w * 0.86, mat(shade(potColor, 0.15), 0.8), 0, planterH * 0.85, 0, 0.012))
            for (const sx of [-1, 1]) g.add(box(0.012, planterH * 0.3, 0.004, mat('#b3261e', 0.7), sx * w * 0.08, planterH * 0.35, w * 0.33 + 0.003))
            g.add(cyl(0.012, 0.015, h * 0.25, mat('#5b4330', 0.8), 0, planterH, 0, 8))
            foliage(g, leaf, 14, r * 0.22, planterH + h * 0.28, w * 0.45, 11)
            return g
        }

        case 'bamboo': {
            g.add(cyl(r * 0.7, r * 0.55, h * 0.22, mat(potColor, 0.4), 0, 0, 0, 20))
            const stalk = mat(leaf, 0.6)
            for (let i = 0; i < 5; i++) {
                const angle = (i / 5) * Math.PI * 2
                const height = h * (0.6 + (i % 3) * 0.12)
                const x = Math.cos(angle) * r * 0.25
                const z = Math.sin(angle) * r * 0.25
                g.add(cyl(0.008, 0.008, height, stalk, x, h * 0.2, z, 8))
                for (let n = 1; n < 4; n++) g.add(cyl(0.011, 0.011, 0.01, mat(shade(leaf, 0.2), 0.6), x, h * 0.2 + (height * n) / 4, z, 8))
                const tuft = sphere(0.5, mat(tint(leaf, 0.1), 0.8, 0, { flat: true }), x, h * 0.2 + height, z, [0.12, 0.05, 0.05], 6)
                tuft.rotation.y = angle
                g.add(tuft)
            }
            return g
        }

        case 'cactus': {
            g.add(cyl(r * 0.8, r * 0.6, h * 0.25, mat(potColor, 0.8), 0, 0, 0, 20))
            const body = mat(leaf, 0.7)
            g.add(cyl(r * 0.32, r * 0.35, h * 0.65, body, 0, h * 0.25, 0, 12))
            g.add(sphere(r * 0.32, body, 0, h * 0.9, 0))
            g.add(cyl(r * 0.18, r * 0.2, h * 0.22, body, r * 0.4, h * 0.5, 0, 10))
            g.add(sphere(r * 0.18, body, r * 0.4, h * 0.72, 0))
            g.add(cyl(r * 0.16, r * 0.18, h * 0.18, body, -r * 0.38, h * 0.42, 0, 10))
            return g
        }

        case 'money': {
            g.add(cyl(r * 0.6, r * 0.5, h * 0.3, mat(potColor, 0.6), 0, 0, 0, 20))
            g.add(cyl(0.015, 0.015, h * 0.65, mat('#6b5236', 0.9), 0, h * 0.3, 0, 8))
            const leafMat = mat(leaf, 0.7, 0, { side: THREE.DoubleSide })
            for (let i = 0; i < 22; i++) {
                const angle = i * 1.1
                const y = h * 0.32 + (i / 22) * h * 0.62
                const leafMesh = sphere(0.5, leafMat, Math.cos(angle) * r * 0.25, y, Math.sin(angle) * r * 0.25, [0.09, 0.012, 0.07], 8)
                leafMesh.rotation.set(0.4, -angle, 0.3)
                g.add(leafMesh)
            }
            return g
        }

        case 'large': {
            g.add(lathe([[0, 0], [r * 0.55, 0], [r * 0.7, h * 0.28], [r * 0.66, h * 0.3], [0, h * 0.3]], fabricMat(potColor)))
            g.add(cyl(0.02, 0.03, h * 0.5, mat('#6b5236', 0.9), 0, h * 0.28, 0, 8))
            const leafMat = mat(leaf, 0.65, 0, { side: THREE.DoubleSide })
            for (let i = 0; i < 16; i++) {
                const angle = i * 2.2
                const y = h * 0.5 + (i / 16) * h * 0.45
                const spread = r * (0.25 + (i % 4) * 0.1)
                const leafMesh = sphere(0.5, leafMat, Math.cos(angle) * spread, y, Math.sin(angle) * spread, [0.22, 0.02, 0.16], 10)
                leafMesh.rotation.set(0.5, -angle, 0.2)
                g.add(leafMesh)
            }
            return g
        }

        default: {
            g.add(lathe([[0, 0], [r * 0.55, 0], [r * 0.72, h * 0.32], [r * 0.68, h * 0.34], [0, h * 0.34]], mat(potColor, 0.85)))
            foliage(g, leaf, 12, r * 0.38, h * 0.6, w * 0.6, 3)
            return g
        }
    }
}

export const buildBowl: Builder = params => {
    const { w, h } = params
    const r = w / 2
    const g = group(lathe([[0, 0], [r * 0.5, 0], [r, h * 0.85], [r * 0.95, h], [r * 0.45, h * 0.12], [0, h * 0.1]], glassMat('#e8eef0', 0.55)))
    g.add(sphere(0.5, mat('#f8f6f1', 0.95), 0, h * 0.62, 0, [w * 0.88, h * 0.5, w * 0.88], 16))
    return g
}

export const buildLamp: Builder = params => {
    const { w, h } = params
    const metal = metalMat(slot(params, 'metal', '#2f2d2a'), 0.35)
    const shadeMat = mat(slot(params, 'fabric', '#efe4cc'), 0.9, 0, { emissive: '#ffe2a8', emissiveIntensity: 0.35, side: THREE.DoubleSide })
    const bulb = glowMat('#fff1d0', 1.8)
    const g = group()
    const r = w / 2

    switch (params.variant) {
        case 'floor':
            g.add(cyl(r * 0.6, r * 0.65, 0.025, metal, 0, 0, 0, 24))
            g.add(cyl(0.012, 0.012, h - 0.35, metal, 0, 0.025, 0, 10))
            g.add(mesh(new THREE.CylinderGeometry(r * 0.6, r, 0.32, 28, 1, true), shadeMat, 0, h - 0.18, 0))
            g.add(sphere(0.035, bulb, 0, h - 0.2, 0))
            return g

        case 'table':
            g.add(sphere(0.5, mat(slot(params, 'body', '#c9a27a'), 0.4), 0, h * 0.25, 0, [r * 1.1, h * 0.5, r * 1.1], 20))
            g.add(cyl(0.01, 0.01, h * 0.2, metalMat('#c9a76a'), 0, h * 0.45, 0, 8))
            g.add(mesh(new THREE.CylinderGeometry(r * 0.6, r, h * 0.38, 24, 1, true), shadeMat, 0, h * 0.78, 0))
            g.add(sphere(0.025, bulb, 0, h * 0.72, 0))
            return g

        case 'pendant':
            g.add(cyl(0.004, 0.004, h * 0.75, metal, 0, h * 0.25, 0, 6))
            g.add(mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(slot(params, 'metal', '#2f2d2a'), 0.4, 0.6, { side: THREE.DoubleSide }), 0, 0.02, 0))
            g.add(sphere(0.04, bulb, 0, 0.04, 0))
            return g

        case 'chandelier': {
            const brass = metalMat(slot(params, 'metal', '#c49a4a'), 0.3)
            g.add(cyl(0.008, 0.008, h * 0.45, brass, 0, h * 0.55, 0, 8))
            g.add(sphere(0.06, brass, 0, h * 0.5, 0))
            for (let i = 0; i < 6; i++) {
                const angle = (i / 6) * Math.PI * 2
                g.add(tube([[0, h * 0.5, 0], [Math.cos(angle) * r * 0.5, h * 0.42, Math.sin(angle) * r * 0.5], [Math.cos(angle) * r * 0.9, h * 0.38, Math.sin(angle) * r * 0.9]], 0.008, brass, 10))
                g.add(cyl(0.022, 0.018, 0.04, brass, Math.cos(angle) * r * 0.9, h * 0.36, Math.sin(angle) * r * 0.9, 10))
                g.add(sphere(0.025, bulb, Math.cos(angle) * r * 0.9, h * 0.43, Math.sin(angle) * r * 0.9, [1, 1.5, 1]))
            }
            return g
        }

        case 'ceiling':
            g.add(cyl(r, r * 0.95, h * 0.6, mat(slot(params, 'body', '#f4f1ea'), 0.5, 0, { emissive: '#fff4dc', emissiveIntensity: 0.9 }), 0, 0, 0, 32))
            g.add(cyl(r * 1.02, r * 1.02, h * 0.4, metalMat('#d6d2c9', 0.4), 0, h * 0.6, 0, 32))
            return g

        case 'sconce': {
            const brass = metalMat(slot(params, 'metal', '#b38b4f'), 0.3)
            g.add(box(0.1, 0.16, 0.02, brass, 0, h * 0.3, -params.d / 2 + 0.01, 0.005))
            g.add(box(0.02, 0.02, params.d * 0.7, brass, 0, h * 0.42, 0))
            g.add(mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.5, h * 0.4, 20, 1, true), shadeMat, 0, h * 0.6, params.d * 0.25))
            g.add(sphere(0.02, bulb, 0, h * 0.56, params.d * 0.25))
            return g
        }

        case 'diya': {
            const brass = metalMat(slot(params, 'metal', '#c49a4a'), 0.28)
            g.add(lathe([[0, 0], [r * 0.9, 0], [r * 0.85, 0.03], [r * 0.2, 0.06], [0.015, 0.08]], brass))
            g.add(cyl(0.015, 0.02, h * 0.72, brass, 0, 0.06, 0, 12))
            for (const [y, size] of [[h * 0.45, 0.5], [h * 0.65, 0.4], [h * 0.82, 0.55]]) {
                g.add(lathe([[0, 0], [r * size, 0.01], [r * size * 1.05, 0.035], [0, 0.02]], brass, 0, y, 0))
            }
            for (let i = 0; i < 5; i++) {
                const angle = (i / 5) * Math.PI * 2
                g.add(sphere(0.008, mat('#ffcf6b', 0.4, 0, { emissive: '#ffb347', emissiveIntensity: 2.5 }), Math.cos(angle) * r * 0.45, h * 0.87, Math.sin(angle) * r * 0.45, [1, 2, 1], 8))
            }
            return g
        }

        default:
            g.add(sphere(r, bulb, 0, r, 0))
            return g
    }
}

export const buildCurtain: Builder = params => {
    const { w, d, h } = params
    const fabric = fabricMat(slot(params, 'fabric', '#e8dcc6'))
    const g = group()
    const rod = metalMat('#3a3632', 0.4)
    const rodCylinder = cyl(0.012, 0.012, w + 0.2, rod, 0, 0, 0, 10)
    rodCylinder.rotation.z = Math.PI / 2
    rodCylinder.position.set(0, h - 0.02, 0)
    g.add(rodCylinder)

    for (const side of [-1, 1]) {
        const panelW = w * 0.32
        const geometry = new THREE.PlaneGeometry(panelW, h - 0.06, 24, 1)
        const position = geometry.attributes.position as THREE.BufferAttribute

        for (let i = 0; i < position.count; i++) {
            const x = position.getX(i)
            position.setZ(i, Math.sin((x / panelW) * Math.PI * 7) * d * 0.25)
        }

        geometry.computeVertexNormals()
        const material = fabricMat(slot(params, 'fabric', '#e8dcc6'))
        const panel = mesh(geometry, material.side === THREE.DoubleSide ? material : mat(slot(params, 'fabric', '#e8dcc6'), 0.95, 0, { side: THREE.DoubleSide }), side * (w / 2 - panelW / 2), (h - 0.06) / 2, 0)
        g.add(panel)
    }

    void fabric
    return g
}

const rugTextureCache = new Map<string, THREE.Texture>()

const rugTexture = (primary: string, secondary: string, plain: boolean): THREE.Texture | null => {
    const key = `${primary}|${secondary}|${plain}`
    const cached = rugTextureCache.get(key)
    if (cached) return cached
    if (typeof document === 'undefined') return null

    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.fillStyle = primary
    ctx.fillRect(0, 0, 512, 512)

    if (!plain) {
        ctx.strokeStyle = secondary
        ctx.lineWidth = 18
        ctx.strokeRect(30, 30, 452, 452)
        ctx.lineWidth = 4
        ctx.strokeRect(62, 62, 388, 388)
        ctx.fillStyle = secondary
        ctx.globalAlpha = 0.85
        ctx.beginPath()
        ctx.moveTo(256, 130)
        ctx.lineTo(382, 256)
        ctx.lineTo(256, 382)
        ctx.lineTo(130, 256)
        ctx.closePath()
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.fillStyle = primary
        ctx.beginPath()
        ctx.arc(256, 256, 46, 0, Math.PI * 2)
        ctx.fill()
        for (let i = 0; i < 12; i++) {
            ctx.fillStyle = secondary
            ctx.globalAlpha = 0.6
            ctx.beginPath()
            ctx.arc(90 + i * 30, 92, 5, 0, Math.PI * 2)
            ctx.arc(90 + i * 30, 420, 5, 0, Math.PI * 2)
            ctx.fill()
        }
        ctx.globalAlpha = 1
    }

    for (let i = 0; i < 4000; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    rugTextureCache.set(key, texture)

    return texture
}

export const buildRug: Builder = params => {
    const { w, d, h } = params
    const texture = rugTexture(slot(params, 'fabric', '#b98a62'), slot(params, 'accent', '#e9dcc4'), params.variant === 'carpet')
    const g = group()
    const rug = box(w, Math.max(0.004, h), d, mat('#ffffff', 0.98, 0, { map: texture }), 0, 0, 0)
    rug.castShadow = false
    g.add(rug)
    return g
}

const clockTextureCache = new Map<string, THREE.Texture>()

const clockFace = (color: string): THREE.Texture | null => {
    const cached = clockTextureCache.get(color)
    if (cached) return cached
    if (typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = '#2f2b26'
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2
        ctx.lineWidth = i % 3 === 0 ? 8 : 4
        ctx.beginPath()
        ctx.moveTo(128 + Math.sin(angle) * 92, 128 - Math.cos(angle) * 92)
        ctx.lineTo(128 + Math.sin(angle) * 112, 128 - Math.cos(angle) * 112)
        ctx.stroke()
    }
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(128 + 52, 128 - 30)
    ctx.stroke()
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(128 - 20, 128 - 82)
    ctx.stroke()
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    clockTextureCache.set(color, texture)
    return texture
}

export const buildClock: Builder = params => {
    const { w, d } = params
    const r = w / 2
    const g = group()
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.015, 0.02, 10, 40), mat(slot(params, 'wood', '#3a3632'), 0.5))
    rim.position.set(0, r, 0)
    g.add(rim)
    const face = new THREE.Mesh(new THREE.CircleGeometry(r - 0.02, 40), mat('#ffffff', 0.7, 0, { map: clockFace(slot(params, 'body', '#f2ede3')) }))
    face.position.set(0, r, -d / 2 + 0.01)
    g.add(face)
    return g
}

export const buildAquarium: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood', '#2f2d2a'), 0.5)
    const g = group()
    const standH = h * 0.55
    const tankH = h - standH

    g.add(box(w, standH, d, wood, 0, 0, 0, 0.01))
    g.add(box(w, tankH, d, glassMat('#d8ecf2', 0.22), 0, standH, 0))
    g.add(box(w - 0.02, tankH * 0.82, d - 0.02, waterMat(slot(params, 'body', '#5fa8c9'), 0.4), 0, standH + 0.01, 0))
    g.add(box(w - 0.03, 0.04, d - 0.03, mat('#c9b48f', 0.95), 0, standH + 0.005, 0))
    g.add(box(w + 0.01, 0.04, d + 0.01, wood, 0, h - 0.02, 0))

    const fishColors = ['#f08a3c', '#f3c64f', '#e8735a', '#5aa9e6']
    for (let i = 0; i < 6; i++) {
        const fish = sphere(0.5, mat(fishColors[i % fishColors.length], 0.5), (i / 6 - 0.45) * w * 0.8, standH + tankH * (0.3 + (i % 3) * 0.15), (i % 2 - 0.5) * d * 0.3, [0.06, 0.03, 0.02], 10)
        g.add(fish)
    }

    for (let i = 0; i < 4; i++) g.add(cyl(0.004, 0.012, tankH * 0.5, mat('#4f8a3d', 0.8), (i / 4 - 0.4) * w * 0.8, standH + 0.04, -d * 0.25, 6))

    return g
}

export const buildVase: Builder = params => {
    const { w, h } = params
    const r = w / 2
    return group(lathe([[0, 0], [r * 0.6, 0], [r, h * 0.35], [r * 0.55, h * 0.8], [r * 0.6, h], [r * 0.5, h], [0, h * 0.05]], mat(slot(params, 'body', '#2f4f5f'), 0.2, 0.1)))
}

export const buildTree: Builder = params => {
    const { w, h } = params
    const bark = mat(slot(params, 'wood', '#5b4330'), 0.95)
    const canopy = slot(params, 'accent', '#4f7a3a')
    const g = group()

    if (params.variant === 'palm') {
        const segments = 6
        let x = 0
        for (let i = 0; i < segments; i++) {
            const segment = cyl(0.11 - i * 0.008, 0.13 - i * 0.008, (h * 0.8) / segments, bark, x, (h * 0.8 * i) / segments, 0, 10)
            x += 0.03
            g.add(segment)
        }
        const frondMat = mat(canopy, 0.75, 0, { side: THREE.DoubleSide, flat: true })
        for (let i = 0; i < 9; i++) {
            const angle = (i / 9) * Math.PI * 2
            const frond = sphere(0.5, frondMat, x + Math.cos(angle) * w * 0.25, h * 0.82, Math.sin(angle) * w * 0.25, [w * 0.55, 0.04, 0.35], 8)
            frond.rotation.set(0, -angle, -0.35)
            g.add(frond)
        }
        return g
    }

    g.add(cyl(0.12, 0.18, h * 0.45, bark, 0, 0, 0, 10))
    for (let i = 0; i < 3; i++) {
        const branch = cyl(0.04, 0.07, h * 0.25, bark, 0, h * 0.35, 0, 8)
        branch.rotation.set(0.6, (i / 3) * Math.PI * 2, 0)
        g.add(branch)
    }
    foliage(g, canopy, 12, w * 0.28, h * 0.68, w * 0.65, 5)

    return g
}

export const buildGroundPatch: Builder = params => {
    const { w, d, h } = params
    const presetId = params.variant === 'paving' ? 'ground-paving' : 'ground-grass'
    const preset = getMaterialPreset(presetId)
    const color = slot(params, 'accent', preset?.color ?? '#6f9a4f')
    const texture = preset ? getPresetTexture(preset, color) : null
    const g = group()
    const patch = box(w, Math.max(0.01, h), d, textureMat(texture, 0.95), 0, 0, 0)
    patch.castShadow = false
    const geometry = patch.geometry as THREE.BufferGeometry
    const uv = geometry.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d)
    uv.needsUpdate = true
    g.add(patch)
    return g
}

export const buildPool: Builder = params => {
    const { w, d, h } = params
    const coping = mat(slot(params, 'body', '#e8e3d8'), 0.7)
    const water = waterMat(slot(params, 'accent', '#3f9fc6'), params.variant === 'pond' ? 0.85 : 0.75)
    const g = group()
    const edge = params.variant === 'pond' ? 0.18 : 0.3

    g.add(box(w, h, edge, coping, 0, 0, -d / 2 + edge / 2, params.variant === 'pond' ? 0.06 : 0))
    g.add(box(w, h, edge, coping, 0, 0, d / 2 - edge / 2, params.variant === 'pond' ? 0.06 : 0))
    g.add(box(edge, h, d - edge * 2, coping, -w / 2 + edge / 2, 0, 0, params.variant === 'pond' ? 0.06 : 0))
    g.add(box(edge, h, d - edge * 2, coping, w / 2 - edge / 2, 0, 0, params.variant === 'pond' ? 0.06 : 0))
    g.add(box(w - edge * 2, 0.02, d - edge * 2, mat(params.variant === 'pond' ? '#2f4a3a' : '#9fd3e6', 0.6), 0, 0, 0))
    g.add(box(w - edge * 2, 0.01, d - edge * 2, water, 0, h * 0.75, 0))

    if (params.variant === 'pond') {
        for (let i = 0; i < 4; i++) g.add(cyl(0.12, 0.12, 0.01, mat('#4f8a3d', 0.8), (i - 1.5) * w * 0.18, h * 0.76, (i % 2 - 0.5) * d * 0.3, 16))
    }

    return g
}

export const buildTank: Builder = params => {
    const { w, d, h } = params
    const g = group()

    switch (params.variant) {
        case 'overhead': {
            const steel = metalMat(slot(params, 'metal', '#8a8781'), 0.5)
            const tank = mat(slot(params, 'body', '#2f2d2a'), 0.55)
            const standH = h * 0.3
            for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.05, standH, 0.05, steel, sx * w * 0.38, 0, sz * d * 0.38))
            g.add(box(w * 0.85, 0.04, d * 0.85, steel, 0, standH, 0))
            g.add(cyl(w * 0.42, w * 0.45, h - standH - 0.1, tank, 0, standH + 0.04, 0, 28))
            g.add(cyl(w * 0.12, w * 0.12, 0.08, tank, 0, h - 0.08, 0, 20))
            return g
        }

        case 'borewell': {
            const metal = metalMat(slot(params, 'metal', '#6c7a80'), 0.4)
            g.add(box(w, 0.08, d, mat('#9a958c', 0.9), 0, 0, 0))
            g.add(cyl(0.08, 0.08, h, metal, 0, 0.08, 0, 16))
            g.add(box(0.04, 0.04, w * 0.7, metal, 0, h * 0.85, w * 0.2))
            return g
        }

        default: {
            const concrete = mat(slot(params, 'body', '#8c8a85'), 0.9)
            g.add(box(w, Math.max(0.03, h), d, concrete, 0, 0, 0))
            g.add(box(Math.min(0.6, w * 0.45), 0.02, Math.min(0.6, d * 0.45), mat('#4a4743', 0.7), params.variant === 'septic' ? -w * 0.22 : 0, Math.max(0.03, h), 0))
            if (params.variant === 'septic') g.add(box(Math.min(0.6, w * 0.3), 0.02, Math.min(0.6, d * 0.45), mat('#4a4743', 0.7), w * 0.25, Math.max(0.03, h), 0))
            return g
        }
    }
}

export const buildColumn: Builder = params => {
    const { w, d, h } = params
    const plaster = mat(slot(params, 'body', '#e7dfd0'), 0.85)
    const g = group()

    if (params.variant === 'round') {
        const r = Math.min(w, d) / 2
        g.add(cyl(r * 1.2, r * 1.25, 0.08, plaster, 0, 0, 0, 24))
        g.add(cyl(r, r, h - 0.16, plaster, 0, 0.08, 0, 24))
        g.add(cyl(r * 1.25, r * 1.2, 0.08, plaster, 0, h - 0.08, 0, 24))
        return g
    }

    g.add(box(w, h, d, plaster, 0, 0, 0))
    return g
}

export const buildStairs: Builder = params => {
    const { w, d, h } = params
    const tread = mat(slot(params, 'body', '#bdb5a6'), 0.7)
    const rail = metalMat(slot(params, 'metal', '#3a3835'), 0.45)
    const g = group()

    const flight = (length: number, width: number, rise: number, baseY: number, x: number, z: number, rotation: number, steps: number) => {
        const part = group()
        const run = length / steps
        const stepH = rise / steps

        for (let i = 0; i < steps; i++) {
            const y = baseY + stepH * i
            part.add(box(width, stepH, run + 0.02, tread, 0, y, length / 2 - run * (i + 0.5)))
            if (i > 0) part.add(box(width, y - baseY, run, mat(shade(slot(params, 'body', '#bdb5a6'), 0.12), 0.8), 0, baseY, length / 2 - run * (i + 0.5)))
        }

        for (let i = 0; i <= steps; i += 2) {
            const zz = length / 2 - run * i
            part.add(box(0.03, 0.9, 0.03, rail, width / 2 - 0.04, baseY + stepH * Math.min(i, steps), zz))
        }

        const railLength = Math.hypot(length, rise)
        const handrail = box(0.04, 0.04, railLength, rail, width / 2 - 0.04, 0, 0)
        handrail.rotation.x = Math.atan2(rise, length)
        handrail.position.set(width / 2 - 0.04, baseY + rise / 2 + 0.9, 0)
        part.add(handrail)

        part.rotation.y = rotation
        at(part, x, 0, z)
        g.add(part)
    }

    if (params.variant === 'l') {
        const width = Math.min(w, d) * 0.45
        const half = h / 2
        flight(d - width, width, half, 0, -w / 2 + width / 2, width / 2, 0, 8)
        g.add(box(width, 0.05, width, tread, -w / 2 + width / 2, half - 0.05, -d / 2 + width / 2))
        flight(w - width, width, half, half, width / 2, -d / 2 + width / 2, -Math.PI / 2, 8)
        return g
    }

    flight(d, w, h, 0, 0, 0, 0, Math.max(8, Math.round(h / 0.17)))

    return g
}
