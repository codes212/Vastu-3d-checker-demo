import type { ReactNode } from 'react'

import { useStudio } from '@/studio/store/studio'
import { Dialog, Kbd } from '@/studio/ui/primitives'

const GROUPS: Array<{ title: string, items: Array<{ keys: string[], label: string }> }> = [
    {
        title: 'Tools',
        items: [
            { keys: ['V'], label: 'Select and move' },
            { keys: ['H'], label: 'Pan tool' },
            { keys: ['Space'], label: 'Hold and drag to pan' },
            { keys: ['L'], label: 'Draw walls' },
            { keys: ['B'], label: 'Draw a rectangular room' },
            { keys: ['P'], label: 'Draw a polygon room' },
            { keys: ['T'], label: 'Tag a room inside walls' },
            { keys: ['D'], label: 'Place a door' },
            { keys: ['N'], label: 'Place a window' },
            { keys: ['O'], label: 'Place an opening' },
            { keys: ['M'], label: 'Measure' }
        ]
    },
    {
        title: 'Objects',
        items: [
            { keys: ['W'], label: 'Move handles' },
            { keys: ['E'], label: 'Rotate handles' },
            { keys: ['R'], label: 'Resize handles' },
            { keys: ['Shift', 'R'], label: 'Rotate the selection by 90°' },
            { keys: ['Arrows'], label: 'Nudge (hold Shift for larger steps)' },
            { keys: ['Delete'], label: 'Delete the selection' },
            { keys: ['Ctrl', 'D'], label: 'Duplicate' },
            { keys: ['Ctrl', 'C'], label: 'Copy objects' },
            { keys: ['Ctrl', 'V'], label: 'Paste objects' },
            { keys: ['Ctrl', 'A'], label: 'Select every object on the floor' },
            { keys: ['Esc'], label: 'Cancel, then clear the selection' }
        ]
    },
    {
        title: 'Drawing',
        items: [
            { keys: ['0-9'], label: "Type an exact length while drawing, for example 12'6\" or 3.8m" },
            { keys: ['Enter'], label: 'Apply the typed length, or finish the chain' },
            { keys: ['Backspace'], label: 'Remove the last polygon point' },
            { keys: ['Shift'], label: 'Hold for a free angle while drawing or rotating' },
            { keys: ['Alt'], label: 'Hold to ignore snapping to walls and corners' },
            { keys: ['G'], label: 'Snapping on or off' }
        ]
    },
    {
        title: 'Views',
        items: [
            { keys: ['2'], label: '2D plan' },
            { keys: ['3'], label: '3D model' },
            { keys: ['4'], label: 'Split view' },
            { keys: ['F'], label: 'Fit the whole plan' },
            { keys: ['Z'], label: 'Vastu zones overlay on or off' },
            { keys: ['W', 'A', 'S', 'D'], label: 'Walk in walkthrough mode (Shift to run, Esc to leave)' }
        ]
    },
    {
        title: 'Project',
        items: [
            { keys: ['Ctrl', 'Z'], label: 'Undo' },
            { keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo' },
            { keys: ['Ctrl', 'S'], label: 'Save' },
            { keys: ['?'], label: 'This list' }
        ]
    }
]

export const ShortcutsDialog = (): ReactNode => {
    const close = useStudio(state => state.closeDialog)

    return (
        <Dialog open onClose={close} width='lg' title='Keyboard shortcuts' description='On a Mac, use Cmd wherever Ctrl is shown.'>
            <div className='grid gap-x-8 gap-y-5 sm:grid-cols-2'>
                {GROUPS.map(group => (
                    <section key={group.title}>
                        <h3 className='mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#a8a093]'>{group.title}</h3>
                        <ul className='flex flex-col'>
                            {group.items.map(item => (
                                <li key={item.label} className='flex items-center justify-between gap-3 border-b border-white/[0.05] py-1.5 text-[12px] text-[#e3dacb]'>
                                    <span className='min-w-0'>{item.label}</span>
                                    <span className='flex shrink-0 items-center gap-0.5'>
                                        {item.keys.map(key => <Kbd key={key}>{key}</Kbd>)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </Dialog>
    )
}
