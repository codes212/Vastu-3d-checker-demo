import type { RoomType } from '@/studio/model/types'

export type RoomCategory = 'residential' | 'service' | 'circulation' | 'commercial' | 'industrial' | 'outdoor'

export interface RoomTypeInfo {
    type: RoomType
    label: string
    defaultName: string
    category: RoomCategory
    fill: string
    floorMaterial: string
    wet?: boolean
    habitable?: boolean
}

export const ROOM_TYPES: RoomTypeInfo[] = [
    { type: 'living', label: 'Living room', defaultName: 'Living room', category: 'residential', fill: '#e9dcc3', floorMaterial: 'wood-oak', habitable: true },
    { type: 'kitchen', label: 'Kitchen', defaultName: 'Kitchen', category: 'service', fill: '#f1d4bf', floorMaterial: 'tile-beige', wet: true },
    { type: 'dining', label: 'Dining', defaultName: 'Dining', category: 'residential', fill: '#ecdfc5', floorMaterial: 'wood-oak', habitable: true },
    { type: 'master-bedroom', label: 'Master bedroom', defaultName: 'Master bedroom', category: 'residential', fill: '#dfd3e6', floorMaterial: 'wood-walnut', habitable: true },
    { type: 'bedroom', label: 'Bedroom', defaultName: 'Bedroom', category: 'residential', fill: '#e2dbea', floorMaterial: 'wood-teak', habitable: true },
    { type: 'kids-bedroom', label: "Children's bedroom", defaultName: "Children's room", category: 'residential', fill: '#dfe7d6', floorMaterial: 'wood-ash', habitable: true },
    { type: 'guest-bedroom', label: 'Guest bedroom', defaultName: 'Guest room', category: 'residential', fill: '#e3e1ec', floorMaterial: 'wood-teak', habitable: true },
    { type: 'toilet', label: 'Toilet', defaultName: 'Toilet', category: 'service', fill: '#cfe1e6', floorMaterial: 'tile-antiskid', wet: true },
    { type: 'bathroom', label: 'Bathroom', defaultName: 'Bathroom', category: 'service', fill: '#cde0e8', floorMaterial: 'tile-antiskid', wet: true },
    { type: 'puja', label: 'Puja room', defaultName: 'Puja room', category: 'residential', fill: '#f4e2a8', floorMaterial: 'marble-white' },
    { type: 'study', label: 'Study', defaultName: 'Study', category: 'residential', fill: '#dde4cf', floorMaterial: 'wood-oak', habitable: true },
    { type: 'store', label: 'Store room', defaultName: 'Store', category: 'service', fill: '#d9d2c4', floorMaterial: 'kota-stone' },
    { type: 'utility', label: 'Utility', defaultName: 'Utility', category: 'service', fill: '#d6dbd9', floorMaterial: 'tile-antiskid', wet: true },
    { type: 'staircase', label: 'Staircase', defaultName: 'Staircase', category: 'circulation', fill: '#d8d0c0', floorMaterial: 'granite-grey' },
    { type: 'balcony', label: 'Balcony', defaultName: 'Balcony', category: 'outdoor', fill: '#dde7d2', floorMaterial: 'tile-terracotta' },
    { type: 'foyer', label: 'Foyer', defaultName: 'Foyer', category: 'circulation', fill: '#ece4d4', floorMaterial: 'marble-beige' },
    { type: 'passage', label: 'Passage', defaultName: 'Passage', category: 'circulation', fill: '#eee8dc', floorMaterial: 'marble-beige' },
    { type: 'hall', label: 'Central hall', defaultName: 'Hall', category: 'circulation', fill: '#efe7d6', floorMaterial: 'marble-beige' },
    { type: 'garage', label: 'Garage or parking', defaultName: 'Parking', category: 'service', fill: '#d7d5d0', floorMaterial: 'concrete' },
    { type: 'courtyard', label: 'Courtyard', defaultName: 'Courtyard', category: 'outdoor', fill: '#e4ead8', floorMaterial: 'ground-paving' },
    { type: 'reception', label: 'Reception', defaultName: 'Reception', category: 'commercial', fill: '#e8e0cc', floorMaterial: 'marble-beige', habitable: true },
    { type: 'cabin', label: 'Owner cabin', defaultName: 'Owner cabin', category: 'commercial', fill: '#ddd4e4', floorMaterial: 'wood-walnut', habitable: true },
    { type: 'workstations', label: 'Workstations', defaultName: 'Workstations', category: 'commercial', fill: '#dfe5dc', floorMaterial: 'tile-grey', habitable: true },
    { type: 'conference', label: 'Conference room', defaultName: 'Conference', category: 'commercial', fill: '#e2dbe9', floorMaterial: 'wood-oak', habitable: true },
    { type: 'pantry', label: 'Pantry', defaultName: 'Pantry', category: 'commercial', fill: '#f0d6c1', floorMaterial: 'tile-beige', wet: true },
    { type: 'accounts', label: 'Accounts and cash', defaultName: 'Accounts', category: 'commercial', fill: '#e7e3c4', floorMaterial: 'tile-grey', habitable: true },
    { type: 'server', label: 'Server or electrical room', defaultName: 'Server room', category: 'commercial', fill: '#d4d6dc', floorMaterial: 'concrete' },
    { type: 'retail', label: 'Retail floor', defaultName: 'Shop floor', category: 'commercial', fill: '#ece2cf', floorMaterial: 'tile-white', habitable: true },
    { type: 'production', label: 'Production hall', defaultName: 'Production hall', category: 'industrial', fill: '#dad8d2', floorMaterial: 'concrete-polished' },
    { type: 'raw-material', label: 'Raw material store', defaultName: 'Raw material store', category: 'industrial', fill: '#d6cfc1', floorMaterial: 'concrete' },
    { type: 'finished-goods', label: 'Finished goods store', defaultName: 'Finished goods', category: 'industrial', fill: '#d3d7cf', floorMaterial: 'concrete' },
    { type: 'generator', label: 'Generator or boiler room', defaultName: 'Generator room', category: 'industrial', fill: '#e2cfc4', floorMaterial: 'concrete' },
    { type: 'security', label: 'Security cabin', defaultName: 'Security', category: 'industrial', fill: '#dcd9cf', floorMaterial: 'tile-grey' },
    { type: 'lobby', label: 'Lobby', defaultName: 'Lobby', category: 'circulation', fill: '#ebe3d2', floorMaterial: 'marble-beige' },
    { type: 'garden', label: 'Garden', defaultName: 'Garden', category: 'outdoor', fill: '#d8e6c8', floorMaterial: 'ground-grass' },
    { type: 'other', label: 'Other', defaultName: 'Room', category: 'residential', fill: '#e6e1d7', floorMaterial: 'tile-white' }
]

const ROOM_INDEX = new Map(ROOM_TYPES.map(info => [info.type, info]))

export const getRoomTypeInfo = (type: RoomType): RoomTypeInfo => ROOM_INDEX.get(type) ?? ROOM_TYPES[ROOM_TYPES.length - 1]

export const ROOM_TYPE_GROUPS: Array<{ label: string, types: RoomType[] }> = [
    { label: 'Living', types: ['living', 'dining', 'master-bedroom', 'bedroom', 'kids-bedroom', 'guest-bedroom', 'study', 'puja'] },
    { label: 'Service', types: ['kitchen', 'toilet', 'bathroom', 'store', 'utility', 'garage'] },
    { label: 'Circulation and outdoor', types: ['foyer', 'passage', 'hall', 'staircase', 'balcony', 'courtyard', 'garden', 'lobby'] },
    { label: 'Commercial', types: ['reception', 'cabin', 'workstations', 'conference', 'pantry', 'accounts', 'server', 'retail'] },
    { label: 'Industrial', types: ['production', 'raw-material', 'finished-goods', 'generator', 'security'] },
    { label: 'Other', types: ['other'] }
]
