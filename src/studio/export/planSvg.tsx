import type { ReactNode } from 'react'
import type { Floor, Project } from '@/studio/model/types'

import { analyseProject } from '@/studio/vastu/engine'
import { contentBounds, scaleRatio } from '@/studio/editor2d/view'
import {
    CANVAS_PAPER,
    DimensionsLayer,
    ObjectsLayer,
    PlotLayer,
    RoomsLayer,
    WallsLayer
} from '@/studio/editor2d/layers/PlanLayers'
import { VastuLayer } from '@/studio/editor2d/layers/VastuLayer'
import { formatLength } from '@/studio/model/units'

export interface PlanSvgOptions {
    width: number
    zones: boolean
    mandala: boolean
    devatas: boolean
    objects: boolean
    dimensions: boolean
    title?: string
    subtitle?: string
}

const NO_IDS: string[] = []

const PlanExport = ({ project, floor, options, width, height, view }: { project: Project, floor: Floor, options: PlanSvgOptions, width: number, height: number, view: { x: number, y: number, k: number } }): ReactNode => {
    const analysis = options.zones ? analyseProject(project) : null
    const zoneByRoom = analysis ? Object.fromEntries(floor.rooms.map(room => [room.id, analysis.rooms[room.id]?.zone ?? null])) : null
    const northAngle = project.site.northAngle
    const barCandidates = project.units === 'ft-in' || project.units === 'ft' ? [304.8, 609.6, 1524, 3048, 6096, 15240] : [500, 1000, 2000, 5000, 10000, 20000]
    const bar = barCandidates.find(value => value * view.k >= 90) ?? barCandidates[barCandidates.length - 1]

    return (
        <svg xmlns='http://www.w3.org/2000/svg' width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif" }}>
            <defs>
                <pattern id='vs-hatch' patternUnits='userSpaceOnUse' width={120} height={120} patternTransform='rotate(45)'>
                    <line x1={0} y1={0} x2={0} y2={120} stroke='#f5f1ea' strokeWidth={22} strokeOpacity={0.35} />
                </pattern>
                <pattern id='vs-unassigned' patternUnits='userSpaceOnUse' width={200} height={200} patternTransform='rotate(45)'>
                    <rect width={200} height={200} fill='#e6dfd2' fillOpacity={0.35} />
                    <line x1={0} y1={0} x2={0} y2={200} stroke='#b7aa95' strokeWidth={14} strokeOpacity={0.3} />
                </pattern>
                <marker id='vs-arrow' viewBox='0 0 10 10' refX={8} refY={5} markerWidth={7} markerHeight={7} orient='auto-start-reverse'>
                    <path d='M 0 0 L 10 5 L 0 10 z' fill='#3a332c' />
                </marker>
            </defs>
            <rect width={width} height={height} fill={CANVAS_PAPER} />
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                <PlotLayer project={project} k={view.k} showSetbacks />
                <RoomsLayer floor={floor} selection={[]} hover={null} highlightRooms={NO_IDS} k={view.k} units={project.units} showLabels zoneByRoom={zoneByRoom} mode='fill' />
                <VastuLayer project={project} floor={floor} k={view.k} showZones={options.zones} showMandala={options.mandala} showDevatas={options.devatas} showBrahmasthan={options.zones || options.mandala} highlightZone={null} />
                <WallsLayer floor={floor} selection={[]} hover={null} highlightOpenings={NO_IDS} k={view.k} units={project.units} showLengths />
                {options.objects && <ObjectsLayer floor={floor} selection={[]} hover={null} highlightObjects={NO_IDS} k={view.k} />}
                <RoomsLayer floor={floor} selection={[]} hover={null} highlightRooms={NO_IDS} k={view.k} units={project.units} showLabels zoneByRoom={zoneByRoom} mode='labels' />
                {options.dimensions && <DimensionsLayer floor={floor} selection={[]} k={view.k} units={project.units} />}
            </g>
            <g transform={`translate(${width - 70} 70)`}>
                <circle r={34} fill='#fbf8f2' stroke='#cdbfa8' />
                <g transform={`rotate(${northAngle})`}>
                    <path d='M 0 -26 L 7 4 L 0 0 L -7 4 Z' fill='#c0392b' />
                    <path d='M 0 26 L 7 -4 L 0 0 L -7 -4 Z' fill='#5a4f42' />
                    <text y={-30} textAnchor='middle' fontSize={11} fontWeight={700} fill='#c0392b' transform={`rotate(${-northAngle} 0 -30)`}>N</text>
                </g>
            </g>
            {options.title && (
                <g transform='translate(32 44)'>
                    <text fontSize={22} fontWeight={700} fill='#2b2723'>{options.title}</text>
                    {options.subtitle && <text y={24} fontSize={13} fill='#6b6257'>{options.subtitle}</text>}
                </g>
            )}
            <g transform={`translate(32 ${height - 40})`}>
                <rect width={bar * view.k} height={6} fill='#3a332c' />
                <text y={22} fontSize={11} fill='#3a332c'>{formatLength(bar, project.units)}</text>
                <text x={bar * view.k + 16} y={6} fontSize={11} fill='#6b6257'>{`Scale 1:${scaleRatio(view.k)} at 96 dpi`}</text>
            </g>
        </svg>
    )
}

export const renderPlanSvg = async (project: Project, floor: Floor, options: PlanSvgOptions): Promise<{ svg: string, width: number, height: number }> => {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const box = contentBounds(project, floor)
    const contentW = Math.max(1000, box.maxX - box.minX)
    const contentH = Math.max(1000, box.maxY - box.minY)
    const padding = 110
    const width = options.width
    const k = (width - padding * 2) / contentW
    const height = Math.round(contentH * k + padding * 2 + (options.title ? 40 : 0))
    const view = { k, x: padding - box.minX * k, y: padding + (options.title ? 40 : 0) - box.minY * k }
    const markup = renderToStaticMarkup(<PlanExport project={project} floor={floor} options={options} width={width} height={height} view={view} />)

    return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`, width, height }
}
