import type { ReactNode } from 'react'
import type { PlanStyle } from '@/studio/assets/types'

export const INK = '#3a332c'
export const PAPER = '#fbf8f2'

const clampByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

/** Mixes a hex colour towards white by the given amount (0 keeps it, 1 is white). */
export const tint = (hex: string, amount: number): string => {
    const clean = hex.replace('#', '')
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean
    const r = parseInt(full.slice(0, 2), 16)
    const g = parseInt(full.slice(2, 4), 16)
    const b = parseInt(full.slice(4, 6), 16)

    if ([r, g, b].some(Number.isNaN)) return PAPER

    const mix = (c: number) => clampByte(c + (255 - c) * amount)

    return `#${[mix(r), mix(g), mix(b)].map(c => c.toString(16).padStart(2, '0')).join('')}`
}

export const shade = (hex: string, amount: number): string => {
    const clean = hex.replace('#', '')
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean
    const r = parseInt(full.slice(0, 2), 16)
    const g = parseInt(full.slice(2, 4), 16)
    const b = parseInt(full.slice(4, 6), 16)

    if ([r, g, b].some(Number.isNaN)) return INK

    const mix = (c: number) => clampByte(c * (1 - amount))

    return `#${[mix(r), mix(g), mix(b)].map(c => c.toString(16).padStart(2, '0')).join('')}`
}

const line = { stroke: INK, strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }
const thin = { stroke: INK, strokeWidth: 0.6, vectorEffect: 'non-scaling-stroke' as const, fill: 'none', strokeOpacity: 0.7 }

interface SymbolProps {
    style: PlanStyle
    variant?: string
    w: number
    d: number
    primary: string
    secondary?: string
}

const rect = (x: number, y: number, w: number, h: number, fill: string, extra: Record<string, unknown> = {}, radius = 0): ReactNode => (
    <rect x={x} y={y} width={Math.max(1, w)} height={Math.max(1, h)} rx={radius} fill={fill} {...line} {...extra} style={{ fill }} />
)

export const PlanSymbol = ({ style, variant, w, d, primary, secondary }: SymbolProps): ReactNode => {
    const hw = w / 2
    const hd = d / 2
    const soft = tint(primary, 0.55)
    const softer = tint(primary, 0.75)

    switch (style) {
        case 'bed': {
            const pillows = w > 1300 ? 2 : 1
            const pillowW = (w - 160) / pillows - 40
            return (
                <g>
                    {rect(-hw, -hd, w, d, PAPER)}
                    {rect(-hw, -hd, w, d * 0.07, tint(primary, 0.35))}
                    {Array.from({ length: pillows }, (_, i) => rect(-hw + 80 + i * (pillowW + 40) + 20, -hd + d * 0.1, pillowW, d * 0.13, '#ffffff', {}, 60))}
                    {rect(-hw + 30, -hd + d * 0.32, w - 60, d * 0.66, softer)}
                    <path d={`M ${-hw + 30} ${-hd + d * 0.44} L ${hw - 30} ${-hd + d * 0.44}`} {...thin} />
                    <path d={`M ${hw - 30} ${-hd + d * 0.32} L ${hw - w * 0.28} ${-hd + d * 0.44}`} {...thin} />
                </g>
            )
        }

        case 'sofa':
        case 'armchair': {
            const arm = Math.min(w * 0.14, 220)
            const back = d * 0.24
            const seats = style === 'armchair' ? 1 : Math.max(1, Math.round((w - arm * 2) / 700))
            const seatW = (w - arm * 2) / seats
            return (
                <g>
                    {rect(-hw, -hd, w, d, soft, {}, 60)}
                    {rect(-hw, -hd, w, back, tint(primary, 0.4), {}, 50)}
                    {rect(-hw, -hd, arm, d, tint(primary, 0.4), {}, 50)}
                    {rect(hw - arm, -hd, arm, d, tint(primary, 0.4), {}, 50)}
                    {Array.from({ length: seats - 1 }, (_, i) => (
                        <path key={i} d={`M ${-hw + arm + seatW * (i + 1)} ${-hd + back} L ${-hw + arm + seatW * (i + 1)} ${hd}`} {...thin} />
                    ))}
                </g>
            )
        }

        case 'sofa-l': {
            const mainDepth = Math.min(d, 950)
            const chaiseW = Math.min(w * 0.38, 900)
            const back = Math.min(220, mainDepth * 0.24)
            return (
                <g>
                    <path d={`M ${-hw} ${-hd} L ${hw} ${-hd} L ${hw} ${hd} L ${hw - chaiseW} ${hd} L ${hw - chaiseW} ${-hd + mainDepth} L ${-hw} ${-hd + mainDepth} Z`} fill={soft} {...line} style={{ fill: soft }} />
                    {rect(-hw, -hd, w, back, tint(primary, 0.4), {}, 40)}
                    {rect(-hw, -hd, 200, mainDepth, tint(primary, 0.4), {}, 40)}
                    {rect(hw - 200, -hd, 200, d, tint(primary, 0.4), {}, 40)}
                    <path d={`M ${hw - chaiseW} ${-hd + back} L ${hw - chaiseW} ${-hd + mainDepth}`} {...thin} />
                    <path d={`M ${-hw + 200 + (w - 200 - chaiseW) / 2} ${-hd + back} L ${-hw + 200 + (w - 200 - chaiseW) / 2} ${-hd + mainDepth}`} {...thin} />
                </g>
            )
        }

        case 'table': {
            if (variant === '4' || variant === '6' || variant === '8') {
                const seats = Number(variant)
                const chair = 440
                const tw = w - (seats >= 6 ? chair * 0.6 : chair * 0.2) * 2
                const td = d - chair * 1.5
                const perSide = Math.floor(seats / 2)
                const items: ReactNode[] = []

                for (let i = 0; i < perSide; i++) {
                    const x = -tw / 2 + (tw / perSide) * (i + 0.5) - chair / 2
                    items.push(<g key={`t${i}`}>{rect(x, -hd, chair, chair * 0.9, tint(secondary ?? primary, 0.5), {}, 40)}</g>)
                    items.push(<g key={`b${i}`}>{rect(x, hd - chair * 0.9, chair, chair * 0.9, tint(secondary ?? primary, 0.5), {}, 40)}</g>)
                }

                return (
                    <g>
                        {items}
                        {rect(-tw / 2, -td / 2, tw, td, tint(primary, 0.45), {}, 30)}
                    </g>
                )
            }

            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5), {}, 20)}
                    {rect(-hw + 40, -hd + 40, w - 80, d - 80, 'none', thin, 12)}
                </g>
            )
        }

        case 'table-round':
            return (
                <g>
                    <ellipse cx={0} cy={0} rx={hw} ry={hd} fill={tint(primary, 0.5)} {...line} style={{ fill: tint(primary, 0.5) }} />
                    <ellipse cx={0} cy={0} rx={hw * 0.75} ry={hd * 0.75} {...thin} />
                </g>
            )

        case 'chair':
            return (
                <g>
                    {rect(-hw, -hd, w, d, soft, {}, 50)}
                    {rect(-hw, -hd, w, d * 0.2, tint(primary, 0.35), {}, 40)}
                </g>
            )

        case 'desk':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5), {}, 15)}
                    {rect(hw - Math.min(450, w * 0.3), -hd + 30, Math.min(420, w * 0.3) - 30, d - 60, 'none', thin)}
                    <circle cx={-w * 0.1} cy={hd + 250} r={230} fill={tint(secondary ?? '#555555', 0.6)} {...thin} strokeDasharray='40 30' style={{ fill: 'none' }} />
                </g>
            )

        case 'cabinet': {
            const doors = Math.max(1, Math.round(w / 500))
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    <path d={`M ${-hw} ${hd - 30} L ${hw} ${hd - 30}`} {...thin} />
                    {Array.from({ length: doors - 1 }, (_, i) => (
                        <path key={i} d={`M ${-hw + (w / doors) * (i + 1)} ${-hd} L ${-hw + (w / doors) * (i + 1)} ${hd}`} {...thin} />
                    ))}
                </g>
            )
        }

        case 'wardrobe': {
            const doors = Math.max(2, Math.round(w / 600))
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    <path d={`M ${-hw} ${-hd} L ${hw} ${hd} M ${hw} ${-hd} L ${-hw} ${hd}`} {...thin} />
                    {Array.from({ length: doors - 1 }, (_, i) => (
                        <path key={i} d={`M ${-hw + (w / doors) * (i + 1)} ${hd - 60} L ${-hw + (w / doors) * (i + 1)} ${hd}`} {...line} />
                    ))}
                </g>
            )
        }

        case 'shelf': {
            const shelves = Math.max(3, Math.round(w / 220))
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.55))}
                    {Array.from({ length: shelves - 1 }, (_, i) => (
                        <path key={i} d={`M ${-hw + (w / shelves) * (i + 1)} ${-hd} L ${-hw + (w / shelves) * (i + 1)} ${hd}`} {...thin} />
                    ))}
                </g>
            )
        }

        case 'counter': {
            if (variant === 'corner') {
                const depth = 600
                return (
                    <g>
                        <path d={`M ${-hw} ${-hd} L ${hw} ${-hd} L ${hw} ${hd} L ${hw - depth} ${hd} L ${hw - depth} ${-hd + depth} L ${-hw} ${-hd + depth} Z`} fill={tint(secondary ?? '#777777', 0.55)} {...line} style={{ fill: tint(secondary ?? '#777777', 0.55) }} />
                        <path d={`M ${-hw} ${-hd + depth - 40} L ${hw - depth + 40} ${-hd + depth - 40} L ${hw - depth + 40} ${hd}`} {...thin} />
                    </g>
                )
            }

            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(secondary ?? '#777777', 0.55))}
                    <path d={`M ${-hw} ${hd - 40} L ${hw} ${hd - 40}`} {...thin} />
                    {variant === 'sink' && (
                        <>
                            {rect(-hw + 70, -hd + 90, w / 2 - 100, d - 180, '#ffffff', thin, 60)}
                            {rect(30, -hd + 90, w / 2 - 100, d - 180, '#ffffff', thin, 60)}
                        </>
                    )}
                </g>
            )
        }

        case 'stove': {
            const r = Math.min(w, d) * 0.15
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.6))}
                    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy], i) => (
                        <circle key={i} cx={sx * w * 0.22} cy={sy * d * 0.2} r={r} {...line} />
                    ))}
                </g>
            )
        }

        case 'sink':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.6))}
                    {rect(-hw + 60, -hd + 80, w - 120, d - 160, '#ffffff', thin, 80)}
                </g>
            )

        case 'fridge':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.4))}
                    <path d={`M 0 ${-hd} L 0 ${hd}`} {...thin} />
                    <path d={`M ${-hw} ${hd - 40} L ${hw} ${hd - 40}`} {...thin} />
                </g>
            )

        case 'washer':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.2))}
                    <circle cx={0} cy={0} r={Math.min(w, d) * 0.32} {...line} />
                </g>
            )

        case 'wc':
            return (
                <g>
                    {rect(-hw, -hd, w, d * 0.28, '#ffffff', {}, 30)}
                    <ellipse cx={0} cy={-hd + d * 0.28 + (d * 0.72) / 2} rx={hw * 0.85} ry={(d * 0.72) / 2} fill='#ffffff' {...line} style={{ fill: '#ffffff' }} />
                    <ellipse cx={0} cy={-hd + d * 0.28 + (d * 0.72) / 2} rx={hw * 0.55} ry={(d * 0.72) / 3} {...thin} />
                </g>
            )

        case 'basin':
            return (
                <g>
                    {rect(-hw, -hd, w, d, '#ffffff', {}, 30)}
                    <ellipse cx={0} cy={d * 0.05} rx={hw * 0.7} ry={hd * 0.6} {...thin} />
                    <circle cx={0} cy={-hd + 60} r={18} {...thin} />
                </g>
            )

        case 'shower':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint('#9fc4d6', 0.6))}
                    <path d={`M ${-hw} ${-hd} L ${hw} ${hd} M ${hw} ${-hd} L ${-hw} ${hd}`} {...thin} />
                    <circle cx={0} cy={0} r={40} {...line} />
                </g>
            )

        case 'bathtub':
            return (
                <g>
                    {rect(-hw, -hd, w, d, '#ffffff', {}, 120)}
                    {rect(-hw + 70, -hd + 70, w - 140, d - 140, tint('#9fc4d6', 0.7), thin, 100)}
                    <circle cx={hw - 220} cy={0} r={30} {...thin} />
                </g>
            )

        case 'plant': {
            const r = Math.min(hw, hd)
            const leaves = 7
            return (
                <g>
                    <circle cx={0} cy={0} r={r} fill={tint(secondary ?? '#5d8c42', 0.45)} {...line} style={{ fill: tint(secondary ?? '#5d8c42', 0.45) }} />
                    {Array.from({ length: leaves }, (_, i) => {
                        const angle = (i / leaves) * Math.PI * 2
                        return <path key={i} d={`M 0 0 L ${Math.cos(angle) * r * 0.85} ${Math.sin(angle) * r * 0.85}`} {...thin} />
                    })}
                    {variant === 'tulsi' && <rect x={-r * 0.7} y={-r * 0.7} width={r * 1.4} height={r * 1.4} {...thin} />}
                </g>
            )
        }

        case 'tree': {
            const r = Math.min(hw, hd)
            const lobes = 9
            const path = Array.from({ length: lobes + 1 }, (_, i) => {
                const angle = (i / lobes) * Math.PI * 2
                const rr = r * (i % 2 === 0 ? 1 : 0.86)
                return `${i === 0 ? 'M' : 'L'} ${Math.cos(angle) * rr} ${Math.sin(angle) * rr}`
            }).join(' ')
            return (
                <g>
                    <path d={`${path} Z`} fill={tint(secondary ?? '#4f7a3a', 0.5)} fillOpacity={0.75} {...line} style={{ fill: tint(secondary ?? '#4f7a3a', 0.5) }} />
                    <circle cx={0} cy={0} r={r * 0.12} fill={tint(primary, 0.3)} {...line} style={{ fill: tint(primary, 0.3) }} />
                </g>
            )
        }

        case 'wall-item':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.35))}
                    <path d={`M ${-hw} ${hd} L ${hw} ${hd}`} stroke={INK} strokeWidth={2} vectorEffect='non-scaling-stroke' />
                </g>
            )

        case 'statue':
            return (
                <g>
                    <ellipse cx={0} cy={0} rx={hw} ry={hd} fill={tint(primary, 0.4)} {...line} style={{ fill: tint(primary, 0.4) }} />
                    <path d={`M ${-hw * 0.5} ${hd * 0.4} L 0 ${-hd * 0.5} L ${hw * 0.5} ${hd * 0.4} Z`} {...thin} />
                </g>
            )

        case 'symbol':
            return (
                <g>
                    <path d={`M 0 ${-hd} L ${hw} 0 L 0 ${hd} L ${-hw} 0 Z`} fill={tint(primary, 0.45)} {...line} style={{ fill: tint(primary, 0.45) }} />
                    <circle cx={0} cy={0} r={Math.min(hw, hd) * 0.3} {...thin} />
                </g>
            )

        case 'water':
            return (
                <g>
                    <ellipse cx={0} cy={0} rx={hw} ry={hd} fill='#cfe3ec' {...line} style={{ fill: '#cfe3ec' }} />
                    <ellipse cx={0} cy={0} rx={hw * 0.65} ry={hd * 0.65} stroke='#4f8fa8' strokeWidth={0.8} vectorEffect='non-scaling-stroke' fill='none' />
                    <ellipse cx={0} cy={0} rx={hw * 0.3} ry={hd * 0.3} stroke='#4f8fa8' strokeWidth={0.8} vectorEffect='non-scaling-stroke' fill='none' />
                </g>
            )

        case 'lamp': {
            const r = Math.min(hw, hd)
            return (
                <g>
                    <circle cx={0} cy={0} r={r} fill='#fff6dc' {...line} style={{ fill: '#fff6dc' }} />
                    <path d={`M ${-r * 0.7} ${-r * 0.7} L ${r * 0.7} ${r * 0.7} M ${r * 0.7} ${-r * 0.7} L ${-r * 0.7} ${r * 0.7}`} {...thin} />
                </g>
            )
        }

        case 'rug': {
            const fringe = Math.max(4, Math.round(d / 120))
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.45))}
                    {rect(-hw + Math.min(w, d) * 0.08, -hd + Math.min(w, d) * 0.08, w - Math.min(w, d) * 0.16, d - Math.min(w, d) * 0.16, 'none', { ...thin, stroke: secondary ?? INK })}
                    {Array.from({ length: fringe }, (_, i) => {
                        const y = -hd + (d / fringe) * (i + 0.5)
                        return <path key={i} d={`M ${-hw - 40} ${y} L ${-hw} ${y} M ${hw} ${y} L ${hw + 40} ${y}`} {...thin} />
                    })}
                </g>
            )
        }

        case 'stairs': {
            if (variant === 'l') {
                const flight = Math.min(w, d) * 0.45
                const steps = 8
                const items: ReactNode[] = []
                for (let i = 1; i < steps; i++) {
                    const y = hd - ((d - flight) / steps) * i
                    items.push(<path key={`a${i}`} d={`M ${-hw} ${y} L ${-hw + flight} ${y}`} {...thin} />)
                    const x = -hw + flight + ((w - flight) / steps) * i
                    items.push(<path key={`b${i}`} d={`M ${x} ${-hd} L ${x} ${-hd + flight}`} {...thin} />)
                }
                return (
                    <g>
                        <path d={`M ${-hw} ${hd} L ${-hw} ${-hd} L ${hw} ${-hd} L ${hw} ${-hd + flight} L ${-hw + flight} ${-hd + flight} L ${-hw + flight} ${hd} Z`} fill={tint(primary, 0.5)} {...line} style={{ fill: tint(primary, 0.5) }} />
                        {items}
                        <path d={`M ${-hw + flight / 2} ${hd - 80} L ${-hw + flight / 2} ${-hd + flight / 2} L ${hw - 120} ${-hd + flight / 2}`} {...line} markerEnd='url(#vs-arrow)' />
                    </g>
                )
            }

            const steps = Math.max(6, Math.round(d / 280))
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    {Array.from({ length: steps - 1 }, (_, i) => {
                        const y = hd - (d / steps) * (i + 1)
                        return <path key={i} d={`M ${-hw} ${y} L ${hw} ${y}`} {...thin} />
                    })}
                    <path d={`M 0 ${hd - 80} L 0 ${-hd + 120}`} {...line} markerEnd='url(#vs-arrow)' />
                </g>
            )
        }

        case 'column':
            return variant === 'round'
                ? <circle cx={0} cy={0} r={Math.min(hw, hd)} fill='#4a443d' {...line} style={{ fill: '#4a443d' }} />
                : rect(-hw, -hd, w, d, '#4a443d')

        case 'tank':
            return variant === 'sump' || variant === 'septic'
                ? (
                    <g>
                        {rect(-hw, -hd, w, d, tint(primary, 0.55), { strokeDasharray: '60 40' })}
                        <path d={`M ${-hw} ${-hd} L ${hw} ${hd} M ${hw} ${-hd} L ${-hw} ${hd}`} {...thin} />
                    </g>
                )
                : (
                    <g>
                        <circle cx={0} cy={0} r={Math.min(hw, hd)} fill={tint(primary, 0.5)} {...line} style={{ fill: tint(primary, 0.5) }} />
                        <circle cx={0} cy={0} r={Math.min(hw, hd) * 0.4} {...thin} />
                    </g>
                )

        case 'strip':
            return rect(-hw, -hd, w, d, '#c98a52')

        case 'pyramid':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.35))}
                    <path d={`M ${-hw} ${-hd} L ${hw} ${hd} M ${hw} ${-hd} L ${-hw} ${hd}`} {...line} />
                </g>
            )

        case 'car':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.45), {}, 300)}
                    {rect(-hw + 120, -hd + d * 0.22, w - 240, d * 0.2, tint('#9fc4d6', 0.4), thin, 80)}
                    {rect(-hw + 120, hd - d * 0.32, w - 240, d * 0.15, tint('#9fc4d6', 0.4), thin, 80)}
                </g>
            )

        case 'mandir':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    <path d={`M ${-hw * 0.6} ${hd * 0.3} L 0 ${-hd * 0.6} L ${hw * 0.6} ${hd * 0.3} Z`} fill={tint(secondary ?? '#c9a050', 0.4)} {...thin} style={{ fill: tint(secondary ?? '#c9a050', 0.4) }} />
                    <circle cx={0} cy={hd * 0.55} r={Math.min(hw, hd) * 0.12} fill='#e9a23b' {...thin} style={{ fill: '#e9a23b' }} />
                </g>
            )

        case 'bench': {
            const slats = 5
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    {Array.from({ length: slats - 1 }, (_, i) => {
                        const y = -hd + (d / slats) * (i + 1)
                        return <path key={i} d={`M ${-hw} ${y} L ${hw} ${y}`} {...thin} />
                    })}
                </g>
            )
        }

        case 'pool':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.4), {}, variant === 'pond' ? Math.min(w, d) * 0.4 : 40)}
                    {rect(-hw + 100, -hd + 100, w - 200, d - 200, '#9cc9dc', thin, variant === 'pond' ? Math.min(w, d) * 0.35 : 20)}
                </g>
            )

        case 'lawn':
            return rect(-hw, -hd, w, d, tint(secondary ?? primary, 0.45), { strokeDasharray: '80 50' })

        case 'path': {
            const stones = Math.max(2, Math.round(d / 600))
            return (
                <g>
                    {Array.from({ length: stones }, (_, i) => {
                        const y = -hd + (d / stones) * (i + 0.5)
                        return <ellipse key={i} cx={(i % 2 === 0 ? -1 : 1) * w * 0.1} cy={y} rx={hw * 0.6} ry={Math.min(hd / stones, hw) * 0.7} fill={tint(primary, 0.4)} {...thin} style={{ fill: tint(primary, 0.4) }} />
                    })}
                </g>
            )
        }

        case 'machine':
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    {rect(-hw + w * 0.1, -hd + d * 0.15, w * 0.45, d * 0.7, 'none', thin)}
                    <circle cx={hw - w * 0.2} cy={0} r={Math.min(w, d) * 0.18} {...thin} />
                </g>
            )

        default:
            return (
                <g>
                    {rect(-hw, -hd, w, d, tint(primary, 0.5))}
                    <path d={`M ${-hw} ${-hd} L ${hw} ${hd} M ${hw} ${-hd} L ${-hw} ${hd}`} {...thin} />
                </g>
            )
    }
}
