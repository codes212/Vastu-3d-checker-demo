import type { ErrorInfo, ReactNode } from 'react'

import { Component } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'

interface ViewBoundaryProps {
    name: string
    children: ReactNode
}

interface ViewBoundaryState {
    error: Error | null
    attempt: number
}

/** Keeps a failure inside one view (plan or 3D) from taking down the rest of the studio. */
export class ViewBoundary extends Component<ViewBoundaryProps, ViewBoundaryState> {
    state: ViewBoundaryState = { error: null, attempt: 0 }

    static getDerivedStateFromError(error: Error): Partial<ViewBoundaryState> {
        return { error }
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error(`The ${this.props.name} stopped working:`, error, info.componentStack)
    }

    render(): ReactNode {
        if (!this.state.error) return <div key={this.state.attempt} className='h-full w-full'>{this.props.children}</div>

        return (
            <div className='flex h-full w-full flex-col items-center justify-center gap-3 bg-[#2a2723] p-6 text-center text-[#efe6d4]'>
                <TriangleAlert className='size-6 text-[#e3b341]' />
                <p className='text-[13px] font-medium'>The {this.props.name} hit a problem and was paused.</p>
                <p className='max-w-sm text-[11.5px] leading-snug text-[#a8a093]'>Your design is safe. Undo the last change or reload this view to continue.</p>
                <button
                    type='button'
                    onClick={() => this.setState(current => ({ error: null, attempt: current.attempt + 1 }))}
                    className='inline-flex h-8 items-center gap-1.5 rounded-md bg-white/10 px-3 text-[12px] font-medium ring-1 ring-white/15 hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#e0a043]'
                >
                    <RotateCcw className='size-3.5' />
                    Reload this view
                </button>
            </div>
        )
    }
}
