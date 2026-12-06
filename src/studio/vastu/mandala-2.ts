import type { Vec2 } from '@/studio/model/types'
import type { VastuFrame } from '@/studio/vastu/frame'

import { fromGridLocal, toGridLocal } from '@/studio/vastu/frame'

export type PadaGroup = 'brahma' | 'inner' | 'outer'

export interface MandalaCell {
    row: number
    col: number
    polygon: Vec2[]
    centre: Vec2
    devata: string | null
    group: PadaGroup
}

/*
 * 81-pada (Paramashayika) arrangement as commonly reproduced from Brihat Samhita
 * ch. 53 and Mayamata. Row 0 is the North edge and column 0 the West edge, so the
 * outer ring runs clockwise from Shikhi at the North-East corner. Spellings and a
 * few corner placements differ between texts and translations.
 */
const OUTER_NORTH = ['Roga', 'Naga', 'Mukhya', 'Bhallata', 'Soma', 'Bhujaga', 'Aditi', 'Diti', 'Shikhi']
const OUTER_EAST = ['Parjanya', 'Jayanta', 'Indra', 'Surya', 'Satya', 'Bhrisha', 'Antariksha']
const OUTER_SOUTH = ['Pitri', 'Mriga', 'Bhringaraja', 'Gandharva', 'Yama', 'Grihakshata', 'Vitatha', 'Pusha', 'Agni']
const OUTER_WEST = ['Papayakshma', 'Shosha', 'Asura', 'Varuna', 'Pushpadanta', 'Sugriva', 'Dauvarika']

export const DEVATA_NOTES: Record<string, string> = {
    Agni: 'Also given as Anila in some texts.',
    Roga: 'The North-West corner deity; Vayu presides over the direction.',
    Pitri: 'Also given as Nirriti or Pitrigana.',
    Shikhi: 'Also called Isha or Ishana.',
    Indra: 'Also called Mahendra.',
    Grihakshata: 'Also given as Brihatkshata.',
    Antariksha: 'Also given as Akasha.'
}

const devata81 = (row: number, col: number): { name: string, group: PadaGroup } => {
    if (row === 0) return { name: OUTER_NORTH[col], group: 'outer' }
    if (row === 8) return { name: OUTER_SOUTH[col], group: 'outer' }
    if (col === 8) return { name: OUTER_EAST[row - 1], group: 'outer' }
    if (col === 0) return { name: OUTER_WEST[row - 1], group: 'outer' }

    if (row >= 3 && row <= 5 && col >= 3 && col <= 5) return { name: 'Brahma', group: 'brahma' }
    if (row <= 2 && col >= 3 && col <= 5) return { name: 'Prithvidhara', group: 'inner' }
    if (row >= 6 && col >= 3 && col <= 5) return { name: 'Vivasvan', group: 'inner' }
    if (col >= 6 && row >= 3 && row <= 5) return { name: 'Aryama', group: 'inner' }
    if (col <= 2 && row >= 3 && row <= 5) return { name: 'Mitra', group: 'inner' }
    if (row <= 2 && col >= 6) return { name: 'Apa / Apavatsa', group: 'inner' }
    if (row >= 6 && col >= 6) return { name: 'Savita / Savitra', group: 'inner' }
    if (row >= 6 && col <= 2) return { name: 'Indra / Jaya', group: 'inner' }

    return { name: 'Rudra / Rajayakshma', group: 'inner' }
}

const cellPolygon = (frame: VastuFrame, size: number, row: number, col: number): Vec2[] => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN
    const e0 = frame.box.minE + (col / size) * width
    const e1 = frame.box.minE + ((col + 1) / size) * width
    const n0 = frame.box.maxN - (row / size) * height
    const n1 = frame.box.maxN - ((row + 1) / size) * height

    return [
        fromGridLocal(frame, e0, n0),
        fromGridLocal(frame, e1, n0),
        fromGridLocal(frame, e1, n1),
        fromGridLocal(frame, e0, n1)
    ]
}

export const mandalaCells = (frame: VastuFrame, type: '64' | '81'): MandalaCell[] => {
    const size = type === '81' ? 9 : 8
    const cells: MandalaCell[] = []

    for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
            const polygon = cellPolygon(frame, size, row, col)
            const centre = {
                x: (polygon[0].x + polygon[2].x) / 2,
                y: (polygon[0].y + polygon[2].y) / 2
            }

            if (type === '81') {
                const { name, group } = devata81(row, col)
                cells.push({ row, col, polygon, centre, devata: name, group })
                continue
            }

            const brahma = row >= 3 && row <= 4 && col >= 3 && col <= 4
            const outer = row === 0 || row === 7 || col === 0 || col === 7

            cells.push({ row, col, polygon, centre, devata: brahma ? 'Brahma' : null, group: brahma ? 'brahma' : outer ? 'outer' : 'inner' })
        }
    }

    return cells
}

export interface PadaLocation {
    side: 'N' | 'E' | 'S' | 'W'
    index: number
    name: string
    row: number
    col: number
}

/**
 * Finds the outer pada of the 81-pada grid that a point on (or near) the boundary
 * falls into, numbered 1 to 8 clockwise along each side starting from the corner
 * before it (N from the North-West, E from the North-East, S from the South-East,
 * W from the South-West).
 */
export const outerPadaAt = (frame: VastuFrame, point: Vec2): PadaLocation | null => {
    const width = frame.box.maxE - frame.box.minE
    const height = frame.box.maxN - frame.box.minN

    if (width <= 0 || height <= 0) return null

    const { e, n } = toGridLocal(frame, point)
    const u = (e - frame.box.minE) / width
    const w = (frame.box.maxN - n) / height
    const distances = { N: Math.abs(w), S: Math.abs(1 - w), W: Math.abs(u), E: Math.abs(1 - u) }
    const side = (Object.keys(distances) as Array<keyof typeof distances>).reduce((best, key) => distances[key] < distances[best] ? key : best, 'N' as keyof typeof distances)

    const clamp = (value: number) => Math.min(8, Math.max(0, Math.floor(value * 9)))

    let row = 0
    let col = 0

    if (side === 'N') {
        row = 0
        col = clamp(u)
    }
    else if (side === 'E') {
        col = 8
        row = clamp(w)
    }
    else if (side === 'S') {
        row = 8
        col = clamp(u)
    }
    else {
        col = 0
        row = clamp(w)
    }

    return { ...padaNumber(row, col), name: devata81(row, col).name, row, col }
}

/** Side and 1-8 number of an outer ring cell, each side starting at the corner before it clockwise. */
export const padaNumber = (row: number, col: number): { side: 'N' | 'E' | 'S' | 'W', index: number } => {
    if (row === 0 && col <= 7) return { side: 'N', index: col + 1 }
    if (col === 8 && row <= 7) return { side: 'E', index: row + 1 }
    if (row === 8 && col >= 1) return { side: 'S', index: 9 - col }
    return { side: 'W', index: 9 - row }
}
