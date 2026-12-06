import type { Builder, BuildParams } from '@/studio/three/builders/helpers'

import * as THREE from 'three'
import { shade, tint } from '@/studio/editor2d/symbols'
import {
    at,
    box,
    clampDim,
    cyl,
    group,
    legs,
    rotateY,
    slot,
    sphere
} from '@/studio/three/builders/helpers'
import {
    fabricMat,
    glassMat,
    mat,
    metalMat,
    mirrorMat
} from '@/studio/three/materials3d'

export const buildBed: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood'), 0.6)
    const linen = fabricMat(slot(params, 'fabric', '#efe9dd'))
    const throwMat = fabricMat(slot(params, 'accent', '#a8643f'))
    const g = group()
    const baseTop = 0.36
    const headH = clampDim(h, 0.6, 1.6)

    g.add(...legs(w, d, 0.1, 0.06, wood, 0.03))
    g.add(box(w, baseTop - 0.1, d - 0.04, wood, 0, 0.1, 0.02, 0.01))
    g.add(box(w - 0.06, 0.22, d - 0.14, linen, 0, baseTop, 0.04, 0.05))
    g.add(box(w + 0.02, headH, 0.08, params.variant === 'king' ? fabricMat(tint(slot(params, 'wood'), 0.35)) : wood, 0, 0.05, -d / 2 + 0.04, params.variant === 'king' ? 0.03 : 0.012))

    const pillows = w > 1.3 ? 2 : 1
    const pillowW = (w - 0.2) / pillows - 0.04

    for (let i = 0; i < pillows; i++) {
        const x = -w / 2 + 0.12 + pillowW / 2 + i * (pillowW + 0.04)
        const pillow = box(pillowW, 0.13, 0.36, mat('#fbf9f4', 0.95), x, baseTop + 0.2, -d / 2 + 0.32, 0.06)
        pillow.rotation.x = -0.18
        g.add(pillow)
    }

    g.add(box(w - 0.02, 0.06, d * 0.58, linen, 0, baseTop + 0.19, d * 0.19, 0.03))
    g.add(box(w + 0.01, 0.065, 0.42, throwMat, 0, baseTop + 0.2, d / 2 - 0.36, 0.025))

    return g
}

export const buildWardrobe: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood'), 0.55)
    const handle = metalMat(slot(params, 'metal', '#c9a76a'))
    const gap = mat(shade(slot(params, 'wood'), 0.55), 0.8)
    const g = group()
    const doors = Math.max(2, Math.round(w / 0.6))

    g.add(box(w - 0.02, 0.08, d - 0.04, gap, 0, 0, -0.01))
    g.add(box(w, h - 0.08, d, wood, 0, 0.08, 0, 0.008))
    g.add(box(w + 0.02, 0.03, d + 0.02, wood, 0, h - 0.03, 0))

    for (let i = 1; i < doors; i++) {
        g.add(box(0.006, h - 0.14, 0.004, gap, -w / 2 + (w / doors) * i, 0.11, d / 2 + 0.002))
    }

    for (let i = 0; i < doors; i++) {
        const x = -w / 2 + (w / doors) * (i + 0.5) + (i % 2 === 0 ? w / doors / 2 - 0.05 : -w / doors / 2 + 0.05)
        g.add(box(0.014, 0.32, 0.022, handle, x, h * 0.45, d / 2 + 0.012, 0.005))
    }

    return g
}

const sofaPart = (g: THREE.Group, params: BuildParams, width: number, depth: number, x: number, z: number, rotation: number, arms: { left: boolean, right: boolean }, seatsHint?: number) => {
    const fabric = fabricMat(slot(params, 'fabric', '#c7b49a'))
    const cushion = fabricMat(tint(slot(params, 'fabric', '#c7b49a'), 0.08))
    const wood = mat(slot(params, 'wood', '#4b3628'), 0.6)
    const part = group()
    const armW = Math.min(0.2, width * 0.12)
    const backD = Math.min(0.22, depth * 0.25)
    const seatH = 0.42
    const leftArm = arms.left ? armW : 0
    const rightArm = arms.right ? armW : 0
    const inner = width - leftArm - rightArm
    const seats = seatsHint ?? Math.max(1, Math.round(inner / 0.65))
    const seatW = inner / seats

    part.add(...legs(width, depth, 0.08, 0.04, wood, 0.05, true))
    part.add(box(width, 0.2, depth, fabric, 0, 0.08, 0, 0.03))

    for (let i = 0; i < seats; i++) {
        const sx = -width / 2 + leftArm + seatW * (i + 0.5)
        part.add(box(seatW - 0.015, 0.14, depth - backD - 0.04, cushion, sx, 0.28, backD / 2 + 0.01, 0.05))
        const back = box(seatW - 0.02, 0.4, backD, cushion, sx, seatH - 0.06, -depth / 2 + backD / 2 + 0.02, 0.06)
        back.rotation.x = -0.08
        part.add(back)
    }

    if (arms.left) part.add(box(armW, 0.62, depth, fabric, -width / 2 + armW / 2, 0.08, 0, 0.05))
    if (arms.right) part.add(box(armW, 0.62, depth, fabric, width / 2 - armW / 2, 0.08, 0, 0.05))

    rotateY(part, rotation)
    at(part, x, 0, z)
    g.add(part)
}

export const buildSofa: Builder = params => {
    const { w, d } = params
    const g = group()
    const accentColor = slot(params, 'accent', '#7c8f7a')

    if (params.variant === 'l') {
        const mainDepth = Math.min(d, 0.95)
        const chaiseW = Math.min(w * 0.38, 0.95)
        sofaPart(g, params, w - chaiseW, mainDepth, -chaiseW / 2, -d / 2 + mainDepth / 2, 0, { left: true, right: false })
        const fabric = fabricMat(slot(params, 'fabric', '#b9b0a2'))
        const cushion = fabricMat(tint(slot(params, 'fabric', '#b9b0a2'), 0.08))
        const cx = w / 2 - chaiseW / 2
        g.add(box(chaiseW, 0.2, d, fabric, cx, 0.08, 0, 0.03))
        g.add(box(chaiseW - 0.2, 0.14, d - 0.24, cushion, cx - 0.06, 0.28, 0.1, 0.05))
        g.add(box(chaiseW - 0.2, 0.4, 0.22, cushion, cx - 0.06, 0.36, -d / 2 + 0.13, 0.06))
        g.add(box(0.2, 0.62, d, fabric, w / 2 - 0.1, 0.08, 0, 0.05))
    }
    else if (params.variant === 'armchair') {
        sofaPart(g, params, w, d, 0, 0, 0, { left: true, right: true }, 1)
    }
    else {
        sofaPart(g, params, w, d, 0, 0, 0, { left: true, right: true })
    }

    const pillowMat = fabricMat(accentColor)
    if (params.variant !== 'armchair') {
        const p1 = box(0.42, 0.38, 0.12, pillowMat, -w / 2 + 0.42, 0.4, -d / 2 + 0.32, 0.05)
        p1.rotation.set(-0.2, 0.25, 0.05)
        g.add(p1)
        const p2 = box(0.42, 0.38, 0.12, pillowMat, (params.variant === 'l' ? 0 : w / 2) - 0.42, 0.4, -d / 2 + 0.32, 0.05)
        p2.rotation.set(-0.2, -0.25, -0.05)
        g.add(p2)
    }

    return g
}

export const buildTable: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood'), 0.5)
    const metal = metalMat(slot(params, 'metal', '#2f2d2a'), 0.45)
    const g = group()

    switch (params.variant) {
        case 'side': {
            const r = Math.min(w, d) / 2
            g.add(cyl(r, r, 0.03, wood, 0, h - 0.03, 0, 32))
            g.add(cyl(0.025, 0.025, h - 0.06, metal, 0, 0.03, 0, 12))
            g.add(cyl(r * 0.55, r * 0.6, 0.03, metal, 0, 0, 0, 24))
            return g
        }

        case 'coffee': {
            g.add(box(w, 0.04, d, wood, 0, h - 0.04, 0, 0.012))
            g.add(box(w - 0.12, 0.025, d - 0.12, wood, 0, 0.12, 0, 0.008))
            g.add(...legs(w, d, h - 0.04, 0.035, metal, 0.04))
            return g
        }

        case 'study':
        case 'desk': {
            const top = 0.035
            g.add(box(w, top, d, wood, 0, h - top, 0, 0.006))
            const drawerW = Math.min(0.42, w * 0.32)
            g.add(box(drawerW, h - top - 0.02, d - 0.06, wood, w / 2 - drawerW / 2 - 0.02, 0.02, 0))
            for (let i = 0; i < 3; i++) {
                const y = 0.06 + i * ((h - top - 0.1) / 3)
                g.add(box(drawerW - 0.04, 0.005, 0.004, mat(shade(slot(params, 'wood'), 0.5), 0.8), w / 2 - drawerW / 2 - 0.02, y + (h - top - 0.1) / 3 - 0.01, d / 2 - 0.028))
                g.add(box(0.1, 0.012, 0.015, metal, w / 2 - drawerW / 2 - 0.02, y + (h - top - 0.1) / 6, d / 2 - 0.02))
            }
            g.add(box(0.04, h - top, d - 0.06, metal, -w / 2 + 0.04, 0, 0))
            if (params.variant === 'desk') {
                g.add(box(w * 0.8, 0.3, 0.02, wood, -0.05, h - top - 0.32, -d / 2 + 0.06))
                g.add(box(0.5, 0.32, 0.02, mat('#1d1c1b', 0.3), -w * 0.12, h, -d / 2 + 0.15))
                g.add(box(0.05, 0.05, 0.12, metal, -w * 0.12, h, -d / 2 + 0.17))
            }
            return g
        }

        case 'dressing': {
            const top = 0.75
            g.add(box(w, top, d, wood, 0, 0, 0, 0.008))
            g.add(box(w - 0.06, 0.006, 0.004, mat(shade(slot(params, 'wood'), 0.5), 0.8), 0, top * 0.5, d / 2 + 0.001))
            const mirrorH = Math.max(0.4, h - top - 0.05)
            g.add(box(w * 0.7 + 0.04, mirrorH + 0.04, 0.03, wood, 0, top + 0.02, -d / 2 + 0.03, 0.008))
            g.add(box(w * 0.7, mirrorH, 0.005, mirrorMat(), 0, top + 0.04, -d / 2 + 0.047))
            g.add(box(0.12, 0.012, 0.015, metalMat(slot(params, 'metal', '#c9a76a')), 0, top * 0.25, d / 2 + 0.008))
            return g
        }

        case 'reception': {
            const fascia = mat(slot(params, 'accent', '#8a5f3c'), 0.5)
            g.add(box(w, 0.74, d, wood, 0, 0, 0, 0.01))
            g.add(box(w, Math.max(0.3, h - 0.74), 0.26, fascia, 0, 0.74, d / 2 - 0.13, 0.01))
            g.add(box(w + 0.04, 0.03, 0.34, wood, 0, h - 0.03, d / 2 - 0.15, 0.008))
            g.add(box(0.5, 0.3, 0.02, mat('#1d1c1b', 0.3), -w * 0.2, 0.74, -0.05))
            return g
        }

        default: {
            g.add(box(w, 0.04, d, wood, 0, h - 0.04, 0, 0.01))
            g.add(...legs(w, d, h - 0.04, 0.05, wood, 0.06))
            return g
        }
    }
}

const chairModel = (params: BuildParams, w: number, d: number, h: number, variant: string): THREE.Group => {
    const g = group()

    if (variant === 'office') {
        const fabric = fabricMat(slot(params, 'fabric', '#2f2d2a'))
        const metal = metalMat(slot(params, 'metal', '#8a8781'), 0.4)

        for (let i = 0; i < 5; i++) {
            const angle = (i / 5) * Math.PI * 2
            const leg = box(0.03, 0.03, w * 0.45, metal, Math.sin(angle) * w * 0.22, 0.04, Math.cos(angle) * w * 0.22)
            leg.rotation.y = angle
            g.add(leg)
            g.add(sphere(0.025, mat('#1d1c1b', 0.6), Math.sin(angle) * w * 0.42, 0.025, Math.cos(angle) * w * 0.42))
        }

        g.add(cyl(0.025, 0.025, 0.36, metal, 0, 0.07, 0, 12))
        g.add(box(w * 0.75, 0.08, d * 0.72, fabric, 0, 0.44, 0.03, 0.03))
        const back = box(w * 0.7, h - 0.62, 0.06, fabric, 0, 0.6, -d * 0.32, 0.03)
        back.rotation.x = -0.12
        g.add(back)
        g.add(box(0.04, 0.2, d * 0.45, metal, -w * 0.38, 0.5, 0.02))
        g.add(box(0.04, 0.2, d * 0.45, metal, w * 0.38, 0.5, 0.02))

        return g
    }

    const wood = mat(slot(params, 'wood', '#7a5537'), 0.55)
    const fabric = fabricMat(slot(params, 'fabric', '#d9cbb3'))
    const seatH = 0.45

    g.add(...legs(w, d, seatH - 0.05, 0.035, wood, 0.03))
    g.add(box(w, 0.07, d, fabric, 0, seatH - 0.07, 0, 0.025))
    g.add(box(0.035, h - seatH, 0.035, wood, -w / 2 + 0.03, seatH - 0.02, -d / 2 + 0.03))
    g.add(box(0.035, h - seatH, 0.035, wood, w / 2 - 0.03, seatH - 0.02, -d / 2 + 0.03))
    const back = box(w - 0.04, (h - seatH) * 0.55, 0.04, fabric, 0, seatH + (h - seatH) * 0.38, -d / 2 + 0.035, 0.015)
    back.rotation.x = -0.08
    g.add(back)

    return g
}

export const buildChair: Builder = params => chairModel(params, params.w, params.d, params.h, params.variant ?? 'dining')

export const buildDiningSet: Builder = params => {
    const { w, d, h } = params
    const seats = Number(params.variant ?? '4')
    const wood = mat(slot(params, 'wood'), 0.5)
    const g = group()
    const chairD = 0.48
    const tw = Math.max(0.8, w - (seats >= 6 ? chairD * 0.9 : 0.2))
    const td = Math.max(0.7, d - chairD * 1.6)

    g.add(box(tw, 0.045, td, wood, 0, h - 0.045, 0, 0.012))
    g.add(...legs(tw, td, h - 0.045, 0.06, wood, 0.08))

    const perSide = Math.floor(seats / 2)

    for (let i = 0; i < perSide; i++) {
        const x = -tw / 2 + (tw / perSide) * (i + 0.5)
        const front = chairModel(params, 0.44, chairD, 0.9, 'dining')
        at(front, x, 0, td / 2 + chairD * 0.3)
        front.rotation.y = Math.PI
        g.add(front)

        const backChair = chairModel(params, 0.44, chairD, 0.9, 'dining')
        at(backChair, x, 0, -td / 2 - chairD * 0.3)
        g.add(backChair)
    }

    if (seats % 2 === 1 || seats >= 8) {
        const end = chairModel(params, 0.44, chairD, 0.9, 'dining')
        at(end, -tw / 2 - chairD * 0.35, 0, 0)
        end.rotation.y = Math.PI / 2
        g.add(end)
    }

    return g
}

export const buildCabinet: Builder = params => {
    const { w, d, h } = params
    const woodColor = slot(params, 'wood', slot(params, 'metal', '#7d5a3d'))
    const wood = mat(woodColor, 0.55)
    const line = mat(shade(woodColor, 0.5), 0.8)
    const g = group()

    switch (params.variant) {
        case 'tv': {
            const consoleH = Math.min(0.48, h * 0.4)
            g.add(box(w, consoleH, d, wood, 0, 0.06, 0, 0.01))
            g.add(...legs(w, d, 0.06, 0.03, metalMat('#2f2d2a'), 0.06))
            const screenW = Math.min(w * 0.75, 1.65)
            const screenH = screenW * 0.5625
            const screen = slot(params, 'body', '#1d1c1b')
            g.add(box(screenW + 0.02, screenH + 0.02, 0.035, mat('#111111', 0.4), 0, Math.max(consoleH + 0.2, h - screenH - 0.02), -d / 2 + 0.05, 0.004))
            g.add(box(screenW, screenH, 0.004, mat(screen, 0.15, 0.2), 0, Math.max(consoleH + 0.2, h - screenH - 0.02) + 0.01, -d / 2 + 0.07))
            for (let i = 1; i < 4; i++) g.add(box(0.005, consoleH - 0.06, 0.004, line, -w / 2 + (w / 4) * i, 0.09, d / 2 + 0.001))
            return g
        }

        case 'bookshelf':
        case 'display':
        case 'pallet': {
            const isPallet = params.variant === 'pallet'
            const frame = isPallet ? metalMat(slot(params, 'metal', '#3b6ea5'), 0.5) : params.variant === 'display' ? metalMat(slot(params, 'metal', '#e7e4dd'), 0.5) : wood
            const shelves = isPallet ? 3 : Math.max(4, Math.round(h / 0.38))
            const t = isPallet ? 0.06 : 0.025
            g.add(box(t, h, d, frame, -w / 2 + t / 2, 0, 0))
            g.add(box(t, h, d, frame, w / 2 - t / 2, 0, 0))
            if (!isPallet) g.add(box(w, h, 0.012, frame, 0, 0, -d / 2 + 0.006))
            const rng = mulberry(Math.round(w * 1000 + h * 100))
            const productColor = slot(params, 'accent', '#7c6a8f')

            for (let s = 0; s <= shelves; s++) {
                const y = s === shelves ? h - t : (h / shelves) * s
                g.add(box(w, t, d, isPallet ? metalMat('#d9772b', 0.5) : frame, 0, y, 0))

                if (s === shelves) continue

                const shelfH = h / shelves - t - 0.02
                let x = -w / 2 + t + 0.01

                if (isPallet) {
                    g.add(box(w - 0.2, 0.12, d - 0.1, mat('#b08a5a', 0.85), 0, y + t, 0))
                    g.add(box(w - 0.3, shelfH * 0.6, d - 0.2, mat(productColor, 0.8), 0, y + t + 0.12, 0, 0.01))
                    continue
                }

                while (x < w / 2 - t - 0.05) {
                    const itemW = params.variant === 'display' ? 0.12 + rng() * 0.1 : 0.025 + rng() * 0.03
                    const itemH = shelfH * (0.55 + rng() * 0.4)
                    const color = rng() > 0.5 ? productColor : tint(productColor, rng() * 0.5)
                    g.add(box(itemW, itemH, d * 0.7, mat(rng() > 0.7 ? shade(color, 0.3) : color, 0.8), x + itemW / 2, y + t, 0.01))
                    x += itemW + (params.variant === 'display' ? 0.03 : 0.004)
                }
            }

            return g
        }

        case 'shoe': {
            g.add(box(w, h - 0.05, d, wood, 0, 0.05, 0, 0.006))
            g.add(...legs(w, d, 0.05, 0.03, metalMat(slot(params, 'metal', '#2f2d2a')), 0.04))
            for (let i = 0; i < Math.round(w / 0.03); i++) {
                const x = -w / 2 + 0.02 + i * 0.03
                if (x > w / 2 - 0.02) break
                g.add(box(0.008, h - 0.12, 0.004, line, x, 0.08, d / 2 + 0.001))
            }
            return g
        }

        case 'safe': {
            const steel = metalMat(slot(params, 'metal', '#55534f'), 0.45)
            const brass = metalMat(slot(params, 'accent', '#c9a76a'), 0.3)
            g.add(box(w, h, d, steel, 0, 0, 0, 0.015))
            g.add(box(w - 0.06, h - 0.06, 0.02, metalMat(shade(slot(params, 'metal', '#55534f'), 0.15), 0.4), 0, 0.03, d / 2, 0.01))
            const dial = cyl(0.055, 0.055, 0.025, brass, 0, h * 0.55, d / 2 + 0.02, 24)
            dial.rotation.x = Math.PI / 2
            dial.position.set(-w * 0.15, h * 0.58, d / 2 + 0.022)
            g.add(dial)
            g.add(box(0.02, 0.16, 0.03, brass, w * 0.25, h * 0.48, d / 2 + 0.02, 0.006))
            return g
        }

        default: {
            const doors = Math.max(1, Math.round(w / 0.5))
            g.add(box(w, h - 0.08, d, wood, 0, 0.08, 0, 0.01))
            g.add(...legs(w, d, 0.08, 0.035, metalMat('#2f2d2a'), 0.05))
            for (let i = 1; i < doors; i++) g.add(box(0.005, h - 0.14, 0.004, line, -w / 2 + (w / doors) * i, 0.11, d / 2 + 0.001))
            for (let i = 0; i < doors; i++) g.add(box(0.012, 0.012, 0.18, metalMat(slot(params, 'metal', '#c9a76a')), -w / 2 + (w / doors) * (i + 0.5), h - 0.12, d / 2 + 0.01))
            return g
        }
    }
}

const mulberry = (seed: number) => {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

const counterRun = (g: THREE.Group, params: BuildParams, length: number, depth: number, x: number, z: number, rotation: number, wallCabinets: boolean) => {
    const body = mat(slot(params, 'wood', '#ece6da'), 0.55)
    const top = mat(slot(params, 'body', '#2f2e2c'), 0.25)
    const handle = metalMat(slot(params, 'accent', '#c4b49a'), 0.35)
    const plinth = mat('#2a2826', 0.8)
    const run = group()
    const units = Math.max(1, Math.round(length / 0.6))

    run.add(box(length, 0.1, depth - 0.06, plinth, 0, 0, -0.03))
    run.add(box(length, 0.76, depth - 0.02, body, 0, 0.1, -0.01, 0.006))
    run.add(box(length + 0.01, 0.04, depth + 0.02, top, 0, 0.86, 0.01, 0.004))

    for (let i = 0; i < units; i++) {
        const ux = -length / 2 + (length / units) * (i + 0.5)
        run.add(box(length / units - 0.008, 0.005, 0.004, mat('#bdb5a6', 0.8), ux, 0.6, depth / 2 - 0.009))
        run.add(box(0.14, 0.012, 0.016, handle, ux, 0.78, depth / 2))
    }

    if (wallCabinets) {
        run.add(box(length, 0.7, 0.34, body, 0, 1.45, -depth / 2 + 0.17, 0.006))
        for (let i = 0; i < units; i++) {
            const ux = -length / 2 + (length / units) * (i + 0.5)
            run.add(box(0.012, 0.12, 0.016, handle, ux + length / units / 2 - 0.05, 1.5, -depth / 2 + 0.35))
        }
    }

    rotateY(run, rotation)
    at(run, x, 0, z)
    g.add(run)
}

export const buildCounter: Builder = params => {
    const { w, d, h } = params
    const g = group()

    if (params.variant === 'corner') {
        const depth = 0.6
        counterRun(g, params, w, depth, 0, -d / 2 + depth / 2, 0, true)
        counterRun(g, params, d - depth, depth, w / 2 - depth / 2, depth / 2, -Math.PI / 2, true)
        return g
    }

    if (params.variant === 'cash') {
        const wood = mat(slot(params, 'wood', '#7d5a3d'), 0.55)
        const top = mat(slot(params, 'body', '#2f2e2c'), 0.3)
        g.add(box(w, h - 0.04, d, wood, 0, 0, 0, 0.01))
        g.add(box(w + 0.04, 0.04, d + 0.04, top, 0, h - 0.04, 0, 0.006))
        g.add(box(0.36, 0.25, 0.02, mat('#1d1c1b', 0.3), w * 0.2, h, -0.05))
        g.add(box(0.4, 0.08, 0.35, mat('#3a3835', 0.5), -w * 0.2, h, 0))
        return g
    }

    counterRun(g, params, w, d, 0, 0, 0, params.variant !== 'sink' || w > 1.2)

    if (params.variant === 'sink') {
        const steel = metalMat(slot(params, 'metal', '#c9c7c2'), 0.25)
        const bowlW = Math.min(0.38, (w - 0.2) / 2)
        for (const sx of [-1, 1]) g.add(box(bowlW, 0.012, d * 0.62, mat('#7d7b77', 0.3, 0.6), sx * (bowlW / 2 + 0.03), 0.896, 0.01, 0.02))
        g.add(cyl(0.018, 0.018, 0.28, steel, 0, 0.9, -d / 2 + 0.08, 12))
        const spout = box(0.025, 0.025, 0.2, steel, 0, 1.15, -d / 2 + 0.17, 0.008)
        g.add(spout)
    }

    void h
    return g
}

export const buildAppliance: Builder = params => {
    const { w, d, h } = params
    const bodyColor = slot(params, 'body', '#2a2927')
    const body = mat(bodyColor, 0.35, 0.3)
    const steel = metalMat(slot(params, 'metal', '#b5b2ac'), 0.3)
    const g = group()

    switch (params.variant) {
        case 'hob': {
            g.add(box(w, h - 0.06, d, body, 0, 0, 0, 0.01))
            g.add(box(w, 0.03, d, mat('#151413', 0.15, 0.4), 0, h - 0.06, 0, 0.004))
            for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
                const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), steel)
                ring.rotation.x = Math.PI / 2
                ring.position.set(sx * w * 0.22, h - 0.025, sz * d * 0.2)
                g.add(ring)
            }
            g.add(box(w - 0.12, (h - 0.06) * 0.55, 0.01, glassMat('#222222', 0.85), 0, 0.12, d / 2 + 0.002, 0.01))
            g.add(box(w - 0.2, 0.025, 0.03, steel, 0, (h - 0.06) * 0.72, d / 2 + 0.02, 0.008))
            for (let i = 0; i < 5; i++) {
                const knob = cyl(0.018, 0.018, 0.025, steel, -w * 0.32 + i * w * 0.16, h - 0.14, d / 2 + 0.012, 16)
                knob.rotation.x = Math.PI / 2
                knob.position.z = d / 2 + 0.012
                g.add(knob)
            }
            return g
        }

        case 'fridge': {
            g.add(box(w, h, d, body, 0, 0, 0, 0.03))
            g.add(box(0.006, h - 0.1, 0.004, mat(shade(bodyColor, 0.4), 0.6), 0, 0.05, d / 2 + 0.001))
            g.add(box(0.02, h * 0.42, 0.035, steel, -0.05, h * 0.38, d / 2 + 0.018, 0.008))
            g.add(box(0.02, h * 0.42, 0.035, steel, 0.05, h * 0.38, d / 2 + 0.018, 0.008))
            return g
        }

        case 'washer': {
            g.add(box(w, h, d, body, 0, 0, 0, 0.025))
            const door = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, h) * 0.26, 0.022, 10, 32), steel)
            door.position.set(0, h * 0.45, d / 2 + 0.01)
            g.add(door)
            const glass = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, h) * 0.24, 32), glassMat('#5a6b73', 0.7))
            glass.position.set(0, h * 0.45, d / 2 + 0.012)
            g.add(glass)
            g.add(box(w - 0.06, 0.08, 0.01, mat('#d8d6d1', 0.5), 0, h - 0.12, d / 2 + 0.002))
            return g
        }

        case 'generator': {
            g.add(box(w, h * 0.12, d, mat('#3a3835', 0.7), 0, 0, 0))
            g.add(box(w * 0.95, h * 0.78, d * 0.92, body, 0, h * 0.12, 0, 0.03))
            for (let i = 0; i < 6; i++) g.add(box(w * 0.6, 0.012, 0.01, mat(shade(bodyColor, 0.4), 0.6), 0, h * 0.25 + i * 0.07, d * 0.46 + 0.006))
            g.add(cyl(0.05, 0.05, h * 0.35, steel, w * 0.35, h * 0.85, -d * 0.25, 16))
            g.add(box(0.3, 0.22, 0.02, mat('#1d1c1b', 0.4), -w * 0.3, h * 0.6, d * 0.46 + 0.01))
            return g
        }

        default: {
            g.add(box(w, h * 0.15, d, mat('#4a4743', 0.7), 0, 0, 0))
            g.add(box(w * 0.6, h * 0.65, d * 0.8, body, -w * 0.15, h * 0.15, 0, 0.03))
            const drum = cyl(d * 0.3, d * 0.3, w * 0.35, steel, 0, 0, 0, 24)
            drum.rotation.z = Math.PI / 2
            drum.position.set(w * 0.3, h * 0.5, 0)
            g.add(drum)
            g.add(box(0.35, 0.4, 0.06, mat('#1d1c1b', 0.4), -w * 0.42, h * 0.55, d * 0.42))
            return g
        }
    }
}

export const buildBath: Builder = params => {
    const { w, d, h } = params
    const ceramic = mat(slot(params, 'body', '#f5f4f0'), 0.18)
    const steel = metalMat(slot(params, 'metal', '#c9c7c2'), 0.25)
    const g = group()

    switch (params.variant) {
        case 'wc': {
            g.add(box(w * 0.9, 0.36, 0.18, ceramic, 0, 0.42, -d / 2 + 0.09, 0.03))
            const bowl = sphere(0.5, ceramic, 0, 0.3, 0.05, [w * 0.92, 0.42, d * 0.62], 24)
            g.add(bowl)
            g.add(box(w * 0.85, 0.03, d * 0.55, mat('#fbfbf8', 0.3), 0, 0.42, 0.06, 0.12))
            g.add(box(0.06, 0.012, 0.03, steel, 0, 0.78, -d / 2 + 0.09))
            return g
        }

        case 'basin': {
            const wood = mat('#8a6a4e', 0.6)
            g.add(box(w, 0.7, d, wood, 0, 0.1, 0, 0.01))
            g.add(box(w, 0.04, d, ceramic, 0, 0.8, 0, 0.01))
            g.add(sphere(0.5, mat('#e9e8e3', 0.2), 0, 0.84, 0.02, [w * 0.6, 0.12, d * 0.6], 24))
            g.add(cyl(0.014, 0.014, 0.18, steel, 0, 0.84, -d / 2 + 0.06, 12))
            g.add(box(w * 0.8, 0.7, 0.02, mat('#6b5a48', 0.6), 0, 1.2, -d / 2 + 0.01, 0.01))
            g.add(box(w * 0.74, 0.64, 0.005, mirrorMat(), 0, 1.23, -d / 2 + 0.023))
            return g
        }

        case 'shower': {
            g.add(box(w, 0.06, d, ceramic, 0, 0, 0, 0.01))
            g.add(box(0.01, h, d, glassMat('#d7e7ee', 0.25), w / 2 - 0.005, 0.06, 0))
            g.add(box(w * 0.6, h, 0.01, glassMat('#d7e7ee', 0.25), -w * 0.2, 0.06, d / 2 - 0.005))
            g.add(cyl(0.012, 0.012, h - 0.2, steel, -w / 2 + 0.06, 0.06, -d / 2 + 0.06, 10))
            g.add(cyl(0.1, 0.1, 0.02, steel, -w / 2 + 0.16, h - 0.16, -d / 2 + 0.16, 24))
            return g
        }

        default: {
            g.add(box(w, h, d, ceramic, 0, 0, 0, 0.12))
            g.add(box(w - 0.14, 0.02, d - 0.14, mat('#9fc4d6', 0.1, 0.1, { transparent: true, opacity: 0.85 }), 0, h - 0.12, 0, 0.08))
            g.add(cyl(0.015, 0.015, 0.25, steel, w / 2 - 0.12, h, 0, 12))
            return g
        }
    }
}

export const buildWorkstation: Builder = params => {
    const { w, d } = params
    const wood = mat(slot(params, 'wood', '#d9cbb3'), 0.5)
    const panel = fabricMat(slot(params, 'fabric', '#5f6f7a'))
    const metal = metalMat('#3a3835', 0.4)
    const g = group()
    const deskW = w / 2
    const deskD = d / 2 - 0.15

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const cx = sx * deskW / 2
            const cz = sz * (deskD / 2 + 0.15)
            g.add(box(deskW - 0.04, 0.03, deskD, wood, cx, 0.72, cz, 0.006))
            g.add(box(0.03, 0.72, deskD - 0.1, metal, cx - sx * (deskW / 2 - 0.06), 0, cz))
            g.add(box(0.5, 0.3, 0.02, mat('#1d1c1b', 0.3), cx, 0.78, cz - sz * deskD * 0.3))
            const chair = chairModel(params, 0.6, 0.6, 1.1, 'office')
            at(chair, cx, 0, cz + sz * (deskD / 2 + 0.25))
            chair.rotation.y = sz > 0 ? Math.PI : 0
            g.add(chair)
        }
    }

    g.add(box(w - 0.04, 0.45, 0.04, panel, 0, 0.75, 0, 0.01))
    g.add(box(0.04, 0.45, d * 0.75, panel, 0, 0.75, 0, 0.01))

    return g
}

export const buildBench: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood', '#8a5f3c'), 0.6)
    const metal = metalMat(slot(params, 'metal', '#2f2d2a'), 0.45)
    const g = group()

    for (let i = 0; i < 4; i++) g.add(box(w, 0.03, d * 0.18, wood, 0, 0.42, -d / 2 + 0.06 + i * (d * 0.2), 0.006))
    for (let i = 0; i < 3; i++) {
        const back = box(w, 0.06, 0.025, wood, 0, 0.55 + i * 0.11, -d / 2 + 0.04, 0.006)
        back.rotation.x = -0.12
        g.add(back)
    }
    for (const sx of [-1, 1]) {
        g.add(box(0.05, 0.42, d - 0.06, metal, sx * (w / 2 - 0.08), 0, 0))
        g.add(box(0.05, h - 0.42, 0.05, metal, sx * (w / 2 - 0.08), 0.42, -d / 2 + 0.04))
        g.add(box(0.05, 0.05, d * 0.7, metal, sx * (w / 2 - 0.08), 0.62, -0.05))
    }

    return g
}

export const buildCar: Builder = params => {
    const { w, d, h } = params
    const paint = mat(slot(params, 'body', '#8b2e2a'), 0.25, 0.4)
    const glass = mat('#1f2a30', 0.1, 0.5)
    const rubber = mat('#1a1918', 0.85)
    const g = group()

    g.add(box(w, h * 0.42, d, paint, 0, 0.18, 0, 0.12))
    g.add(box(w * 0.86, h * 0.36, d * 0.52, paint, 0, 0.18 + h * 0.42 - 0.04, -d * 0.04, 0.14))
    g.add(box(w * 0.88, h * 0.26, d * 0.44, glass, 0, 0.18 + h * 0.44, -d * 0.04, 0.1))

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const wheel = cyl(0.31, 0.31, 0.2, rubber, 0, 0, 0, 24)
            wheel.rotation.z = Math.PI / 2
            wheel.position.set(sx * (w / 2 - 0.08), 0.31, sz * d * 0.32)
            g.add(wheel)
        }
    }

    g.add(box(w * 0.2, 0.08, 0.02, glowMatLight(), -w * 0.3, 0.42, d / 2))
    g.add(box(w * 0.2, 0.08, 0.02, glowMatLight(), w * 0.3, 0.42, d / 2))

    return g
}

const glowMatLight = () => mat('#fff6d8', 0.4, 0, { emissive: '#fff1c4', emissiveIntensity: 0.8 })

export const buildMandir: Builder = params => {
    const { w, d, h } = params
    const wood = mat(slot(params, 'wood', '#8a5a2b'), 0.55)
    const gold = metalMat(slot(params, 'accent', '#c9a050'), 0.3)
    const g = group()
    const baseH = h * 0.38
    const shrineH = h * 0.38

    g.add(box(w, baseH, d, wood, 0, 0, 0, 0.01))
    for (let i = 1; i < 3; i++) g.add(box(w - 0.06, 0.006, 0.004, mat(shade(slot(params, 'wood', '#8a5a2b'), 0.5), 0.8), 0, (baseH / 3) * i, d / 2 + 0.001))
    g.add(box(w + 0.04, 0.04, d + 0.04, wood, 0, baseH, 0, 0.006))
    g.add(box(w * 0.9, shrineH, 0.03, wood, 0, baseH + 0.04, -d / 2 + 0.03))

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) g.add(cyl(0.025, 0.03, shrineH, gold, sx * (w / 2 - 0.06), baseH + 0.04, sz * (d / 2 - 0.06), 12))
    }

    g.add(box(w + 0.02, 0.05, d + 0.02, wood, 0, baseH + 0.04 + shrineH, 0, 0.008))

    const tiers = 4
    for (let i = 0; i < tiers; i++) {
        const s = 1 - i * 0.2
        g.add(box(w * 0.85 * s, (h - baseH - shrineH - 0.1) / tiers, d * 0.85 * s, i % 2 === 0 ? wood : gold, 0, baseH + 0.09 + shrineH + i * ((h - baseH - shrineH - 0.1) / tiers), 0, 0.01))
    }

    g.add(cyl(0.01, 0.04, 0.12, gold, 0, h - 0.12, 0, 12))
    g.add(sphere(0.06, gold, 0, baseH + 0.04 + 0.12, -0.02, [1, 1.3, 1]))
    g.add(cyl(0.04, 0.03, 0.03, gold, w * 0.25, baseH + 0.04, d * 0.15, 16))
    g.add(sphere(0.012, mat('#ffcf6b', 0.4, 0, { emissive: '#ffb347', emissiveIntensity: 2 }), w * 0.25, baseH + 0.09, d * 0.15, [1, 1.8, 1]))

    return g
}
