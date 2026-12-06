import type { MaterialPreset, TextureKind } from '@/studio/model/materials'

import * as THREE from 'three'
import { shade, tint } from '@/studio/editor2d/symbols'

/*
 * Procedural, original textures drawn on canvas at runtime, so the studio needs no
 * third-party texture packs. Every texture tiles seamlessly and is sized in metres
 * through the preset's tile length.
 */

const cache = new Map<string, THREE.Texture>()

export const mulberry32 = (seed: number) => {
    let a = seed >>> 0
    return () => {
        a |= 0
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

const hashString = (value: string): number => {
    let hash = 2166136261
    for (let i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

const jitter = (hex: string, rng: () => number, amount: number): string => {
    const delta = (rng() - 0.5) * 2 * amount
    return delta >= 0 ? tint(hex, delta) : shade(hex, -delta)
}

type Ctx = CanvasRenderingContext2D

const roundedRect = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2))
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + w - radius, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
    ctx.lineTo(x + w, y + h - radius)
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
    ctx.lineTo(x + radius, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
    ctx.lineTo(x, y + radius)
    ctx.quadraticCurveTo(x, y, x + radius, y)
    ctx.closePath()
    ctx.fill()
}

const wrapDraw = (size: number, draw: (dx: number, dy: number) => void) => {
    for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) draw(dx, dy)
    }
}

const noise = (ctx: Ctx, size: number, rng: () => number, color: string, count: number, maxRadius: number, alpha: number) => {
    ctx.fillStyle = color
    for (let i = 0; i < count; i++) {
        const x = rng() * size
        const y = rng() * size
        const r = rng() * maxRadius + 0.3
        ctx.globalAlpha = alpha * (0.3 + rng() * 0.7)
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
    }
    ctx.globalAlpha = 1
}

const drawPlanks = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    const rows = 8
    const h = size / rows

    for (let r = 0; r < rows; r++) {
        let x = -rng() * size * 0.5
        while (x < size) {
            const length = size * (0.35 + rng() * 0.45)
            const color = jitter(base, rng, 0.1)
            ctx.fillStyle = color
            const segments: Array<[number, number]> = [[x, length]]
            if (x + length > size) segments.push([x - size, length])
            if (x < 0) segments.push([x + size, length])

            for (const [sx, sl] of segments) {
                ctx.fillRect(sx, r * h, sl, h)
                ctx.strokeStyle = accent
                ctx.globalAlpha = 0.18
                ctx.lineWidth = 1
                for (let g = 0; g < 5; g++) {
                    const gy = r * h + h * (0.15 + rng() * 0.7)
                    ctx.beginPath()
                    ctx.moveTo(sx, gy)
                    for (let t = 0; t <= 1.0001; t += 0.1) {
                        ctx.lineTo(sx + sl * t, gy + Math.sin(t * Math.PI * (2 + rng() * 2)) * h * 0.06)
                    }
                    ctx.stroke()
                }
                ctx.globalAlpha = 0.55
                ctx.strokeStyle = shade(base, 0.45)
                ctx.lineWidth = 1.5
                ctx.beginPath()
                ctx.moveTo(sx + sl, r * h)
                ctx.lineTo(sx + sl, r * h + h)
                ctx.stroke()
                ctx.globalAlpha = 1
            }

            x += length
        }

        ctx.fillStyle = shade(base, 0.5)
        ctx.globalAlpha = 0.6
        ctx.fillRect(0, r * h, size, 1.5)
        ctx.globalAlpha = 1
    }
}

const drawHerringbone = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    const unit = size / 8
    const plankW = unit
    const plankL = unit * 3

    for (let row = -2; row < 12; row++) {
        for (let col = -2; col < 12; col++) {
            const x = col * unit * 2
            const y = row * unit * 2 + (col % 2) * unit
            const vertical = (row + col) % 2 === 0
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(vertical ? Math.PI / 4 : -Math.PI / 4)
            ctx.fillStyle = jitter(base, rng, 0.12)
            ctx.fillRect(0, 0, plankL, plankW)
            ctx.strokeStyle = shade(base, 0.45)
            ctx.globalAlpha = 0.6
            ctx.lineWidth = 1.2
            ctx.strokeRect(0, 0, plankL, plankW)
            ctx.globalAlpha = 0.15
            ctx.strokeStyle = accent
            for (let g = 0; g < 3; g++) {
                const gy = plankW * (0.2 + g * 0.3)
                ctx.beginPath()
                ctx.moveTo(0, gy)
                ctx.lineTo(plankL, gy + (rng() - 0.5) * 2)
                ctx.stroke()
            }
            ctx.globalAlpha = 1
            ctx.restore()
        }
    }
}

const drawTiles = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number, count = 2) => {
    const tile = size / count
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            ctx.fillStyle = jitter(base, rng, 0.04)
            ctx.fillRect(i * tile, j * tile, tile, tile)
        }
    }
    noise(ctx, size, rng, shade(base, 0.25), 900, 1.2, 0.18)
    noise(ctx, size, rng, tint(base, 0.4), 500, 1.2, 0.2)
    ctx.fillStyle = accent
    for (let i = 0; i <= count; i++) {
        ctx.fillRect(i * tile - 1.5, 0, 3, size)
        ctx.fillRect(0, i * tile - 1.5, size, 3)
    }
}

const drawChecker = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    const count = 4
    const tile = size / count
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            ctx.fillStyle = jitter((i + j) % 2 === 0 ? base : accent, rng, 0.03)
            ctx.fillRect(i * tile, j * tile, tile, tile)
        }
    }
    ctx.fillStyle = '#9b958a'
    for (let i = 0; i <= count; i++) {
        ctx.fillRect(i * tile - 1, 0, 2, size)
        ctx.fillRect(0, i * tile - 1, size, 2)
    }
}

const drawMarble = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    noise(ctx, size, rng, tint(base, 0.5), 400, 18, 0.06)

    const veins = 7
    for (let v = 0; v < veins; v++) {
        const points: Array<[number, number]> = []
        let x = rng() * size
        let y = rng() * size
        let angle = rng() * Math.PI * 2
        for (let s = 0; s < 60; s++) {
            points.push([x, y])
            angle += (rng() - 0.5) * 0.6
            x += Math.cos(angle) * size * 0.02
            y += Math.sin(angle) * size * 0.02
        }

        const width = rng() * 2.2 + 0.6
        wrapDraw(size, (dx, dy) => {
            ctx.strokeStyle = accent
            ctx.globalAlpha = 0.18 + rng() * 0.25
            ctx.lineWidth = width
            ctx.beginPath()
            points.forEach(([px, py], index) => {
                if (index === 0) ctx.moveTo(px + dx, py + dy)
                else ctx.lineTo(px + dx, py + dy)
            })
            ctx.stroke()
            ctx.globalAlpha = 0.06
            ctx.lineWidth = width * 6
            ctx.stroke()
        })
    }
    ctx.globalAlpha = 1
}

const drawGranite = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    noise(ctx, size, rng, accent, 5000, 1.8, 0.55)
    noise(ctx, size, rng, '#f3efe8', 2500, 1.4, 0.5)
    noise(ctx, size, rng, '#111111', 2500, 1.4, 0.4)
}

const drawConcrete = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    noise(ctx, size, rng, accent, 260, 30, 0.05)
    noise(ctx, size, rng, tint(base, 0.4), 260, 30, 0.05)
    noise(ctx, size, rng, shade(base, 0.3), 6000, 0.9, 0.35)
    for (let i = 0; i < 18; i++) {
        const x = rng() * size
        const y = rng() * size
        ctx.fillStyle = shade(base, 0.25)
        ctx.globalAlpha = 0.25
        ctx.beginPath()
        ctx.arc(x, y, rng() * 2 + 1, 0, Math.PI * 2)
        ctx.fill()
    }
    ctx.globalAlpha = 1
}

const drawBrick = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, size, size)
    const rows = 8
    const h = size / rows
    const w = size / 4
    const mortar = 4
    for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (w / 2)
        for (let c = -1; c < 5; c++) {
            ctx.fillStyle = jitter(base, rng, 0.14)
            ctx.fillRect(c * w + offset + mortar / 2, r * h + mortar / 2, w - mortar, h - mortar)
        }
    }
    noise(ctx, size, rng, shade(base, 0.4), 2000, 1.1, 0.35)
}

const drawDamask = (ctx: Ctx, size: number, base: string, accent: string) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    const cells = 2
    const cell = size / cells
    ctx.fillStyle = accent
    for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
            for (const [ox, oy] of [[0, 0], [cell / 2, cell / 2]]) {
                const cx = i * cell + ox + cell / 4
                const cy = j * cell + oy + cell / 4
                ctx.globalAlpha = 0.45
                ctx.beginPath()
                ctx.moveTo(cx, cy - cell * 0.22)
                ctx.bezierCurveTo(cx + cell * 0.18, cy - cell * 0.12, cx + cell * 0.12, cy + cell * 0.1, cx, cy + cell * 0.22)
                ctx.bezierCurveTo(cx - cell * 0.12, cy + cell * 0.1, cx - cell * 0.18, cy - cell * 0.12, cx, cy - cell * 0.22)
                ctx.fill()
                ctx.globalAlpha = 0.3
                ctx.beginPath()
                ctx.arc(cx, cy, cell * 0.05, 0, Math.PI * 2)
                ctx.fill()
            }
        }
    }
    ctx.globalAlpha = 1
}

const drawStripes = (ctx: Ctx, size: number, base: string, accent: string) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    const stripes = 12
    for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = accent
        ctx.globalAlpha = i % 3 === 0 ? 0.55 : 0.18
        ctx.fillRect((i * size) / stripes, 0, i % 3 === 0 ? 6 : 2, size)
    }
    ctx.globalAlpha = 1
}

const drawBotanical = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 26; i++) {
        const x = rng() * size
        const y = rng() * size
        const angle = rng() * Math.PI * 2
        const length = size * (0.06 + rng() * 0.06)
        wrapDraw(size, (dx, dy) => {
            ctx.save()
            ctx.translate(x + dx, y + dy)
            ctx.rotate(angle)
            ctx.fillStyle = jitter(accent, rng, 0.15)
            ctx.globalAlpha = 0.75
            ctx.beginPath()
            ctx.ellipse(0, 0, length, length * 0.38, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = tint(accent, 0.5)
            ctx.globalAlpha = 0.5
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(-length, 0)
            ctx.lineTo(length, 0)
            ctx.stroke()
            ctx.restore()
        })
    }
    ctx.globalAlpha = 1
}

const drawGrass = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 9000; i++) {
        const x = rng() * size
        const y = rng() * size
        ctx.strokeStyle = rng() > 0.5 ? accent : tint(base, 0.25)
        ctx.globalAlpha = 0.35 + rng() * 0.4
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + (rng() - 0.5) * 3, y - 2 - rng() * 4)
        ctx.stroke()
    }
    ctx.globalAlpha = 1
}

const drawPaving = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, size, size)
    const rows = 4
    const h = size / rows
    for (let r = 0; r < rows; r++) {
        let x = (r % 2) * h * 0.5
        while (x < size + h) {
            const w = h * (0.9 + rng() * 0.8)
            ctx.fillStyle = jitter(base, rng, 0.12)
            roundedRect(ctx, x + 3 - size * (x > size ? 1 : 0), r * h + 3, w - 6, h - 6, 8)
            if (x + w > size) roundedRect(ctx, x + 3 - size, r * h + 3, w - 6, h - 6, 8)
            x += w
        }
    }
    noise(ctx, size, rng, shade(base, 0.3), 2500, 1, 0.3)
}

const drawEncaustic = (ctx: Ctx, size: number, base: string, accent: string) => {
    const count = 2
    const tile = size / count
    for (let i = 0; i < count; i++) {
        for (let j = 0; j < count; j++) {
            const x = i * tile
            const y = j * tile
            ctx.fillStyle = base
            ctx.fillRect(x, y, tile, tile)
            ctx.fillStyle = accent
            const cx = x + tile / 2
            const cy = y + tile / 2
            for (let p = 0; p < 8; p++) {
                ctx.save()
                ctx.translate(cx, cy)
                ctx.rotate((p * Math.PI) / 4)
                ctx.beginPath()
                ctx.ellipse(0, -tile * 0.22, tile * 0.07, tile * 0.18, 0, 0, Math.PI * 2)
                ctx.fill()
                ctx.restore()
            }
            ctx.beginPath()
            ctx.arc(cx, cy, tile * 0.08, 0, Math.PI * 2)
            ctx.fill()
            for (const [qx, qy] of [[x, y], [x + tile, y], [x, y + tile], [x + tile, y + tile]]) {
                ctx.beginPath()
                ctx.arc(qx, qy, tile * 0.16, 0, Math.PI * 2)
                ctx.fill()
            }
            ctx.strokeStyle = tint(accent, 0.6)
            ctx.lineWidth = 2
            ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2)
        }
    }
}

const drawCladding = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, size, size)
    const rows = 6
    const h = size / rows
    for (let r = 0; r < rows; r++) {
        let x = -rng() * h
        while (x < size) {
            const w = h * (1 + rng() * 1.6)
            ctx.fillStyle = jitter(base, rng, 0.18)
            ctx.fillRect(x + 2, r * h + 2, w - 4, h - 4)
            if (x + w > size) ctx.fillRect(x + 2 - size, r * h + 2, w - 4, h - 4)
            x += w
        }
    }
    noise(ctx, size, rng, shade(base, 0.35), 2600, 1.1, 0.3)
}

const drawSoil = (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, size, size)
    noise(ctx, size, rng, accent, 4000, 1.6, 0.45)
    noise(ctx, size, rng, tint(base, 0.3), 2500, 1.2, 0.35)
}

const DRAWERS: Record<Exclude<TextureKind, 'none'>, (ctx: Ctx, size: number, base: string, accent: string, rng: () => number) => void> = {
    planks: drawPlanks,
    herringbone: drawHerringbone,
    tiles: (ctx, size, base, accent, rng) => drawTiles(ctx, size, base, accent, rng, 2),
    checker: drawChecker,
    marble: drawMarble,
    granite: drawGranite,
    concrete: drawConcrete,
    brick: drawBrick,
    damask: (ctx, size, base, accent) => drawDamask(ctx, size, base, accent),
    stripes: (ctx, size, base, accent) => drawStripes(ctx, size, base, accent),
    botanical: drawBotanical,
    grass: drawGrass,
    paving: drawPaving,
    encaustic: (ctx, size, base, accent) => drawEncaustic(ctx, size, base, accent),
    cladding: drawCladding,
    soil: drawSoil
}

const makeCanvas = (size: number): { canvas: HTMLCanvasElement, ctx: Ctx } | null => {
    if (typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    return { canvas, ctx }
}

const finishTexture = (texture: THREE.Texture, repeat = 1): THREE.Texture => {
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.repeat.set(repeat, repeat)
    texture.needsUpdate = true
    return texture
}

/** Returns a seamless texture for a material preset, tinted with an optional colour override. */
export const getPresetTexture = (preset: MaterialPreset, color?: string): THREE.Texture | null => {
    if (preset.texture === 'none') return null

    const base = color ?? preset.color
    const accent = preset.accent ?? shade(base, 0.25)
    const key = `${preset.id}|${base}|${accent}`
    const cached = cache.get(key)
    if (cached) return cached

    const surface = makeCanvas(512)
    if (!surface) return null

    const rng = mulberry32(hashString(preset.id))
    DRAWERS[preset.texture](surface.ctx, 512, base, accent, rng)

    const texture = finishTexture(new THREE.CanvasTexture(surface.canvas), 1 / preset.tile)
    cache.set(key, texture)

    return texture
}

const PHOTO_ART = new Set(['seven-horses', 'ganesh', 'spiritual', 'mountain', 'waterfall', 'sunrise', 'nature', 'abstract'])

const drawArtFallback = (ctx: Ctx, size: number, variant: string) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size)

    if (variant === 'sunrise') {
        gradient.addColorStop(0, '#f3c27a')
        gradient.addColorStop(0.55, '#f7e2b5')
        gradient.addColorStop(1, '#6e8a5a')
    }
    else if (variant === 'waterfall' || variant === 'nature') {
        gradient.addColorStop(0, '#bcd5de')
        gradient.addColorStop(1, '#3f6b4a')
    }
    else if (variant === 'mountain') {
        gradient.addColorStop(0, '#dce6ee')
        gradient.addColorStop(1, '#8a9bad')
    }
    else {
        gradient.addColorStop(0, '#e8d6b8')
        gradient.addColorStop(1, '#9a6b3f')
    }

    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, size, size)

    ctx.fillStyle = 'rgba(60, 50, 40, 0.35)'
    ctx.beginPath()
    ctx.moveTo(0, size * 0.75)
    for (let x = 0; x <= size; x += size / 8) ctx.lineTo(x, size * (0.55 + Math.sin(x / 40) * 0.08))
    ctx.lineTo(size, size)
    ctx.lineTo(0, size)
    ctx.fill()

    if (variant === 'sunrise') {
        ctx.fillStyle = '#f08a3c'
        ctx.beginPath()
        ctx.arc(size / 2, size * 0.55, size * 0.12, 0, Math.PI * 2)
        ctx.fill()
    }
}

/** Painting artwork: a bundled image where one exists, otherwise a drawn fallback. */
export const getArtTexture = (variant: string): THREE.Texture | null => {
    const key = `art|${variant}`
    const cached = cache.get(key)
    if (cached) return cached

    if (typeof window === 'undefined') return null

    let texture: THREE.Texture

    if (PHOTO_ART.has(variant)) {
        const loader = new THREE.TextureLoader()
        texture = loader.load(`/textures/art-${variant}.jpg`, undefined, undefined, () => {
            const surface = makeCanvas(512)
            if (!surface) return
            drawArtFallback(surface.ctx, 512, variant)
            texture.image = surface.canvas
            texture.needsUpdate = true
        })
    }
    else {
        const surface = makeCanvas(512)
        if (!surface) return null
        drawArtFallback(surface.ctx, 512, variant)
        texture = new THREE.CanvasTexture(surface.canvas)
    }

    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    cache.set(key, texture)

    return texture
}

const KUBERA_SQUARE = [
    [27, 20, 25],
    [22, 24, 26],
    [23, 28, 21]
]

const drawSwastika = (ctx: Ctx, size: number, color: string) => {
    ctx.fillStyle = '#f6ecd6'
    ctx.fillRect(0, 0, size, size)
    const c = size / 2
    const arm = size * 0.3
    const w = size * 0.075
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.lineCap = 'square'
    ctx.beginPath()
    ctx.moveTo(c, c - arm)
    ctx.lineTo(c, c + arm)
    ctx.moveTo(c - arm, c)
    ctx.lineTo(c + arm, c)
    ctx.moveTo(c, c - arm)
    ctx.lineTo(c + arm, c - arm)
    ctx.moveTo(c + arm, c)
    ctx.lineTo(c + arm, c + arm)
    ctx.moveTo(c, c + arm)
    ctx.lineTo(c - arm, c + arm)
    ctx.moveTo(c - arm, c)
    ctx.lineTo(c - arm, c - arm)
    ctx.stroke()
    ctx.fillStyle = color
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath()
        ctx.arc(c + dx * arm * 0.5, c + dy * arm * 0.5, w * 0.55, 0, Math.PI * 2)
        ctx.fill()
    }
}

const drawKubera = (ctx: Ctx, size: number, color: string) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.7)
    g.addColorStop(0, tint(color, 0.35))
    g.addColorStop(1, shade(color, 0.25))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    const ink = shade(color, 0.7)
    ctx.strokeStyle = ink
    ctx.lineWidth = 6
    ctx.strokeRect(size * 0.06, size * 0.06, size * 0.88, size * 0.88)
    ctx.lineWidth = 2
    ctx.strokeRect(size * 0.12, size * 0.12, size * 0.76, size * 0.76)
    const start = size * 0.2
    const cell = (size * 0.6) / 3
    ctx.lineWidth = 3
    for (let i = 0; i <= 3; i++) {
        ctx.beginPath()
        ctx.moveTo(start + i * cell, start)
        ctx.lineTo(start + i * cell, start + cell * 3)
        ctx.moveTo(start, start + i * cell)
        ctx.lineTo(start + cell * 3, start + i * cell)
        ctx.stroke()
    }
    ctx.fillStyle = ink
    ctx.font = `600 ${Math.round(cell * 0.42)}px Georgia, serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    KUBERA_SQUARE.forEach((row, r) => row.forEach((value, c) => ctx.fillText(String(value), start + c * cell + cell / 2, start + r * cell + cell / 2)))
}

const drawOm = (ctx: Ctx, size: number, color: string) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.6)
    g.addColorStop(0, '#5a2c16')
    g.addColorStop(1, '#2d150b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    ctx.strokeStyle = color
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size * 0.43, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 2
    for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        ctx.beginPath()
        ctx.arc(size / 2 + Math.cos(a) * size * 0.43, size / 2 + Math.sin(a) * size * 0.43, size * 0.035, 0, Math.PI * 2)
        ctx.stroke()
    }
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `${Math.round(size * 0.48)}px "Noto Sans Devanagari", "Nirmala UI", "Mangal", "Kohinoor Devanagari", "Devanagari Sangam MN", "Devanagari MT", sans-serif`
    ctx.fillText('ॐ', size / 2, size * 0.53)
}

const drawShreeYantra = (ctx: Ctx, size: number, color: string) => {
    ctx.fillStyle = '#f3e2b9'
    ctx.fillRect(0, 0, size, size)
    const ink = shade(color, 0.55)
    const c = size / 2
    ctx.strokeStyle = ink
    ctx.lineWidth = 3
    const outer = size * 0.46
    const gate = size * 0.1
    ctx.beginPath()
    ctx.rect(c - outer, c - outer, outer * 2, outer * 2)
    ctx.stroke()
    ctx.fillStyle = '#f3e2b9'
    ctx.fillRect(c - gate / 2, c - outer - 4, gate, 8)
    ctx.fillRect(c - gate / 2, c + outer - 4, gate, 8)
    ctx.fillRect(c - outer - 4, c - gate / 2, 8, gate)
    ctx.fillRect(c + outer - 4, c - gate / 2, 8, gate)
    for (const r of [0.4, 0.37, 0.34]) {
        ctx.beginPath()
        ctx.arc(c, c, size * r, 0, Math.PI * 2)
        ctx.stroke()
    }
    const petals = (count: number, radius: number, length: number) => {
        for (let i = 0; i < count; i++) {
            const a = (i * Math.PI * 2) / count
            ctx.save()
            ctx.translate(c + Math.cos(a) * radius, c + Math.sin(a) * radius)
            ctx.rotate(a + Math.PI / 2)
            ctx.beginPath()
            ctx.ellipse(0, 0, length * 0.32, length, 0, 0, Math.PI * 2)
            ctx.stroke()
            ctx.restore()
        }
    }
    petals(16, size * 0.3, size * 0.035)
    petals(8, size * 0.24, size * 0.045)
    ctx.fillStyle = tint(color, 0.15)
    ctx.globalAlpha = 0.85
    const triangle = (up: boolean, scale: number, offset: number) => {
        const s = size * scale
        const y = c + offset * size
        ctx.beginPath()
        if (up) {
            ctx.moveTo(c, y - s * 0.62)
            ctx.lineTo(c + s * 0.6, y + s * 0.38)
            ctx.lineTo(c - s * 0.6, y + s * 0.38)
        }
        else {
            ctx.moveTo(c, y + s * 0.62)
            ctx.lineTo(c + s * 0.6, y - s * 0.38)
            ctx.lineTo(c - s * 0.6, y - s * 0.38)
        }
        ctx.closePath()
        ctx.stroke()
    }
    triangle(true, 0.36, 0.01)
    triangle(true, 0.3, -0.03)
    triangle(true, 0.22, 0.02)
    triangle(true, 0.14, -0.01)
    triangle(false, 0.38, -0.01)
    triangle(false, 0.31, 0.03)
    triangle(false, 0.24, -0.02)
    triangle(false, 0.17, 0.02)
    triangle(false, 0.1, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#b3261e'
    ctx.beginPath()
    ctx.arc(c, c, size * 0.012, 0, Math.PI * 2)
    ctx.fill()
}

const MANDALA_LABELS = [
    ['Roga', 'Naga', 'Mukhya', 'Bhallata', 'Soma', 'Bhujaga', 'Aditi', 'Diti', 'Shikhi'],
    ['Papa', '', '', '', '', '', '', '', 'Parjanya'],
    ['Shosha', '', '', '', '', '', '', '', 'Jayanta'],
    ['Asura', '', '', '', '', '', '', '', 'Indra'],
    ['Varuna', '', '', '', 'Brahma', '', '', '', 'Surya'],
    ['Pushpa', '', '', '', '', '', '', '', 'Satya'],
    ['Sugriva', '', '', '', '', '', '', '', 'Bhrisha'],
    ['Dauvarika', '', '', '', '', '', '', '', 'Antariksha'],
    ['Pitri', 'Mriga', 'Bhringa', 'Gandharva', 'Yama', 'Griha', 'Vitatha', 'Pusha', 'Agni']
]

const drawMandala = (ctx: Ctx, size: number, color: string) => {
    ctx.fillStyle = '#f4e9d2'
    ctx.fillRect(0, 0, size, size)
    const margin = size * 0.06
    const grid = size - margin * 2
    const cell = grid / 9
    ctx.fillStyle = 'rgba(215, 178, 74, 0.35)'
    ctx.fillRect(margin + cell * 3, margin + cell * 3, cell * 3, cell * 3)
    ctx.strokeStyle = color
    for (let i = 0; i <= 9; i++) {
        ctx.lineWidth = i === 0 || i === 9 || i === 1 || i === 8 || i === 3 || i === 6 ? 2.2 : 0.8
        ctx.beginPath()
        ctx.moveTo(margin + i * cell, margin)
        ctx.lineTo(margin + i * cell, margin + grid)
        ctx.moveTo(margin, margin + i * cell)
        ctx.lineTo(margin + grid, margin + i * cell)
        ctx.stroke()
    }
    ctx.fillStyle = shade(color, 0.3)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    MANDALA_LABELS.forEach((row, r) => row.forEach((label, c) => {
        if (!label) return
        ctx.font = label === 'Brahma' ? `700 ${Math.round(cell * 0.42)}px Georgia, serif` : `${Math.round(cell * 0.17)}px Georgia, serif`
        ctx.fillText(label, margin + c * cell + cell / 2, margin + r * cell + cell / 2)
    }))
    ctx.font = `700 ${Math.round(margin * 0.6)}px Georgia, serif`
    ctx.fillText('N', size / 2, margin / 2)
}

const drawCompassRose = (ctx: Ctx, size: number, color: string) => {
    ctx.fillStyle = '#3a2f24'
    ctx.fillRect(0, 0, size, size)
    const c = size / 2
    ctx.strokeStyle = color
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(c, c, size * 0.45, 0, Math.PI * 2)
    ctx.stroke()
    for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16 - Math.PI / 2
        const inner = i % 4 === 0 ? size * 0.12 : size * 0.3
        const outer = i % 8 === 0 ? size * 0.44 : i % 4 === 0 ? size * 0.38 : size * 0.4
        ctx.lineWidth = i % 4 === 0 ? 4 : 2
        ctx.beginPath()
        ctx.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner)
        ctx.lineTo(c + Math.cos(a) * outer, c + Math.sin(a) * outer)
        ctx.stroke()
    }
    ctx.fillStyle = '#c0392b'
    ctx.beginPath()
    ctx.moveTo(c, c - size * 0.42)
    ctx.lineTo(c + size * 0.05, c)
    ctx.lineTo(c - size * 0.05, c)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = color
    ctx.font = `700 ${Math.round(size * 0.09)}px Georgia, serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('N', c, c - size * 0.33)
}

/** Yantras, symbols and plaques drawn procedurally, coloured by the object's material. */
export const getPlaqueTexture = (variant: string, color: string): THREE.Texture | null => {
    const key = `plaque|${variant}|${color}`
    const cached = cache.get(key)
    if (cached) return cached

    const surface = makeCanvas(512)
    if (!surface) return null

    if (variant === 'swastika') drawSwastika(surface.ctx, 512, color)
    else if (variant === 'kubera') drawKubera(surface.ctx, 512, color)
    else if (variant === 'om') drawOm(surface.ctx, 512, color)
    else if (variant === 'shree-yantra') drawShreeYantra(surface.ctx, 512, color)
    else if (variant === 'mandala') drawMandala(surface.ctx, 512, color)
    else drawCompassRose(surface.ctx, 512, color)

    const texture = new THREE.CanvasTexture(surface.canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    cache.set(key, texture)

    return texture
}

/** A soft fabric weave used to break up flat upholstery colours. */
export const getFabricTexture = (): THREE.Texture | null => {
    const key = 'fabric'
    const cached = cache.get(key)
    if (cached) return cached

    const surface = makeCanvas(128)
    if (!surface) return null

    const { ctx } = surface
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 128; i += 2) {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'
        ctx.fillRect(i, 0, 1, 128)
        ctx.fillRect(0, i, 128, 1)
    }

    const texture = finishTexture(new THREE.CanvasTexture(surface.canvas), 4)
    cache.set(key, texture)

    return texture
}
