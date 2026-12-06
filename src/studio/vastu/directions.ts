import type { Direction8, ZoneId } from '@/studio/model/types'

export const DIRECTIONS_8: Direction8[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

export const ZONES_9: ZoneId[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'C']

export const DIRECTIONS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const

export type Direction16 = typeof DIRECTIONS_16[number]

export interface ZoneInfo {
    id: ZoneId
    label: string
    sanskrit: string
    dikpala: string
    element: string | null
    color: string
    summary: string
}

export const ZONE_INFO: Record<ZoneId, ZoneInfo> = {
    N: { id: 'N', label: 'North', sanskrit: 'Uttara', dikpala: 'Kubera', element: null, color: '#4f9e94', summary: 'Governed by Kubera, guardian of wealth. Contemporary practice links it with prosperity and water.' },
    NE: { id: 'NE', label: 'North-East', sanskrit: 'Ishanya', dikpala: 'Ishana', element: 'Water (Jala)', color: '#5b8fd0', summary: "Ishana's corner. Kept light, open and clean in contemporary practice; favoured for prayer, water sources and openings." },
    E: { id: 'E', label: 'East', sanskrit: 'Purva', dikpala: 'Indra', element: null, color: '#79a85a', summary: 'Direction of sunrise, governed by Indra. Favoured for openings, living spaces and morning light.' },
    SE: { id: 'SE', label: 'South-East', sanskrit: 'Agneya', dikpala: 'Agni', element: 'Fire (Agni)', color: '#e0723f', summary: "Agni's corner. Contemporary practice places the kitchen and electrical equipment here." },
    S: { id: 'S', label: 'South', sanskrit: 'Dakshina', dikpala: 'Yama', element: null, color: '#c4574a', summary: 'Governed by Yama. Favoured for heavier construction, stairs and storage.' },
    SW: { id: 'SW', label: 'South-West', sanskrit: 'Nairutya', dikpala: 'Nirriti', element: 'Earth (Prithvi)', color: '#ad8648', summary: "Nirriti's corner. Kept heavy and closed in contemporary practice; favoured for the master bedroom." },
    W: { id: 'W', label: 'West', sanskrit: 'Paschima', dikpala: 'Varuna', element: null, color: '#8478b8', summary: "Governed by Varuna. Favoured for dining, children's rooms, study and overhead tanks." },
    NW: { id: 'NW', label: 'North-West', sanskrit: 'Vayavya', dikpala: 'Vayu', element: 'Air (Vayu)', color: '#8e9bab', summary: "Vayu's corner, associated with movement. Favoured for guest rooms, storage of finished goods and parking." },
    C: { id: 'C', label: 'Centre (Brahmasthan)', sanskrit: 'Brahmasthan', dikpala: 'Brahma', element: 'Space (Akasha)', color: '#d7b24a', summary: 'Seat of Brahma in the Vastu Purusha Mandala. Traditionally kept open, as in courtyard houses.' }
}

export const zoneLabel = (zone: ZoneId | null | undefined): string => zone ? ZONE_INFO[zone].label : 'Unassigned'

export const zoneColor = (zone: ZoneId): string => ZONE_INFO[zone].color

export const normBearing = (bearing: number): number => ((bearing % 360) + 360) % 360

export const direction8FromBearing = (bearing: number): Direction8 => {
    const index = Math.floor((normBearing(bearing) + 22.5) / 45) % 8
    return DIRECTIONS_8[index]
}

export const direction16FromBearing = (bearing: number): Direction16 => {
    const index = Math.floor((normBearing(bearing) + 11.25) / 22.5) % 16
    return DIRECTIONS_16[index]
}

/** 32 equal radial sectors of 11.25 degrees, numbered 1 to 32 clockwise from North. */
export const sector32FromBearing = (bearing: number): number => (Math.floor((normBearing(bearing) + 5.625) / 11.25) % 32) + 1

export const bearingOfDirection = (direction: Direction8): number => DIRECTIONS_8.indexOf(direction) * 45

export const direction16Label = (direction: Direction16): string => {
    const map: Record<string, string> = { N: 'North', E: 'East', S: 'South', W: 'West' }

    if (direction.length === 1) return map[direction]
    if (direction.length === 2) return ZONE_INFO[direction as Direction8].label

    const first = map[direction[0]]
    const rest = ZONE_INFO[direction.slice(1) as Direction8].label

    return `${first} of ${rest}`
}

export const oppositeDirection = (direction: Direction8): Direction8 => DIRECTIONS_8[(DIRECTIONS_8.indexOf(direction) + 4) % 8]

export const listZones = (zones: ZoneId[]): string => {
    const labels = zones.map(zone => zone === 'C' ? 'Centre' : ZONE_INFO[zone].label)

    if (labels.length <= 1) return labels.join('')

    return `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`
}

/** Mixes 8-zone colours for the 16 and 32 divisions so neighbours read as related. */
export const sectorColor = (index: number, count: number): string => {
    const bearing = (index * 360) / count
    const zone = direction8FromBearing(bearing)
    return ZONE_INFO[zone].color
}
