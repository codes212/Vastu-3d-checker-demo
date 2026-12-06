import type { LengthUnit } from '@/studio/model/types'

export const MM_PER_INCH = 25.4
export const MM_PER_FOOT = 304.8
export const MM2_PER_SQFT = 92903.04

export const UNIT_OPTIONS: Array<{ value: LengthUnit, label: string, short: string }> = [
    { value: 'ft-in', label: 'Feet and inches', short: 'ft-in' },
    { value: 'ft', label: 'Decimal feet', short: 'ft' },
    { value: 'm', label: 'Metres', short: 'm' },
    { value: 'cm', label: 'Centimetres', short: 'cm' },
    { value: 'mm', label: 'Millimetres', short: 'mm' }
]

export const isImperial = (unit: LengthUnit): boolean => unit === 'ft-in' || unit === 'ft'

const trimZeros = (value: string): string => value.includes('.') ? value.replace(/\.?0+$/, '') : value

export const formatLength = (mm: number, unit: LengthUnit, options: { precise?: boolean, suffix?: boolean } = {}): string => {
    const { precise = false, suffix = true } = options

    if (!Number.isFinite(mm)) return '-'

    const sign = mm < 0 ? '-' : ''
    const value = Math.abs(mm)

    if (unit === 'ft-in') {
        const step = precise ? 0.125 : 0.5
        const totalInches = Math.round((value / MM_PER_INCH) / step) * step
        let feet = Math.floor(totalInches / 12)
        let inches = totalInches - feet * 12

        if (inches >= 12 - 1e-9) {
            feet += 1
            inches = 0
        }

        const inchText = trimZeros(inches.toFixed(3))

        return `${sign}${feet}'-${inchText}"`
    }

    if (unit === 'ft') {
        const text = (value / MM_PER_FOOT).toFixed(precise ? 3 : 2)
        return `${sign}${text}${suffix ? ' ft' : ''}`
    }

    if (unit === 'm') {
        const text = (value / 1000).toFixed(precise ? 3 : 2)
        return `${sign}${text}${suffix ? ' m' : ''}`
    }

    if (unit === 'cm') {
        const text = trimZeros((value / 10).toFixed(precise ? 1 : 0))
        return `${sign}${text}${suffix ? ' cm' : ''}`
    }

    return `${sign}${Math.round(value)}${suffix ? ' mm' : ''}`
}

export const formatArea = (mm2: number, unit: LengthUnit): string => {
    if (!Number.isFinite(mm2)) return '-'

    if (isImperial(unit)) {
        const sqft = mm2 / MM2_PER_SQFT
        return `${sqft >= 100 ? Math.round(sqft).toLocaleString('en-US') : sqft.toFixed(1)} sq ft`
    }

    const sqm = mm2 / 1e6

    return `${sqm >= 100 ? Math.round(sqm).toLocaleString('en-US') : sqm.toFixed(2)} m²`
}

export const formatAngle = (degrees: number): string => {
    const normalized = ((degrees % 360) + 360) % 360
    return `${trimZeros(normalized.toFixed(1))}°`
}

const UNIT_FACTORS: Record<string, number> = {
    mm: 1,
    millimeter: 1,
    millimeters: 1,
    millimetre: 1,
    millimetres: 1,
    cm: 10,
    centimeter: 10,
    centimeters: 10,
    centimetre: 10,
    centimetres: 10,
    m: 1000,
    meter: 1000,
    meters: 1000,
    metre: 1000,
    metres: 1000,
    in: MM_PER_INCH,
    inch: MM_PER_INCH,
    inches: MM_PER_INCH,
    '"': MM_PER_INCH,
    ft: MM_PER_FOOT,
    foot: MM_PER_FOOT,
    feet: MM_PER_FOOT,
    "'": MM_PER_FOOT
}

const defaultFactor = (unit: LengthUnit): number => {
    if (unit === 'ft-in' || unit === 'ft') return MM_PER_FOOT
    if (unit === 'm') return 1000
    if (unit === 'cm') return 10

    return 1
}

/**
 * Parses a length typed by the user. Accepts forms such as 10'6", 10' 6", 10'-6",
 * 10ft 6in, 10.5ft, 126in, 3.2m, 320cm, 3200mm and bare numbers, which are read
 * in the project's current unit (feet for feet-and-inches projects).
 */
export const parseLength = (input: string, unit: LengthUnit): number | null => {
    const raw = input.trim().toLowerCase().replace(/,/g, '.').replace(/[’′]/g, "'").replace(/[”″]/g, '"')

    if (!raw) return null

    const plain = Number(raw)

    if (Number.isFinite(plain) && /^-?\d*\.?\d+$/.test(raw)) return plain * defaultFactor(unit)

    const feetInches = raw.match(/^(-?\d*\.?\d+)\s*(?:'|ft|feet|foot)\s*-?\s*(\d*\.?\d+)?\s*(?:"|in|inch|inches)?$/)

    if (feetInches) {
        const feet = Number(feetInches[1])
        const inches = feetInches[2] ? Number(feetInches[2]) : 0

        if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null

        const sign = feet < 0 ? -1 : 1

        return sign * (Math.abs(feet) * MM_PER_FOOT + inches * MM_PER_INCH)
    }

    const tokens = Array.from(raw.matchAll(/(-?\d*\.?\d+)\s*([a-z"']+)?/g))

    if (!tokens.length) return null

    let total = 0
    let consumed = ''

    for (const token of tokens) {
        const value = Number(token[1])
        const suffix = token[2] ?? ''
        const factor = suffix ? UNIT_FACTORS[suffix] : defaultFactor(unit)

        if (!Number.isFinite(value) || factor === undefined) return null

        total += value * factor
        consumed += token[0]
    }

    if (consumed.replace(/\s+/g, '') !== raw.replace(/\s+/g, '')) return null

    return total
}

export const parseDimensions = (input: string, unit: LengthUnit): [number, number] | null => {
    const parts = input.split(/\s*[x×*]\s*/i)

    if (parts.length !== 2) return null

    const a = parseLength(parts[0], unit)
    const b = parseLength(parts[1], unit)

    if (a === null || b === null || a <= 0 || b <= 0) return null

    return [a, b]
}

export const toUnitNumber = (mm: number, unit: LengthUnit): number => {
    if (unit === 'ft-in' || unit === 'ft') return mm / MM_PER_FOOT
    if (unit === 'm') return mm / 1000
    if (unit === 'cm') return mm / 10

    return mm
}

export const fromUnitNumber = (value: number, unit: LengthUnit): number => value * defaultFactor(unit)

export interface GridPreset {
    label: string
    size: number
}

export const gridPresets = (unit: LengthUnit): GridPreset[] => {
    if (isImperial(unit)) {
        return [
            { label: '3"', size: 3 * MM_PER_INCH },
            { label: '6"', size: 6 * MM_PER_INCH },
            { label: "1'", size: MM_PER_FOOT },
            { label: "2'", size: 2 * MM_PER_FOOT },
            { label: "5'", size: 5 * MM_PER_FOOT }
        ]
    }

    return [
        { label: '50 mm', size: 50 },
        { label: '100 mm', size: 100 },
        { label: '250 mm', size: 250 },
        { label: '500 mm', size: 500 },
        { label: '1 m', size: 1000 }
    ]
}

export const defaultGridSize = (unit: LengthUnit): number => isImperial(unit) ? 6 * MM_PER_INCH : 100
