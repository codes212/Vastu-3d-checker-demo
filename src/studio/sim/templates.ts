import type { PropertyType, RoomType, ZoneId } from '@/studio/model/types'

export type ZoneStacks = Partial<Record<ZoneId, RoomType[]>>

export interface SiteObjectSpec {
    asset: string
    zone: ZoneId
    roof?: boolean
}

export interface PropertyTemplate {
    id: Exclude<PropertyType, 'custom'>
    label: string
    description: string
    plot: { w: [number, number], d: [number, number] }
    setbacks: { top: number, right: number, bottom: number, left: number }
    cols: 2 | 3
    floors: ZoneStacks[]
    siteObjects: SiteObjectSpec[]
    compound: boolean
    cutCorner?: boolean
    commercial?: boolean
}

/*
 * Validated layout templates expressed as compass-zone stacks of a Vastu-oriented
 * plan. The generator lays them on a 3 by 3 (or 2 by 3) grid, rotates them to the
 * plot's North and swaps stacks between zones to inject doshas.
 */
export const TEMPLATES: Record<Exclude<PropertyType, 'custom'>, PropertyTemplate> = {
    '1bhk': {
        id: '1bhk',
        label: '1BHK home',
        description: 'Compact single-bedroom home with living, kitchen and one toilet.',
        plot: { w: [24, 28], d: [36, 42] },
        setbacks: { top: 900, right: 900, bottom: 2400, left: 900 },
        cols: 2,
        floors: [{
            NE: ['living', 'puja'],
            NW: ['toilet', 'utility'],
            E: ['foyer'],
            W: ['dining'],
            SE: ['kitchen'],
            SW: ['master-bedroom']
        }],
        siteObjects: [{ asset: 'sump', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false
    },
    '2bhk': {
        id: '2bhk',
        label: '2BHK home',
        description: 'Two bedrooms, two toilets, living, dining, kitchen and a puja corner around a central hall.',
        plot: { w: [30, 34], d: [42, 50] },
        setbacks: { top: 1200, right: 1000, bottom: 3000, left: 1000 },
        cols: 3,
        floors: [{
            NE: ['puja', 'foyer'],
            N: ['living'],
            NW: ['toilet'],
            E: ['dining'],
            C: ['hall'],
            W: ['bedroom'],
            SE: ['kitchen', 'utility'],
            S: ['toilet', 'store'],
            SW: ['master-bedroom']
        }],
        siteObjects: [{ asset: 'sump', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false
    },
    '3bhk': {
        id: '3bhk',
        label: '3BHK home',
        description: 'Three bedrooms with a guest room, children’s room and master suite.',
        plot: { w: [40, 46], d: [55, 62] },
        setbacks: { top: 1500, right: 1200, bottom: 3000, left: 1200 },
        cols: 3,
        floors: [{
            NE: ['puja', 'foyer'],
            N: ['living'],
            NW: ['guest-bedroom', 'toilet'],
            E: ['dining'],
            C: ['hall'],
            W: ['kids-bedroom', 'toilet'],
            SE: ['kitchen', 'utility'],
            S: ['toilet', 'store'],
            SW: ['master-bedroom']
        }],
        siteObjects: [{ asset: 'borewell', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false
    },
    '4bhk': {
        id: '4bhk',
        label: '4BHK duplex',
        description: 'Ground plus first floor with four bedrooms and a staircase in the South.',
        plot: { w: [40, 45], d: [58, 64] },
        setbacks: { top: 1500, right: 1200, bottom: 3200, left: 1200 },
        cols: 3,
        floors: [
            {
                NE: ['puja', 'foyer'],
                N: ['living'],
                NW: ['guest-bedroom', 'toilet'],
                E: ['dining'],
                C: ['hall'],
                W: ['toilet', 'store'],
                SE: ['kitchen', 'utility'],
                S: ['staircase'],
                SW: ['bedroom']
            },
            {
                NE: ['balcony'],
                N: ['study'],
                NW: ['kids-bedroom', 'toilet'],
                E: ['living'],
                C: ['passage'],
                W: ['bedroom', 'toilet'],
                SE: ['store', 'utility'],
                S: ['staircase'],
                SW: ['master-bedroom']
            }
        ],
        siteObjects: [{ asset: 'borewell', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false
    },
    house: {
        id: 'house',
        label: 'Independent house',
        description: 'G+1 house with parking, garden, borewell and a compound wall with gate.',
        plot: { w: [45, 50], d: [65, 72] },
        setbacks: { top: 2500, right: 1800, bottom: 4500, left: 1800 },
        cols: 3,
        floors: [
            {
                NE: ['puja', 'foyer'],
                N: ['living'],
                NW: ['garage'],
                E: ['dining'],
                C: ['hall'],
                W: ['guest-bedroom', 'toilet'],
                SE: ['kitchen', 'utility'],
                S: ['staircase'],
                SW: ['bedroom', 'toilet']
            },
            {
                NE: ['balcony'],
                N: ['living'],
                NW: ['kids-bedroom', 'toilet'],
                E: ['study'],
                C: ['passage'],
                W: ['bedroom', 'toilet'],
                SE: ['store'],
                S: ['staircase'],
                SW: ['master-bedroom']
            }
        ],
        siteObjects: [
            { asset: 'borewell', zone: 'NE' },
            { asset: 'sump', zone: 'N' },
            { asset: 'septic-tank', zone: 'NW' },
            { asset: 'tree', zone: 'SW' },
            { asset: 'lawn', zone: 'E' },
            { asset: 'overhead-tank', zone: 'SW', roof: true }
        ],
        compound: true
    },
    villa: {
        id: 'villa',
        label: 'Villa with courtyard',
        description: 'Large G+1 villa around an open central courtyard, with a pool in the North-East.',
        plot: { w: [60, 70], d: [80, 90] },
        setbacks: { top: 4500, right: 2500, bottom: 5000, left: 2500 },
        cols: 3,
        floors: [
            {
                NE: ['puja', 'foyer'],
                N: ['living'],
                NW: ['guest-bedroom', 'toilet'],
                E: ['dining', 'living'],
                C: ['courtyard'],
                W: ['bedroom', 'toilet'],
                SE: ['kitchen', 'pantry'],
                S: ['staircase', 'store'],
                SW: ['bedroom', 'toilet']
            },
            {
                NE: ['balcony'],
                N: ['living'],
                NW: ['kids-bedroom', 'toilet'],
                E: ['study'],
                C: ['courtyard'],
                W: ['bathroom', 'utility'],
                SE: ['guest-bedroom'],
                S: ['staircase', 'store'],
                SW: ['master-bedroom']
            }
        ],
        siteObjects: [
            { asset: 'swimming-pool', zone: 'NE' },
            { asset: 'borewell', zone: 'N' },
            { asset: 'septic-tank', zone: 'NW' },
            { asset: 'tree', zone: 'SW' },
            { asset: 'tree', zone: 'W' },
            { asset: 'overhead-tank', zone: 'SW', roof: true }
        ],
        compound: true
    },
    apartment: {
        id: 'apartment',
        label: 'Apartment',
        description: 'A flat inside a residential tower: the floor plate is the whole plot.',
        plot: { w: [34, 40], d: [40, 46] },
        setbacks: { top: 0, right: 0, bottom: 0, left: 0 },
        cols: 3,
        floors: [{
            NE: ['puja', 'balcony'],
            N: ['living'],
            NW: ['bedroom', 'toilet'],
            E: ['dining'],
            C: ['hall'],
            W: ['toilet', 'utility'],
            SE: ['kitchen'],
            S: ['foyer', 'store'],
            SW: ['master-bedroom']
        }],
        siteObjects: [],
        compound: false
    },
    office: {
        id: 'office',
        label: 'Office',
        description: 'Commercial office with reception, cabins, workstations, conference and pantry.',
        plot: { w: [50, 56], d: [68, 76] },
        setbacks: { top: 1800, right: 1500, bottom: 4000, left: 1500 },
        cols: 3,
        floors: [{
            NE: ['reception', 'lobby'],
            N: ['accounts'],
            NW: ['conference'],
            E: ['workstations'],
            C: ['workstations'],
            W: ['workstations', 'toilet'],
            SE: ['pantry', 'server'],
            S: ['store', 'toilet'],
            SW: ['cabin']
        }],
        siteObjects: [{ asset: 'sump', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false,
        commercial: true
    },
    shop: {
        id: 'shop',
        label: 'Shop',
        description: 'Retail shop with an open sales floor, cash counter, store and toilet.',
        plot: { w: [18, 22], d: [38, 44] },
        setbacks: { top: 600, right: 0, bottom: 1500, left: 0 },
        cols: 2,
        floors: [{
            NE: ['retail'],
            NW: ['retail'],
            E: ['retail'],
            W: ['retail'],
            SE: ['pantry'],
            SW: ['store', 'toilet']
        }],
        siteObjects: [],
        compound: false,
        commercial: true
    },
    commercial: {
        id: 'commercial',
        label: 'Commercial building',
        description: 'Two-storey commercial block with offices on both floors.',
        plot: { w: [52, 58], d: [78, 86] },
        setbacks: { top: 2000, right: 1800, bottom: 4500, left: 1800 },
        cols: 3,
        floors: [
            {
                NE: ['lobby', 'reception'],
                N: ['accounts'],
                NW: ['conference'],
                E: ['workstations'],
                C: ['workstations'],
                W: ['toilet', 'pantry'],
                SE: ['server'],
                S: ['staircase'],
                SW: ['cabin']
            },
            {
                NE: ['reception'],
                N: ['workstations'],
                NW: ['conference', 'toilet'],
                E: ['workstations'],
                C: ['workstations'],
                W: ['workstations'],
                SE: ['pantry'],
                S: ['staircase'],
                SW: ['cabin']
            }
        ],
        siteObjects: [{ asset: 'sump', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: true,
        commercial: true
    },
    industrial: {
        id: 'industrial',
        label: 'Industrial unit',
        description: 'Factory with production hall, raw material and finished goods stores, generator room and office.',
        plot: { w: [95, 110], d: [140, 160] },
        setbacks: { top: 4500, right: 4000, bottom: 9000, left: 4000 },
        cols: 3,
        floors: [{
            NE: ['reception'],
            N: ['accounts'],
            NW: ['finished-goods', 'toilet'],
            E: ['production'],
            C: ['production'],
            W: ['production'],
            SE: ['generator'],
            S: ['raw-material'],
            SW: ['raw-material']
        }],
        siteObjects: [{ asset: 'borewell', zone: 'NE' }, { asset: 'sump', zone: 'N' }, { asset: 'overhead-tank', zone: 'SW', roof: true }, { asset: 'tree', zone: 'SW' }],
        compound: true,
        commercial: true
    },
    irregular: {
        id: 'irregular',
        label: 'Irregular plot',
        description: 'L-shaped 3BHK where one corner of the building is cut away.',
        plot: { w: [42, 48], d: [56, 62] },
        setbacks: { top: 1500, right: 1200, bottom: 3000, left: 1200 },
        cols: 3,
        floors: [{
            NE: ['puja', 'foyer'],
            N: ['living'],
            NW: ['guest-bedroom', 'toilet'],
            E: ['dining'],
            C: ['hall'],
            W: ['kids-bedroom', 'toilet'],
            SE: ['kitchen', 'utility'],
            S: ['toilet', 'store'],
            SW: ['master-bedroom']
        }],
        siteObjects: [{ asset: 'sump', zone: 'NE' }, { asset: 'overhead-tank', zone: 'SW', roof: true }],
        compound: false,
        cutCorner: true
    }
}

export const TEMPLATE_LIST = Object.values(TEMPLATES)

export const ROOM_WEIGHTS: Partial<Record<RoomType, number>> = {
    toilet: 0.42,
    bathroom: 0.55,
    puja: 0.42,
    store: 0.5,
    utility: 0.5,
    foyer: 0.6,
    balcony: 0.55,
    pantry: 0.65,
    server: 0.5,
    lobby: 0.8,
    security: 0.4
}
