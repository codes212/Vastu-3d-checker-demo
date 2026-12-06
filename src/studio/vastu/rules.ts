import type { Direction8, RoomType, ZoneId } from '@/studio/model/types'
import type { VastuBasis } from '@/studio/assets/types'

export type Severity = 'major' | 'moderate' | 'minor'

export type Confidence = 'widely-repeated' | 'common' | 'varies'

export type FacingVector = 'front' | 'back'

export type RuleSubject =
    | { kind: 'room', types: RoomType[] }
    | { kind: 'object', tags?: string[], assetIds?: string[], excludeCategories?: string[] }
    | { kind: 'entrance' }
    | { kind: 'footprint' }
    | { kind: 'object-guidance' }

export type RuleCheck =
    | { type: 'zone-avoid', zones: ZoneId[] }
    | { type: 'zone-prefer', zones: ZoneId[] }
    | { type: 'centre-clear', minShare: number }
    | { type: 'facing-avoid', vector: FacingVector, directions: Direction8[] }
    | { type: 'facing-prefer', vector: FacingVector, directions: Direction8[] }
    | { type: 'corner-cut', corner: 'NE' | 'SE' | 'SW' | 'NW', maxMissing: number }
    | { type: 'guidance' }
    | { type: 'indoors' }

export type RemedyKind = 'architectural' | 'relocate' | 'object' | 'colour' | 'interior'

export interface RemedySuggestion {
    kind: RemedyKind
    text: string
    assetId?: string
    zones?: ZoneId[]
    colors?: string[]
    limits?: string
}

export interface RuleDef {
    id: string
    name: string
    category: 'room placement' | 'entrance' | 'brahmasthan' | 'water' | 'weight' | 'orientation' | 'shape' | 'objects' | 'commercial'
    school: string
    subject: RuleSubject
    check: RuleCheck
    severity: Severity
    severityReason: string
    explanation: string
    basis: VastuBasis
    source: string
    confidence: Confidence
    corrections: string[]
    remedies: RemedySuggestion[]
    exceptions: string[]
}

export const RULE_SET_VERSION = '1.0.0'

export const RULE_SET_NAME = 'Contemporary directional practice (Ashta Dik)'

const SCHOOL = 'Contemporary directional (Ashta Dik) practice'

const CONTEMPORARY_SOURCE = 'Contemporary Vastu handbooks and consultant practice. Room-by-room directional prescriptions are largely a modern systematisation built on the Ashta Dikpala associations; the classical texts (Mayamata, Manasara, Brihat Samhita ch. 53) mainly cover site selection, proportion and pada allocation.'

const DIKPALA_SOURCE = 'Ashta Dikpala associations (Kubera N, Ishana NE, Indra E, Agni SE, Yama S, Nirriti SW, Varuna W, Vayu NW), widely documented in Hindu iconography, applied to rooms by contemporary practice.'

const BRAHMA_SOURCE = 'Brahma occupies the central padas of the Vastu Purusha Mandala (Brihat Samhita ch. 53; Mayamata). Traditional courtyard houses such as the Kerala nalukettu keep this region open.'

const MAJOR = 'Repeated across most contemporary sources and tied to a principal zone (Ishanya, Brahmasthan or Nairutya).'
const MODERATE = 'Common in contemporary sources, with accepted alternatives.'
const MINOR = 'Advisory preference; many sound layouts deviate from it.'

const PYRAMID_LIMITS = 'Pyramid remedies are a modern practice outside the classical texts; they do not change the architecture and their effect is not established.'
const STRIP_LIMITS = 'Metal strip remedies belong to specific modern schools; they do not alter the room function or the architecture.'
const COLOUR_LIMITS = 'Colour suggestions are traditional associations and do not change the placement itself.'

export const RULES: RuleDef[] = [
    {
        id: 'KIT-NE',
        name: 'Kitchen in the North-East',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['kitchen', 'pantry'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'The North-East (Ishanya) is associated with water and purity, while cooking carries the fire element. Placing the kitchen here is one of the most consistently discouraged arrangements in contemporary practice.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Relocate the kitchen to the South-East (preferred) or the North-West.', 'If relocation is not possible, move the cooking range to the South-East corner of the kitchen.'],
        remedies: [
            { kind: 'colour', text: 'Use light yellow, cream or white finishes rather than red in this kitchen.', colors: ['#f1d98a', '#efe2c6', '#f7f5f0'], limits: COLOUR_LIMITS },
            { kind: 'object', text: 'Modern remedial schools place a pyramid in the affected zone.', assetId: 'pyramid', zones: ['NE'], limits: PYRAMID_LIMITS }
        ],
        exceptions: ["Some practitioners accept a North-East kitchen when the stove itself sits in the kitchen's South-East corner with the cook facing East."]
    },
    {
        id: 'KIT-SW',
        name: 'Kitchen in the South-West',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['kitchen', 'pantry'] },
        check: { type: 'zone-avoid', zones: ['SW'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'The South-West (Nairutya) is reserved for weight, stability and the head of the household; fire here is commonly discouraged.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Relocate the kitchen to the South-East or North-West.', 'Use the South-West room as the master bedroom or storage.'],
        remedies: [
            { kind: 'object', text: 'Some modern schools lay a brass or copper strip at the kitchen threshold.', assetId: 'copper-strip', zones: ['SW'], limits: STRIP_LIMITS }
        ],
        exceptions: ['A few schools tolerate it when the stove sits in the South-East corner of the kitchen.']
    },
    {
        id: 'KIT-C',
        name: 'Kitchen over the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'room', types: ['kitchen', 'pantry'] },
        check: { type: 'centre-clear', minShare: 0.15 },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'The Brahmasthan is the seat of Brahma and is traditionally kept open; fire and cooking there are discouraged.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the kitchen out of the central zone, ideally to the South-East.', 'Keep the centre as an open hall, courtyard or circulation space.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'KIT-PREF',
        name: 'Kitchen location preference',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['kitchen'] },
        check: { type: 'zone-prefer', zones: ['SE', 'NW'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: "South-East (Agni's corner) is the preferred kitchen zone, with the North-West as the common alternative.",
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Place the kitchen in the South-East, or in the North-West if the South-East is unavailable.'],
        remedies: [],
        exceptions: ['East and South are accepted by some schools when the stove sits in the South-East of the room.']
    },
    {
        id: 'TOI-NE',
        name: 'Toilet in the North-East',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['toilet', 'bathroom'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'Toilets in the North-East are among the most strongly discouraged arrangements: the zone is associated with purity, water sources and prayer.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Relocate the toilet to the West, North-West or South (South of South-West in 16-zone practice).', 'Convert this space to a puja, foyer or open area.'],
        remedies: [
            { kind: 'object', text: 'Contemporary remedial schools suggest sea salt bowls in the toilet, replaced weekly.', assetId: 'salt-bowl', zones: ['NE'], limits: 'A folk remedy; it does not change the plumbing location.' },
            { kind: 'object', text: 'Some schools add a lead or copper strip at the toilet threshold.', assetId: 'copper-strip', zones: ['NE'], limits: STRIP_LIMITS },
            { kind: 'interior', text: 'Keep the toilet door closed and the space well ventilated.' }
        ],
        exceptions: []
    },
    {
        id: 'TOI-C',
        name: 'Toilet over the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'room', types: ['toilet', 'bathroom'] },
        check: { type: 'centre-clear', minShare: 0.1 },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'Toilets at the centre occupy the seat of Brahma, which tradition keeps open and undefiled.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the toilet to the West or North-West and keep the centre open.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'TOI-SW',
        name: 'Toilet in the South-West',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['toilet', 'bathroom'] },
        check: { type: 'zone-avoid', zones: ['SW'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'The South-West (Nairutya) is associated with stability; contemporary practice discourages toilets here.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Relocate the toilet to the West or North-West.'],
        remedies: [
            { kind: 'object', text: 'Some schools place a brass strip at the threshold.', assetId: 'copper-strip', zones: ['SW'], limits: STRIP_LIMITS }
        ],
        exceptions: ['Several 16-zone schools accept toilets South of South-West, which falls inside the 8-zone South-West.']
    },
    {
        id: 'TOI-PREF',
        name: 'Toilet location preference',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['toilet', 'bathroom'] },
        check: { type: 'zone-prefer', zones: ['W', 'NW', 'S'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'West, North-West and South are the commonly preferred zones for toilets and bathrooms.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Group wet areas along the West or North-West walls.'],
        remedies: [],
        exceptions: ['East of South-East is accepted by some 16-zone schools.']
    },
    {
        id: 'MBR-PREF',
        name: 'Master bedroom location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['master-bedroom'] },
        check: { type: 'zone-prefer', zones: ['SW', 'S', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'The South-West, associated with earth and stability, is the preferred zone for the master bedroom; South and West are accepted alternatives.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Swap the master bedroom with the room currently in the South-West.'],
        remedies: [
            { kind: 'colour', text: 'Earthy tones (sand, terracotta, beige) are traditionally suggested for South-West rooms.', colors: ['#e3d3b5', '#c9734f', '#dccbae'], limits: COLOUR_LIMITS }
        ],
        exceptions: []
    },
    {
        id: 'MBR-NE',
        name: 'Master bedroom in the North-East',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['master-bedroom'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Contemporary practice reserves the North-East for prayer, openness and light; a master bedroom here is commonly discouraged.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Move the master bedroom to the South-West and use this room as a study, living or puja area.'],
        remedies: [],
        exceptions: ["Children's or guest rooms in the North-East are tolerated by some sources."]
    },
    {
        id: 'MBR-SE',
        name: 'Master bedroom in the South-East',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['master-bedroom'] },
        check: { type: 'zone-avoid', zones: ['SE'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'The South-East is the fire zone; some contemporary sources associate a bedroom here with restlessness or conflict.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ['Prefer the South-West for the master bedroom.'],
        remedies: [],
        exceptions: ["Many sources accept the South-East for a guest or children's room."]
    },
    {
        id: 'BRAHMA-ROOM',
        name: 'Enclosed room over the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'room', types: ['master-bedroom', 'bedroom', 'kids-bedroom', 'guest-bedroom', 'store', 'utility', 'garage'] },
        check: { type: 'centre-clear', minShare: 0.3 },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Tradition keeps the Brahmasthan open; enclosed rooms covering much of it are mildly discouraged. Halls, living areas and courtyards at the centre are favoured.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'common',
        corrections: ['Open the centre into a hall, living area or courtyard.'],
        remedies: [],
        exceptions: ['In small apartments a central room is often unavoidable; keep it light and uncluttered.']
    },
    {
        id: 'PUJA-PREF',
        name: 'Puja room location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['puja'] },
        check: { type: 'zone-prefer', zones: ['NE', 'E', 'N'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: "The North-East, Ishana's corner, is the preferred zone for prayer, with East and North as alternatives.",
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the puja room or mandir to the North-East.'],
        remedies: [],
        exceptions: ['Some traditions accept the West, with deities facing East.']
    },
    {
        id: 'PUJA-AVOID',
        name: 'Puja room in the South or South-West',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['puja'] },
        check: { type: 'zone-avoid', zones: ['S', 'SW'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'South and South-West are commonly discouraged for prayer rooms in contemporary practice.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Relocate the puja room to the North-East, East or North.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'LIV-PREF',
        name: 'Living room location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['living'] },
        check: { type: 'zone-prefer', zones: ['N', 'NE', 'E', 'NW'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Living rooms are commonly placed in the North, North-East, East or North-West, where they receive morning light and keep the North-East active and open.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Locate the living room towards the North or East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'DIN-PREF',
        name: 'Dining location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['dining'] },
        check: { type: 'zone-prefer', zones: ['W', 'E', 'N'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Dining areas are commonly placed in the West, close to the kitchen, or in the East or North.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Place the dining area in the West or adjacent to the kitchen.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STUDY-PREF',
        name: 'Study location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['study'] },
        check: { type: 'zone-prefer', zones: ['NE', 'E', 'N', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Study rooms are commonly placed in the North-East, East, North or West.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ['Locate the study in the North-East, East or West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'KIDS-PREF',
        name: "Children's bedroom location",
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['kids-bedroom'] },
        check: { type: 'zone-prefer', zones: ['W', 'NW', 'E'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: "Children's rooms are commonly suggested in the West or North-West, with the East as an alternative.",
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ["Use the West or North-West room as the children's room."],
        remedies: [],
        exceptions: []
    },
    {
        id: 'GUEST-PREF',
        name: 'Guest room location',
        category: 'room placement',
        school: SCHOOL,
        subject: { kind: 'room', types: ['guest-bedroom'] },
        check: { type: 'zone-prefer', zones: ['NW', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'The North-West, governed by Vayu and associated with movement, is commonly suggested for guests who stay briefly.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Use the North-West room for guests.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STORE-NE',
        name: 'Store room in the North-East',
        category: 'weight',
        school: SCHOOL,
        subject: { kind: 'room', types: ['store', 'raw-material'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Contemporary practice keeps the North-East light and uncluttered; heavy storage here is discouraged.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Move storage to the South-West, South or West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STAIR-NE',
        name: 'Staircase in the North-East',
        category: 'weight',
        school: SCHOOL,
        subject: { kind: 'room', types: ['staircase'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'Staircases add weight and height; contemporary practice strongly discourages them in the North-East.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Relocate the staircase to the South, West or South-West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STAIR-OBJ-NE',
        name: 'Stair flight in the North-East',
        category: 'weight',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['staircase'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'A stair flight in the North-East adds weight and height to the zone tradition keeps lightest.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the staircase to the South, West or South-West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STAIR-C',
        name: 'Staircase over the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'room', types: ['staircase'] },
        check: { type: 'centre-clear', minShare: 0.1 },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'A staircase at the centre loads and obstructs the Brahmasthan.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the staircase to the South or West edge of the building.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STAIR-OBJ-C',
        name: 'Stair flight over the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['staircase'] },
        check: { type: 'centre-clear', minShare: 0 },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'A stair flight at the centre loads and obstructs the Brahmasthan.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the staircase to the South or West edge of the building.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STAIR-PREF',
        name: 'Staircase location preference',
        category: 'weight',
        school: SCHOOL,
        subject: { kind: 'room', types: ['staircase'] },
        check: { type: 'zone-prefer', zones: ['S', 'W', 'SW'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'South, West and South-West are the preferred zones for staircases.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Locate the staircase in the South, West or South-West.'],
        remedies: [],
        exceptions: ['North-West and South-East are tolerated by some sources.']
    },
    {
        id: 'ENT-SW',
        name: 'Main entrance in the South-West',
        category: 'entrance',
        school: SCHOOL,
        subject: { kind: 'entrance' },
        check: { type: 'zone-avoid', zones: ['SW'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'A South-West entrance opens the zone tradition keeps closed and heavy; it is among the most discouraged entrance positions.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the main door towards the North, North-East or East.', 'If the door must stay, shift it along the wall towards the South or West middle padas.'],
        remedies: [
            { kind: 'object', text: 'Contemporary sources suggest auspicious symbols at the threshold.', assetId: 'swastika', limits: 'Symbols are devotional and do not change the entrance position.' },
            { kind: 'object', text: 'Some modern schools lay a metal strip along the threshold.', assetId: 'copper-strip', limits: STRIP_LIMITS }
        ],
        exceptions: ['Pada-level analysis (32 entrance padas) can rate specific positions on any side differently.']
    },
    {
        id: 'ENT-PREF',
        name: 'Main entrance direction',
        category: 'entrance',
        school: SCHOOL,
        subject: { kind: 'entrance' },
        check: { type: 'zone-prefer', zones: ['N', 'NE', 'E'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'North, North-East and East entrances are the most widely favoured in contemporary practice.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Place the main door in the North, North-East or East.'],
        remedies: [
            { kind: 'object', text: 'Om or swastika symbols at the entrance are a common devotional addition.', assetId: 'om-symbol', limits: 'Symbols are devotional and do not change the entrance position.' }
        ],
        exceptions: ['West entrances are accepted by many schools, and pada-level analysis rates particular padas on every side as favourable.']
    },
    {
        id: 'UGW-AVOID',
        name: 'Underground water in an unfavourable zone',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['underground-water'] },
        check: { type: 'zone-avoid', zones: ['SW', 'SE', 'S', 'C'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'Underground water (borewells, sumps) is associated with the North-East; a sump or borewell in the South-West, South-East, South or centre is strongly discouraged.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Relocate the sump or borewell to the North-East, North or East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'UGW-PREF',
        name: 'Underground water location preference',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['underground-water'] },
        check: { type: 'zone-prefer', zones: ['NE', 'N', 'E'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'North-East is the preferred zone for underground water, with North and East as alternatives.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Locate underground water in the North-East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'OHT-AVOID',
        name: 'Overhead tank in an unfavourable zone',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['overhead-tank'] },
        check: { type: 'zone-avoid', zones: ['NE', 'SE', 'C'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'An overhead tank adds weight above the roof; contemporary practice keeps it out of the North-East, the South-East and the centre.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the overhead tank to the South-West, West or South of the roof.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'OHT-PREF',
        name: 'Overhead tank location preference',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['overhead-tank'] },
        check: { type: 'zone-prefer', zones: ['SW', 'W', 'S'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'South-West is the preferred zone for overhead tanks, with West and South as alternatives.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Place the overhead tank in the South-West of the roof.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'WATERBODY-AVOID',
        name: 'Pond or pool in an unfavourable zone',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['water-body'] },
        check: { type: 'zone-avoid', zones: ['SW', 'SE', 'S'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Ponds and pools are large water bodies; contemporary practice locates them in the North, North-East or East and discourages the South, South-East and South-West.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Relocate the water body to the North, North-East or East of the plot.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'WATER-DECOR',
        name: 'Water feature in the fire or earth zone',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['water'], excludeCategories: ['vastu', 'bath', 'kitchen', 'landscape'] },
        check: { type: 'zone-avoid', zones: ['SE', 'SW'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Aquariums and decorative water features are commonly kept out of the South-East (fire) and South-West (earth).',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Move the water feature to the North, North-East or East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'SEPTIC-AVOID',
        name: 'Septic tank in an unfavourable zone',
        category: 'water',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['septic'] },
        check: { type: 'zone-avoid', zones: ['NE', 'SW', 'C', 'E'] },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'Septic tanks are kept away from water sources and principal zones; North-West or West is commonly suggested.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Relocate the septic tank to the North-West or West.'],
        remedies: [],
        exceptions: ['Some sources accept the South.']
    },
    {
        id: 'HEAVY-NE',
        name: 'Heavy object in the North-East',
        category: 'weight',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['heavy'], excludeCategories: ['landscape', 'structure'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Contemporary practice keeps the North-East light; heavy furniture, wardrobes and machinery belong in the South, West or South-West.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Move the heavy item to the South-West, South or West of the home.'],
        remedies: [],
        exceptions: ['Beds count as heavy here; a bed in the North-East usually follows from a bedroom placed there.']
    },
    {
        id: 'HEAVY-C',
        name: 'Heavy object on the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['heavy'], excludeCategories: ['landscape', 'structure'] },
        check: { type: 'centre-clear', minShare: 0 },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Tradition keeps the Brahmasthan free of heavy loads and clutter.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'common',
        corrections: ['Move the heavy item out of the central zone.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COLUMN-C',
        name: 'Column on the Brahmasthan',
        category: 'brahmasthan',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['column'] },
        check: { type: 'centre-clear', minShare: 0 },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Columns and beams over the centre are commonly discouraged because they obstruct the Brahmasthan.',
        basis: 'classical',
        source: BRAHMA_SOURCE,
        confidence: 'common',
        corrections: ['Shift the structural grid so no column lands in the central zone.'],
        remedies: [],
        exceptions: ['Structural safety always takes priority; consult a structural engineer before moving columns.']
    },
    {
        id: 'BED-HEAD-N',
        name: 'Sleeping with the head to the North',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['bed'] },
        check: { type: 'facing-avoid', vector: 'back', directions: ['N'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Sleeping with the head towards the North is widely discouraged in Indian household tradition.',
        basis: 'folk',
        source: 'Long-standing household tradition, repeated in contemporary Vastu handbooks.',
        confidence: 'widely-repeated',
        corrections: ['Rotate the bed so the headboard is on the South (preferred) or East wall.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'BED-HEAD-PREF',
        name: 'Bed head direction preference',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['bed'] },
        check: { type: 'facing-prefer', vector: 'back', directions: ['S', 'E', 'SW', 'SE'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Heads towards the South or East are the commonly preferred sleeping directions.',
        basis: 'folk',
        source: 'Household tradition repeated in contemporary Vastu handbooks.',
        confidence: 'common',
        corrections: ['Place the headboard against the South or East wall.'],
        remedies: [],
        exceptions: ['West is accepted for guest rooms by some sources.']
    },
    {
        id: 'COOK-FACE',
        name: 'Cooking direction',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['stove'] },
        check: { type: 'facing-prefer', vector: 'back', directions: ['E'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Contemporary practice prefers the cook to face East while cooking, so the stove sits against the East wall.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Move the range to the East wall of the kitchen.'],
        remedies: [],
        exceptions: ['Facing North is accepted by several schools.']
    },
    {
        id: 'SAFE-FACE',
        name: 'Safe door direction',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['safe'] },
        check: { type: 'facing-prefer', vector: 'front', directions: ['N', 'E', 'NE'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Safes and cash counters are commonly arranged to open, or face, towards the North (Kubera) or East.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Rotate the safe or counter so its front faces North or East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'STUDY-FACE',
        name: 'Facing direction while studying or working',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', assetIds: ['study-table', 'office-desk'] },
        check: { type: 'facing-prefer', vector: 'back', directions: ['N', 'E', 'NE'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Facing North or East while studying or working is commonly recommended.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Turn the desk so the person sitting at it faces North or East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'MANDIR-FACE',
        name: 'Deity facing direction',
        category: 'orientation',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['mandir'] },
        check: { type: 'facing-prefer', vector: 'front', directions: ['E', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Deities in a household shrine commonly face East or West, so the worshipper faces West or East.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ['Rotate the mandir so it faces East or West.'],
        remedies: [],
        exceptions: ['Some traditions prefer the worshipper to face East, others North.']
    },
    {
        id: 'THORNY',
        name: 'Thorny plants indoors',
        category: 'objects',
        school: SCHOOL,
        subject: { kind: 'object', tags: ['thorny'] },
        check: { type: 'indoors' },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Cacti and thorny plants indoors are commonly discouraged in contemporary practice.',
        basis: 'folk',
        source: 'Household tradition repeated in contemporary Vastu handbooks.',
        confidence: 'common',
        corrections: ['Move thorny plants outdoors or replace them with soft-leaved plants.'],
        remedies: [],
        exceptions: ['Thorny plants in the outer South or West garden are accepted by some sources.']
    },
    {
        id: 'OBJ-GUIDE',
        name: 'Object placement guidance',
        category: 'objects',
        school: SCHOOL,
        subject: { kind: 'object-guidance' },
        check: { type: 'guidance' },
        severity: 'minor',
        severityReason: 'Object and remedy placement advice varies between schools; it is reported as advisory.',
        explanation: 'Placement guidance recorded on each Vastu object in the library, with its basis and the known variation between schools.',
        basis: 'contemporary',
        source: 'Per-object guidance in the object library, each entry citing its own basis.',
        confidence: 'varies',
        corrections: ['Move or rotate the object as its guidance suggests.'],
        remedies: [],
        exceptions: ['Wall-mounted items are judged by the wall they hang on; floor items by their zone in the home or in their room.']
    },
    {
        id: 'CUT-NE',
        name: 'Missing North-East corner',
        category: 'shape',
        school: SCHOOL,
        subject: { kind: 'footprint' },
        check: { type: 'corner-cut', corner: 'NE', maxMissing: 0.25 },
        severity: 'major',
        severityReason: MAJOR,
        explanation: 'A cut (missing area) in the North-East corner of the building is widely treated as a serious defect in contemporary practice.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'widely-repeated',
        corrections: ['Extend the building to complete the North-East corner, for example with a room, verandah or covered extension.'],
        remedies: [
            { kind: 'object', text: 'Modern remedial schools mark the missing corner with metal strips or pyramids.', assetId: 'pyramid', zones: ['NE'], limits: PYRAMID_LIMITS }
        ],
        exceptions: ['An extension (projection) in the North-East is considered favourable.']
    },
    {
        id: 'CUT-SW',
        name: 'Missing South-West corner',
        category: 'shape',
        school: SCHOOL,
        subject: { kind: 'footprint' },
        check: { type: 'corner-cut', corner: 'SW', maxMissing: 0.25 },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'A missing South-West corner removes the zone associated with stability.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Complete the South-West corner of the building.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'CUT-SE',
        name: 'Missing South-East corner',
        category: 'shape',
        school: SCHOOL,
        subject: { kind: 'footprint' },
        check: { type: 'corner-cut', corner: 'SE', maxMissing: 0.25 },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'A missing South-East corner removes the fire zone.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Complete the South-East corner of the building.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'CUT-NW',
        name: 'Missing North-West corner',
        category: 'shape',
        school: SCHOOL,
        subject: { kind: 'footprint' },
        check: { type: 'corner-cut', corner: 'NW', maxMissing: 0.25 },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'A missing North-West corner removes the air zone.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ['Complete the North-West corner of the building.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-RECEPTION',
        name: 'Reception location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['reception', 'lobby'] },
        check: { type: 'zone-prefer', zones: ['NE', 'N', 'E'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Receptions and lobbies are commonly placed in the North-East, North or East, near the entrance.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Locate the reception near a North or East entrance.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-CABIN',
        name: 'Owner cabin location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['cabin'] },
        check: { type: 'zone-prefer', zones: ['SW', 'S', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'The head of the business is commonly seated in the South-West.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Move the owner cabin to the South-West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-ACCOUNTS',
        name: 'Accounts location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['accounts'] },
        check: { type: 'zone-prefer', zones: ['N', 'NE', 'E'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Accounts and cash handling are commonly placed in the North, the direction of Kubera.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Locate the accounts room in the North.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-ELECTRICAL',
        name: 'Electrical or generator room location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['server', 'generator'] },
        check: { type: 'zone-prefer', zones: ['SE', 'NW'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Electrical rooms, generators and boilers carry the fire element and are commonly placed in the South-East.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Move electrical equipment rooms to the South-East.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-STORAGE',
        name: 'Goods storage location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['raw-material'] },
        check: { type: 'zone-prefer', zones: ['SW', 'S', 'W'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Raw material storage is commonly placed in the South-West, adding weight to that zone.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Store raw materials in the South-West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-FINISHED',
        name: 'Finished goods location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['finished-goods'] },
        check: { type: 'zone-prefer', zones: ['NW'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Finished goods are commonly stored in the North-West, the zone of movement, so they leave quickly.',
        basis: 'contemporary',
        source: DIKPALA_SOURCE,
        confidence: 'common',
        corrections: ['Store finished goods in the North-West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-CONFERENCE',
        name: 'Conference room location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['conference'] },
        check: { type: 'zone-prefer', zones: ['NW', 'W', 'N'] },
        severity: 'minor',
        severityReason: MINOR,
        explanation: 'Conference rooms are commonly placed in the North-West or West.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'varies',
        corrections: ['Locate the conference room in the North-West or West.'],
        remedies: [],
        exceptions: []
    },
    {
        id: 'COM-PRODUCTION',
        name: 'Production hall location',
        category: 'commercial',
        school: SCHOOL,
        subject: { kind: 'room', types: ['production'] },
        check: { type: 'zone-avoid', zones: ['NE'] },
        severity: 'moderate',
        severityReason: MODERATE,
        explanation: 'Heavy production areas are commonly kept out of the North-East.',
        basis: 'contemporary',
        source: CONTEMPORARY_SOURCE,
        confidence: 'common',
        corrections: ['Locate heavy production in the South, West or South-West.'],
        remedies: [],
        exceptions: []
    }
]

const RULE_INDEX = new Map(RULES.map(rule => [rule.id, rule]))

export const getRule = (id: string): RuleDef | null => RULE_INDEX.get(id) ?? null

export const SEVERITY_LABELS: Record<Severity, string> = {
    major: 'Major',
    moderate: 'Moderate',
    minor: 'Advisory'
}

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
    'widely-repeated': 'Widely repeated',
    common: 'Common',
    varies: 'Varies by school'
}

export const BASIS_LABELS: Record<VastuBasis, string> = {
    classical: 'Classical basis',
    contemporary: 'Contemporary practice',
    folk: 'Folk tradition',
    'feng-shui': 'Feng Shui crossover'
}
