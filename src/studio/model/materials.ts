export type MaterialCategory = 'paint' | 'wood' | 'tile' | 'stone' | 'concrete' | 'wallpaper' | 'ground' | 'metal' | 'fabric'

export type TextureKind =
    | 'none'
    | 'planks'
    | 'herringbone'
    | 'tiles'
    | 'checker'
    | 'marble'
    | 'granite'
    | 'concrete'
    | 'brick'
    | 'damask'
    | 'stripes'
    | 'botanical'
    | 'grass'
    | 'paving'
    | 'encaustic'
    | 'cladding'
    | 'soil'

export interface MaterialPreset {
    id: string
    name: string
    category: MaterialCategory
    color: string
    accent?: string
    roughness: number
    metalness: number
    texture: TextureKind
    tile: number
    surfaces: Array<'wall' | 'floor' | 'ceiling' | 'ground'>
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
    { id: 'paint-ivory', name: 'Ivory paint', category: 'paint', color: '#f2ead9', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall', 'ceiling'] },
    { id: 'paint-white', name: 'Soft white paint', category: 'paint', color: '#f7f5f0', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall', 'ceiling'] },
    { id: 'paint-cream', name: 'Cream paint', category: 'paint', color: '#efe2c6', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall', 'ceiling'] },
    { id: 'paint-sand', name: 'Sand paint', category: 'paint', color: '#e3d3b5', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-saffron', name: 'Saffron paint', category: 'paint', color: '#e7a948', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-terracotta', name: 'Terracotta paint', category: 'paint', color: '#c9734f', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-sage', name: 'Sage paint', category: 'paint', color: '#a9b79a', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-mint', name: 'Mint paint', category: 'paint', color: '#cde3d3', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-sky', name: 'Sky paint', category: 'paint', color: '#bfd6e8', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-lavender', name: 'Lavender paint', category: 'paint', color: '#cfc7e2', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-blush', name: 'Blush paint', category: 'paint', color: '#ebcfc7', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-lemon', name: 'Lemon paint', category: 'paint', color: '#f1d98a', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'paint-grey', name: 'Warm grey paint', category: 'paint', color: '#c9c6c0', roughness: 0.9, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall', 'ceiling'] },
    { id: 'paint-charcoal', name: 'Charcoal paint', category: 'paint', color: '#4a4743', roughness: 0.85, metalness: 0, texture: 'none', tile: 1, surfaces: ['wall'] },
    { id: 'wood-oak', name: 'Oak planks', category: 'wood', color: '#b88a5a', accent: '#8c6239', roughness: 0.7, metalness: 0, texture: 'planks', tile: 2.4, surfaces: ['floor', 'wall', 'ceiling'] },
    { id: 'wood-walnut', name: 'Walnut planks', category: 'wood', color: '#6e4b33', accent: '#4a3020', roughness: 0.65, metalness: 0, texture: 'planks', tile: 2.4, surfaces: ['floor', 'wall', 'ceiling'] },
    { id: 'wood-teak', name: 'Teak planks', category: 'wood', color: '#9a6b3f', accent: '#6d4523', roughness: 0.65, metalness: 0, texture: 'planks', tile: 2.4, surfaces: ['floor', 'wall', 'ceiling'] },
    { id: 'wood-ash', name: 'Ash planks', category: 'wood', color: '#d2b993', accent: '#b39669', roughness: 0.7, metalness: 0, texture: 'planks', tile: 2.4, surfaces: ['floor', 'wall'] },
    { id: 'wood-herringbone', name: 'Herringbone parquet', category: 'wood', color: '#a87b50', accent: '#7f5733', roughness: 0.65, metalness: 0, texture: 'herringbone', tile: 1.2, surfaces: ['floor'] },
    { id: 'tile-white', name: 'White vitrified tile', category: 'tile', color: '#ecebe6', accent: '#cfccc4', roughness: 0.35, metalness: 0, texture: 'tiles', tile: 1.2, surfaces: ['floor', 'wall'] },
    { id: 'tile-beige', name: 'Beige vitrified tile', category: 'tile', color: '#dccbae', accent: '#bfae90', roughness: 0.35, metalness: 0, texture: 'tiles', tile: 1.2, surfaces: ['floor', 'wall'] },
    { id: 'tile-grey', name: 'Grey porcelain tile', category: 'tile', color: '#a9a6a0', accent: '#8b8882', roughness: 0.4, metalness: 0, texture: 'tiles', tile: 1.2, surfaces: ['floor', 'wall'] },
    { id: 'tile-terracotta', name: 'Terracotta tile', category: 'tile', color: '#b5694a', accent: '#8f4e33', roughness: 0.8, metalness: 0, texture: 'tiles', tile: 0.6, surfaces: ['floor', 'ground'] },
    { id: 'tile-antiskid', name: 'Anti-skid tile', category: 'tile', color: '#bdb6aa', accent: '#9d968a', roughness: 0.85, metalness: 0, texture: 'tiles', tile: 0.6, surfaces: ['floor'] },
    { id: 'tile-checker', name: 'Checkerboard tile', category: 'tile', color: '#ece8df', accent: '#2f2d2a', roughness: 0.4, metalness: 0, texture: 'checker', tile: 0.6, surfaces: ['floor'] },
    { id: 'tile-encaustic', name: 'Encaustic cement tile', category: 'tile', color: '#e6dccb', accent: '#3f5f6f', roughness: 0.6, metalness: 0, texture: 'encaustic', tile: 0.8, surfaces: ['floor', 'wall'] },
    { id: 'marble-white', name: 'White marble', category: 'stone', color: '#eeeae3', accent: '#b8b2a8', roughness: 0.25, metalness: 0, texture: 'marble', tile: 1.6, surfaces: ['floor', 'wall'] },
    { id: 'marble-beige', name: 'Beige marble', category: 'stone', color: '#e1d2b8', accent: '#b49d78', roughness: 0.25, metalness: 0, texture: 'marble', tile: 1.6, surfaces: ['floor', 'wall'] },
    { id: 'granite-black', name: 'Black granite', category: 'stone', color: '#2f2e2c', accent: '#77736c', roughness: 0.3, metalness: 0, texture: 'granite', tile: 1, surfaces: ['floor', 'wall'] },
    { id: 'granite-grey', name: 'Grey granite', category: 'stone', color: '#8d8a85', accent: '#4f4c48', roughness: 0.35, metalness: 0, texture: 'granite', tile: 1, surfaces: ['floor', 'wall', 'ground'] },
    { id: 'kota-stone', name: 'Kota stone', category: 'stone', color: '#7f8a7a', accent: '#66705f', roughness: 0.55, metalness: 0, texture: 'tiles', tile: 1.2, surfaces: ['floor', 'ground'] },
    { id: 'sandstone', name: 'Sandstone', category: 'stone', color: '#d8b98a', accent: '#bf9d6c', roughness: 0.85, metalness: 0, texture: 'cladding', tile: 1.2, surfaces: ['wall', 'floor', 'ground'] },
    { id: 'concrete', name: 'Exposed concrete', category: 'concrete', color: '#a5a29c', accent: '#8a8781', roughness: 0.9, metalness: 0, texture: 'concrete', tile: 2, surfaces: ['wall', 'floor', 'ceiling', 'ground'] },
    { id: 'concrete-polished', name: 'Polished concrete', category: 'concrete', color: '#b9b6af', accent: '#a09d96', roughness: 0.45, metalness: 0, texture: 'concrete', tile: 2, surfaces: ['floor'] },
    { id: 'brick-exposed', name: 'Exposed brick', category: 'wallpaper', color: '#a65a3f', accent: '#d8cfc2', roughness: 0.9, metalness: 0, texture: 'brick', tile: 1, surfaces: ['wall'] },
    { id: 'stone-cladding', name: 'Stone cladding', category: 'wallpaper', color: '#b3a58f', accent: '#7d705d', roughness: 0.9, metalness: 0, texture: 'cladding', tile: 1.2, surfaces: ['wall'] },
    { id: 'wallpaper-damask', name: 'Damask wallpaper', category: 'wallpaper', color: '#efe4cf', accent: '#c9b48a', roughness: 0.85, metalness: 0, texture: 'damask', tile: 0.6, surfaces: ['wall'] },
    { id: 'wallpaper-stripes', name: 'Pinstripe wallpaper', category: 'wallpaper', color: '#e9e2d4', accent: '#c7b99c', roughness: 0.85, metalness: 0, texture: 'stripes', tile: 0.5, surfaces: ['wall'] },
    { id: 'wallpaper-botanical', name: 'Botanical wallpaper', category: 'wallpaper', color: '#dfe6d6', accent: '#6f8f63', roughness: 0.85, metalness: 0, texture: 'botanical', tile: 0.8, surfaces: ['wall'] },
    { id: 'ground-grass', name: 'Lawn grass', category: 'ground', color: '#6f9a4f', accent: '#557d3a', roughness: 1, metalness: 0, texture: 'grass', tile: 2, surfaces: ['ground'] },
    { id: 'ground-soil', name: 'Garden soil', category: 'ground', color: '#8a6c4f', accent: '#6c5039', roughness: 1, metalness: 0, texture: 'soil', tile: 2, surfaces: ['ground'] },
    { id: 'ground-paving', name: 'Stone paving', category: 'ground', color: '#b8b1a5', accent: '#8f887c', roughness: 0.9, metalness: 0, texture: 'paving', tile: 1.5, surfaces: ['ground', 'floor'] }
]

const PRESET_INDEX = new Map(MATERIAL_PRESETS.map(preset => [preset.id, preset]))

export const getMaterialPreset = (id: string | null | undefined): MaterialPreset | null => {
    if (!id) return null
    return PRESET_INDEX.get(id) ?? null
}

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
    paint: 'Paint',
    wood: 'Wood',
    tile: 'Tiles',
    stone: 'Stone',
    concrete: 'Concrete',
    wallpaper: 'Wallpaper and cladding',
    ground: 'Ground',
    metal: 'Metal',
    fabric: 'Fabric'
}

export const PAINT_SWATCHES: string[] = [
    '#f7f5f0',
    '#f2ead9',
    '#efe2c6',
    '#e3d3b5',
    '#f1d98a',
    '#e7a948',
    '#c9734f',
    '#b9564a',
    '#ebcfc7',
    '#cfc7e2',
    '#bfd6e8',
    '#7fa6cc',
    '#cde3d3',
    '#a9b79a',
    '#8fb27a',
    '#c9c6c0',
    '#8a6a4e',
    '#4a4743'
]
