import type { ReactNode } from 'react'

import { Magnet, MousePointer2, Ruler } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getAsset } from '@/studio/assets/catalog'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { formatArea, formatLength, gridPresets } from '@/studio/model/units'
import { getActiveFloor, useActiveFloor, useStudio } from '@/studio/store/studio'
import { scaleRatio } from '@/studio/editor2d/view'
import { wallLength } from '@/studio/geometry/walls'

const SelectionSummary = (): ReactNode => {
    const selection = useStudio(state => state.selection)
    const floor = useActiveFloor()
    const units = useStudio(state => state.project.units)

    if (!selection.length) return <span className='text-[#7d766b]'>Nothing selected</span>
    if (selection.length > 1) return <span>{selection.length} items selected</span>

    const item = selection[0]

    if (item.kind === 'object') {
        const object = floor.objects.find(entry => entry.id === item.id)
        if (!object) return null
        return <span>{object.name}: {formatLength(object.size.w, units)} × {formatLength(object.size.d, units)}, {Math.round(object.rotation)}°</span>
    }

    if (item.kind === 'wall') {
        const wall = floor.walls.find(entry => entry.id === item.id)
        if (!wall) return null
        return <span>Wall: {formatLength(wallLength(wall), units)} long, {formatLength(wall.thickness, units)} thick</span>
    }

    if (item.kind === 'room') {
        const room = floor.rooms.find(entry => entry.id === item.id)
        const geometry = getFloorGeometry(floor).rooms.get(item.id)
        if (!room) return null
        return <span>{room.name}: {geometry?.polygon ? formatArea(geometry.area, units) : 'not enclosed'}</span>
    }

    if (item.kind === 'opening') {
        const opening = floor.openings.find(entry => entry.id === item.id)
        if (!opening) return null
        return <span>{opening.kind === 'window' ? 'Window' : opening.kind === 'gate' ? 'Gate' : opening.isMainEntrance ? 'Main entrance' : 'Door'}: {formatLength(opening.width, units)} wide</span>
    }

    return <span>Dimension</span>
}

export const StatusBar = (): ReactNode => {
    const pointer = useStudio(state => state.pointerWorld)
    const zoom = useStudio(state => state.zoom2d)
    const units = useStudio(state => state.project.units)
    const gridSize = useStudio(state => state.gridSize)
    const snap = useStudio(state => state.snap)
    const angleSnap = useStudio(state => state.angleSnap)
    const floorName = useStudio(state => getActiveFloor(state).name)
    const tool = useStudio(state => state.tool)
    const objectCount = useActiveFloor().objects.length
    const state = useStudio.getState()
    const presets = gridPresets(units)

    return (
        <footer className='flex h-7 shrink-0 items-center gap-4 overflow-x-auto border-t border-black/40 bg-chrome px-3 text-[11px] text-[#b5ad9f] no-scrollbar'>
            <span className='flex items-center gap-1.5 whitespace-nowrap'>
                <Ruler className='size-3.5 text-[#8d867a]' />
                1:{scaleRatio(zoom).toLocaleString('en-US')}
            </span>
            <span className='whitespace-nowrap font-mono'>
                {pointer ? `X ${formatLength(pointer.x, units)}  Y ${formatLength(pointer.y, units)}` : 'X -  Y -'}
            </span>
            <span className='flex min-w-0 items-center gap-1.5 whitespace-nowrap'>
                <MousePointer2 className='size-3.5 text-[#8d867a]' />
                <SelectionSummary />
            </span>
            <span className='whitespace-nowrap'>{floorName}</span>
            <span className='whitespace-nowrap'>{objectCount} objects</span>
            <span className='hidden whitespace-nowrap capitalize md:inline'>Tool: {tool}</span>
            <div className='flex-1' />
            <span className='whitespace-nowrap'>Zoom {Math.round((zoom / (96 / 25.4 / 100)) * 100)}%</span>
            <label className='flex items-center gap-1.5 whitespace-nowrap'>
                <span>Grid</span>
                <select
                    aria-label='Grid size'
                    value={presets.find(preset => Math.abs(preset.size - gridSize) < 0.5)?.size ?? gridSize}
                    onChange={event => state.setGrid({ gridSize: Number(event.target.value) })}
                    className='h-5 rounded border border-white/10 bg-black/30 px-1 text-[11px] text-[#efe6d4] outline-none focus:border-[#e0a043]/70'
                >
                    {presets.map(preset => <option key={preset.label} value={preset.size}>{preset.label}</option>)}
                </select>
            </label>
            <button
                type='button'
                onClick={() => state.setGrid({ snap: !snap })}
                className={cn('flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-white/8', snap ? 'text-[#f3c47a]' : 'text-[#7d766b]')}
                aria-pressed={snap}
                title='Snap to grid and geometry (G)'
            >
                <Magnet className='size-3.5' />
                Snap {snap ? 'on' : 'off'}
            </button>
            <button
                type='button'
                onClick={() => state.setGrid({ angleSnap: !angleSnap })}
                className={cn('whitespace-nowrap rounded px-1.5 py-0.5 hover:bg-white/8', angleSnap ? 'text-[#f3c47a]' : 'text-[#7d766b]')}
                aria-pressed={angleSnap}
                title='Snap angles to 15 degree steps (hold Shift to override)'
            >
                15° {angleSnap ? 'on' : 'off'}
            </button>
        </footer>
    )
}

export const assetName = (assetId: string): string => getAsset(assetId)?.name ?? assetId
