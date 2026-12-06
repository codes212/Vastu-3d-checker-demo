import type { ReactNode } from 'react'
import type { Tool, TransformMode } from '@/studio/store/studio'

import {
    BrickWall,
    DoorOpen,
    Hand,
    Maximize2,
    MousePointer2,
    Move,
    PanelTop,
    Pentagon,
    RotateCw,
    Ruler,
    SquareDashed
} from 'lucide-react'
import { useStudio } from '@/studio/store/studio'
import { IconButton } from '@/studio/ui/primitives'

const TOOLS: Array<{ id: Tool, label: string, shortcut: string, icon: ReactNode }> = [
    { id: 'select', label: 'Select and move', shortcut: 'V', icon: <MousePointer2 className='size-4' /> },
    { id: 'pan', label: 'Pan', shortcut: 'H', icon: <Hand className='size-4' /> },
    { id: 'wall', label: 'Draw walls', shortcut: 'L', icon: <BrickWall className='size-4' /> },
    { id: 'room', label: 'Rectangular room', shortcut: 'B', icon: <SquareDashed className='size-4' /> },
    { id: 'polygon', label: 'Shaped room', shortcut: 'P', icon: <Pentagon className='size-4' /> },
    { id: 'door', label: 'Door', shortcut: 'D', icon: <DoorOpen className='size-4' /> },
    { id: 'window', label: 'Window', shortcut: 'N', icon: <PanelTop className='size-4' /> },
    { id: 'measure', label: 'Measure', shortcut: 'M', icon: <Ruler className='size-4' /> }
]

const MODES: Array<{ id: TransformMode, label: string, shortcut: string, icon: ReactNode }> = [
    { id: 'move', label: 'Move handles', shortcut: 'W', icon: <Move className='size-4' /> },
    { id: 'rotate', label: 'Rotate handles', shortcut: 'E', icon: <RotateCw className='size-4' /> },
    { id: 'resize', label: 'Resize handles', shortcut: 'R', icon: <Maximize2 className='size-4' /> }
]

/** Floating tool strip on the plan, mirroring the Build panel tools and the object handle modes. */
export const CanvasTools = (): ReactNode => {
    const tool = useStudio(state => state.tool)
    const mode = useStudio(state => state.transformMode)
    const state = useStudio.getState()

    return (
        <div className='absolute left-3 top-14 z-10 flex flex-col gap-0.5 rounded-lg bg-[#1c1b19]/90 p-1 shadow-lg ring-1 ring-black/30 backdrop-blur' role='toolbar' aria-label='Plan tools' aria-orientation='vertical'>
            {TOOLS.map(item => (
                <IconButton key={item.id} label={item.label} shortcut={item.shortcut} tooltipSide='right' size='sm' active={tool === item.id} onClick={() => state.setTool(item.id)}>
                    {item.icon}
                </IconButton>
            ))}
            <div className='mx-1 my-0.5 h-px bg-white/10' />
            {MODES.map(item => (
                <IconButton key={item.id} label={item.label} shortcut={item.shortcut} tooltipSide='right' size='sm' active={mode === item.id} onClick={() => state.setTransformMode(item.id)}>
                    {item.icon}
                </IconButton>
            ))}
        </div>
    )
}
