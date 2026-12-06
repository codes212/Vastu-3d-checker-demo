import type { Direction8, ObjectSize } from '@/studio/model/types'

export type AssetCategory = 'furniture' | 'kitchen' | 'bath' | 'vastu' | 'decor' | 'lighting' | 'landscape' | 'structure' | 'commercial'

export type AssetMount = 'floor' | 'wall' | 'ceiling' | 'outdoor' | 'roof'

export type PlanStyle =
    | 'bed'
    | 'sofa'
    | 'sofa-l'
    | 'armchair'
    | 'table'
    | 'table-round'
    | 'chair'
    | 'desk'
    | 'cabinet'
    | 'wardrobe'
    | 'shelf'
    | 'counter'
    | 'stove'
    | 'sink'
    | 'fridge'
    | 'washer'
    | 'wc'
    | 'basin'
    | 'shower'
    | 'bathtub'
    | 'plant'
    | 'tree'
    | 'wall-item'
    | 'statue'
    | 'symbol'
    | 'water'
    | 'lamp'
    | 'rug'
    | 'stairs'
    | 'column'
    | 'tank'
    | 'strip'
    | 'pyramid'
    | 'car'
    | 'mandir'
    | 'bench'
    | 'pool'
    | 'lawn'
    | 'path'
    | 'machine'
    | 'generic'

export type VastuBasis = 'classical' | 'contemporary' | 'folk' | 'feng-shui'

export interface AssetVastu {
    interpretation: string
    guidance: string
    preferred?: Direction8[]
    avoid?: Direction8[]
    basis: VastuBasis
    source: string
    variance: string
    warnings?: string[]
    scope?: 'building' | 'room' | 'wall'
}

export interface MaterialSlot {
    id: string
    label: string
    color: string
}

export interface AssetDef {
    id: string
    name: string
    category: AssetCategory
    subcategory: string
    tags: string[]
    mount: AssetMount
    size: ObjectSize
    elevation?: number
    resizable: { w: boolean, d: boolean, h: boolean }
    slots: MaterialSlot[]
    builder: string
    plan: PlanStyle
    variant?: string
    model?: { url: string, scale?: number } | null
    license: string
    description: string
    keywords?: string[]
    vastu?: AssetVastu
}

export const ORIGINAL_LICENSE = 'Original procedural model built for this studio (free to use, no attribution required). Replace with a licensed GLB by setting model.url.'
