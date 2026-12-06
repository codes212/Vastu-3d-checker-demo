import type { Underlay, Vec2 } from '@/studio/model/types'

import { add, rotate } from '@/studio/geometry/vec'

export interface DetectedWall {
    a: Vec2
    b: Vec2
    thickness: number
}

export interface DetectOptions {
    darkness: number
    minLengthRatio: number
    autoThreshold: boolean
}

interface PixelSegment {
    axis: 'h' | 'v'
    position: number
    start: number
    end: number
    thickness: number
}

const MAX_WORK_SIDE = 1400

const otsu = (gray: Uint8ClampedArray): number => {
    const histogram = new Array(256).fill(0)
    for (const value of gray) histogram[value]++

    const total = gray.length
    let sum = 0
    for (let i = 0; i < 256; i++) sum += i * histogram[i]

    let sumB = 0
    let weightB = 0
    let best = 0
    let threshold = 128

    for (let i = 0; i < 256; i++) {
        weightB += histogram[i]
        if (!weightB) continue
        const weightF = total - weightB
        if (!weightF) break
        sumB += i * histogram[i]
        const meanB = sumB / weightB
        const meanF = (sum - sumB) / weightF
        const between = weightB * weightF * (meanB - meanF) ** 2
        if (between > best) {
            best = between
            threshold = i
        }
    }

    return threshold
}

const median = (values: number[]): number => {
    if (!values.length) return 0
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)]
}

const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The plan image could not be read for detection.'))
    image.src = src
})

const erode = (mask: Uint8Array, width: number, height: number, radius: number): Uint8Array => {
    if (radius <= 0) return mask

    const horizontal = new Uint8Array(mask.length)
    for (let y = 0; y < height; y++) {
        let run = 0
        const row = y * width
        const counts = new Int32Array(width + 1)
        for (let x = 0; x < width; x++) {
            run = mask[row + x] ? run + 1 : 0
            counts[x] = run
        }
        for (let x = 0; x < width; x++) {
            const right = Math.min(width - 1, x + radius)
            horizontal[row + x] = counts[right] >= Math.min(right, x + radius) - Math.max(0, x - radius) + 1 ? 1 : 0
        }
    }

    const result = new Uint8Array(mask.length)
    for (let x = 0; x < width; x++) {
        let run = 0
        const counts = new Int32Array(height)
        for (let y = 0; y < height; y++) {
            run = horizontal[y * width + x] ? run + 1 : 0
            counts[y] = run
        }
        for (let y = 0; y < height; y++) {
            const bottom = Math.min(height - 1, y + radius)
            result[y * width + x] = counts[bottom] >= Math.min(bottom, y + radius) - Math.max(0, y - radius) + 1 ? 1 : 0
        }
    }

    return result
}

const extractSegments = (mask: Uint8Array, width: number, height: number, axis: 'h' | 'v', minLength: number, wallThickness: number): PixelSegment[] => {
    const lines = axis === 'h' ? height : width
    const length = axis === 'h' ? width : height
    const at = (line: number, i: number) => axis === 'h' ? mask[line * width + i] : mask[i * width + line]
    const open: Array<{ start: number, end: number, first: number, last: number, starts: number[], ends: number[] }> = []
    const done: PixelSegment[] = []

    const close = (band: typeof open[number]) => {
        const bandThickness = band.last - band.first + 1
        if (bandThickness > wallThickness * 3) return
        done.push({ axis, position: (band.first + band.last) / 2, start: median(band.starts), end: median(band.ends), thickness: bandThickness })
    }

    for (let line = 0; line < lines; line++) {
        const runs: Array<[number, number]> = []
        let runStart = -1

        for (let i = 0; i <= length; i++) {
            const dark = i < length && at(line, i)
            if (dark && runStart < 0) runStart = i
            if (!dark && runStart >= 0) {
                if (i - runStart >= minLength) runs.push([runStart, i - 1])
                runStart = -1
            }
        }

        const matched = new Set<number>()

        for (const [start, end] of runs) {
            const band = open.find(entry => entry.last === line - 1 && Math.min(end, entry.end) - Math.max(start, entry.start) > (end - start) * 0.6)
            if (band) {
                band.last = line
                band.starts.push(start)
                band.ends.push(end)
                band.start = Math.min(band.start, start)
                band.end = Math.max(band.end, end)
                matched.add(open.indexOf(band))
            }
            else {
                open.push({ start, end, first: line, last: line, starts: [start], ends: [end] })
                matched.add(open.length - 1)
            }
        }

        for (let index = open.length - 1; index >= 0; index--) {
            if (open[index].last < line) {
                close(open[index])
                open.splice(index, 1)
            }
        }
    }

    for (const band of open) close(band)

    return done
}

const mergeSegments = (segments: PixelSegment[], tolerance: number): PixelSegment[] => {
    const result: PixelSegment[] = []
    const sorted = [...segments].sort((a, b) => a.position - b.position || a.start - b.start)

    for (const segment of sorted) {
        const target = result.find(entry => entry.axis === segment.axis && Math.abs(entry.position - segment.position) <= tolerance && segment.start <= entry.end + tolerance * 2 && segment.end >= entry.start - tolerance * 2)
        if (target) {
            const total = (target.end - target.start) + (segment.end - segment.start)
            target.position = (target.position * (target.end - target.start) + segment.position * (segment.end - segment.start)) / Math.max(1, total)
            target.start = Math.min(target.start, segment.start)
            target.end = Math.max(target.end, segment.end)
            target.thickness = Math.max(target.thickness, segment.thickness)
        }
        else {
            result.push({ ...segment })
        }
    }

    return result
}

const closeCorners = (segments: PixelSegment[], tolerance: number): PixelSegment[] => {
    const horizontals = segments.filter(segment => segment.axis === 'h')
    const verticals = segments.filter(segment => segment.axis === 'v')

    for (const h of horizontals) {
        for (const v of verticals) {
            const withinY = h.position >= v.start - tolerance && h.position <= v.end + tolerance
            const withinX = v.position >= h.start - tolerance && v.position <= h.end + tolerance
            if (!withinY || !withinX) continue

            if (Math.abs(h.start - v.position) <= tolerance) h.start = v.position
            if (Math.abs(h.end - v.position) <= tolerance) h.end = v.position
            if (Math.abs(v.start - h.position) <= tolerance) v.start = h.position
            if (Math.abs(v.end - h.position) <= tolerance) v.end = h.position
        }
    }

    return segments
}

/**
 * Finds straight, axis-aligned walls in a plan image: dark pixels are thresholded,
 * thin line work (text, dimensions, door swings) is eroded away, long dark bands
 * become wall centrelines, collinear pieces merge and corners are closed. Results
 * are suggestions to review, never applied without confirmation.
 */
export const detectWalls = async (underlay: Underlay, options: DetectOptions): Promise<{ walls: DetectedWall[], thresholdUsed: number, pixelThickness: number }> => {
    if (!underlay.src) throw new Error('This plan has no image to analyse.')

    const image = await loadImage(underlay.src)
    const scale = Math.min(1, MAX_WORK_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas is not available.')

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)

    const { data } = ctx.getImageData(0, 0, width, height)
    const gray = new Uint8ClampedArray(width * height)
    for (let i = 0; i < gray.length; i++) gray[i] = Math.round(data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114)

    const threshold = options.autoThreshold ? Math.min(otsu(gray), 200) : options.darkness
    const mask = new Uint8Array(gray.length)
    for (let i = 0; i < gray.length; i++) mask[i] = gray[i] < threshold ? 1 : 0

    const runs: number[] = []
    for (let y = 0; y < height; y += 3) {
        let run = 0
        for (let x = 0; x < width; x++) {
            if (mask[y * width + x]) run++
            else {
                if (run >= 2 && run <= 40) runs.push(run)
                run = 0
            }
        }
    }

    const pixelThickness = Math.max(2, median(runs.filter(run => run >= 3)) || 4)
    const radius = Math.max(1, Math.floor(pixelThickness * 0.3))
    const eroded = erode(mask, width, height, radius)
    const minLength = Math.max(12, Math.round(Math.max(width, height) * options.minLengthRatio))

    const raw = [
        ...extractSegments(eroded, width, height, 'h', minLength, pixelThickness),
        ...extractSegments(eroded, width, height, 'v', minLength, pixelThickness)
    ]

    const merged = closeCorners(mergeSegments(raw, Math.max(3, pixelThickness)), Math.max(6, pixelThickness * 2.5))
    const toPlan = (px: number, py: number): Vec2 => add(underlay.position, rotate({ x: (px / scale) * underlay.scale, y: (py / scale) * underlay.scale }, underlay.rotation))

    const walls = merged
        .filter(segment => segment.end - segment.start >= minLength)
        .map(segment => {
            const a = segment.axis === 'h' ? toPlan(segment.start, segment.position) : toPlan(segment.position, segment.start)
            const b = segment.axis === 'h' ? toPlan(segment.end, segment.position) : toPlan(segment.position, segment.end)
            const thicknessMm = ((segment.thickness + radius * 2) / scale) * underlay.scale
            const snapped = Math.abs(thicknessMm - 230) < 70 ? 230 : Math.abs(thicknessMm - 115) < 50 ? 115 : Math.round(Math.min(450, Math.max(75, thicknessMm)) / 5) * 5

            return { a: { x: Math.round(a.x), y: Math.round(a.y) }, b: { x: Math.round(b.x), y: Math.round(b.y) }, thickness: snapped }
        })
        .filter(wall => Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y) > 300)
        .slice(0, 400)

    return { walls, thresholdUsed: threshold, pixelThickness }
}
