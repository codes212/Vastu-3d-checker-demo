import type { ReactNode } from 'react'
import type { AssetCategory, AssetDef } from '@/studio/assets/types'

import { useMemo, useState } from 'react'
import { Info, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ASSET_CATEGORY_LABELS, assetsByCategory, searchAssets } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox } from '@/studio/geometry/polygon'
import { formatLength } from '@/studio/model/units'
import { actions } from '@/studio/store/actions'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { BASIS_LABELS } from '@/studio/vastu/rules'
import { AssetThumb } from '@/studio/ui/AssetThumb'
import { Badge, EmptyState, inputClass, Tooltip } from '@/studio/ui/primitives'

interface LibraryPanelProps {
    categories: AssetCategory[]
    vastu?: boolean
}

const placementPoint = () => {
    const state = useStudio.getState()
    const floor = getActiveFloor(state)
    const selectedRoom = state.selection.find(item => item.kind === 'room')
    const geometry = getFloorGeometry(floor)

    if (selectedRoom) {
        const room = geometry.rooms.get(selectedRoom.id)
        if (room?.polygon) return room.centroid
    }

    if (geometry.buildingBox) {
        const box = geometry.buildingBox
        return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
    }

    const plot = bbox(state.project.site.plot)
    return { x: (plot.minX + plot.maxX) / 2, y: (plot.minY + plot.maxY) / 2 }
}

const AssetCard = ({ asset, units }: { asset: AssetDef, units: Parameters<typeof formatLength>[1] }): ReactNode => {
    const place = () => {
        const point = placementPoint()
        actions.addObject(asset.id, point)
        useStudio.getState().setTool('select')
    }

    return (
        <div className='group relative'>
            <button
                type='button'
                draggable
                onDragStart={event => {
                    event.dataTransfer.setData('application/x-vastu-asset', asset.id)
                    event.dataTransfer.setData('text/plain', asset.name)
                    event.dataTransfer.effectAllowed = 'copy'
                    useStudio.getState().setDragAsset(asset.id)
                }}
                onDragEnd={() => useStudio.getState().setDragAsset(null)}
                onClick={place}
                className='flex w-full flex-col gap-1 rounded-lg p-1 text-left ring-1 ring-white/[0.06] transition-colors hover:bg-white/6 hover:ring-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
                aria-label={`${asset.name}. Click to place, or drag into the plan or 3D view.`}
            >
                <AssetThumb asset={asset} className='aspect-square w-full' />
                <span className='line-clamp-2 min-h-[2.4em] px-0.5 text-[11px] leading-tight text-[#e3dacb]'>{asset.name}</span>
                <span className='px-0.5 font-mono text-[9.5px] text-[#8d867a]'>{formatLength(asset.size.w, units)} × {formatLength(asset.size.d, units)}</span>
            </button>
            {asset.vastu && (
                <Tooltip
                    side='right'
                    content={(
                        <span className='block max-w-[240px]'>
                            <span className='block font-semibold text-[#f3c47a]'>{BASIS_LABELS[asset.vastu.basis]}</span>
                            <span className='mt-1 block'>{asset.vastu.guidance}</span>
                            <span className='mt-1 block text-[#a8a093]'>{asset.vastu.variance}</span>
                        </span>
                    )}
                >
                    <span tabIndex={0} className='absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-[#1c1b19]/80 text-[#f3c47a] opacity-80 ring-1 ring-white/10 group-hover:opacity-100' aria-label={`Vastu guidance for ${asset.name}`}>
                        <Info className='size-3' />
                    </span>
                </Tooltip>
            )}
        </div>
    )
}

export const LibraryPanel = ({ categories, vastu = false }: LibraryPanelProps): ReactNode => {
    const [query, setQuery] = useState('')
    const [category, setCategory] = useState<string>('all')
    const units = useStudio(state => state.project.units)
    const pool = useMemo(() => assetsByCategory(categories), [categories])
    const groups = useMemo(() => {
        const keys = vastu ? Array.from(new Set(pool.map(asset => asset.subcategory))) : categories.filter(entry => pool.some(asset => asset.category === entry))
        return keys
    }, [pool, categories, vastu])

    const filtered = useMemo(() => {
        const base = category === 'all' ? pool : pool.filter(asset => vastu ? asset.subcategory === category : asset.category === category)
        return searchAssets(query, base)
    }, [pool, category, query, vastu])

    const grouped = useMemo(() => {
        const map = new Map<string, AssetDef[]>()
        for (const asset of filtered) {
            const key = vastu ? asset.subcategory : ASSET_CATEGORY_LABELS[asset.category]
            map.set(key, [...(map.get(key) ?? []), asset])
        }
        return Array.from(map.entries())
    }, [filtered, vastu])

    return (
        <div className='flex flex-col'>
            <div className='sticky top-0 z-10 flex flex-col gap-2 border-b border-white/[0.06] bg-panel px-3 py-2.5'>
                <div className='relative'>
                    <Search className='pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-[#8d867a]' />
                    <input
                        type='search'
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                        placeholder={vastu ? 'Search remedies, paintings, yantras' : 'Search furniture and objects'}
                        aria-label='Search the library'
                        className={cn(inputClass, 'pl-7')}
                    />
                </div>
                <div className='flex flex-wrap gap-1'>
                    <button type='button' onClick={() => setCategory('all')} className={cn('rounded-full px-2 py-0.5 text-[10.5px] ring-1', category === 'all' ? 'bg-[#efe6d4] text-[#1c1b19] ring-transparent' : 'text-[#bdb4a5] ring-white/10 hover:text-white')}>All</button>
                    {groups.map(group => (
                        <button key={group} type='button' onClick={() => setCategory(group)} className={cn('rounded-full px-2 py-0.5 text-[10.5px] ring-1', category === group ? 'bg-[#efe6d4] text-[#1c1b19] ring-transparent' : 'text-[#bdb4a5] ring-white/10 hover:text-white')}>
                            {vastu ? group : ASSET_CATEGORY_LABELS[group as AssetCategory]}
                        </button>
                    ))}
                </div>
                {vastu && (
                    <p className='text-[10.5px] leading-snug text-[#8d867a]'>
                        Every object carries its traditional meaning, placement guidance and source. Guidance differs between schools; remedies never replace an architectural correction.
                    </p>
                )}
            </div>
            {!filtered.length && <EmptyState title='Nothing matches that search'>Try a shorter word, such as bed, horse or plant.</EmptyState>}
            {grouped.map(([group, assets]) => (
                <section key={group} className='px-3 pb-3 pt-2.5'>
                    <h3 className='mb-2 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#a8a093]'>
                        {group}
                        <Badge>{assets.length}</Badge>
                    </h3>
                    <div className='grid grid-cols-3 gap-1.5'>
                        {assets.map(asset => <AssetCard key={asset.id} asset={asset} units={units} />)}
                    </div>
                </section>
            ))}
            <p className='px-3 pb-4 text-[10.5px] leading-snug text-[#7d766b]'>
                Click an item to place it in the selected room or the centre of the floor, or drag it into the plan or the 3D view. All models are original procedural models; a licensed GLB can replace any of them.
            </p>
        </div>
    )
}
