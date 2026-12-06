import type { Floor, Project } from '@/studio/model/types'
import type { Analysis } from '@/studio/vastu/engine'

import { getFloorGeometry } from '@/studio/geometry/rooms'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { formatArea, formatAngle, formatLength } from '@/studio/model/units'
import { bbox } from '@/studio/geometry/polygon'
import { useStudio } from '@/studio/store/studio'
import { ZONE_INFO, zoneLabel } from '@/studio/vastu/directions'
import { analyseProject, complianceShare } from '@/studio/vastu/engine'
import { BASIS_LABELS, CONFIDENCE_LABELS, getRule, RULE_SET_NAME, RULE_SET_VERSION, SEVERITY_LABELS } from '@/studio/vastu/rules'
import { viewportApi } from '@/studio/three/viewportApi'
import { renderPlanSvg } from '@/studio/export/planSvg'
import { nextFrames, safeFileName, svgToPng, wait } from '@/studio/export/download'

export interface ReportOptions {
    include3d: boolean
    includeMandala: boolean
    includeComparison: boolean
    floorIds: string[]
}

const PAGE = { w: 297, h: 210, margin: 14 }

const planImage = async (project: Project, floor: Floor, layers: { zones: boolean, mandala: boolean, devatas: boolean }) => {
    const { svg, width, height } = await renderPlanSvg(project, floor, { width: 1600, zones: layers.zones, mandala: layers.mandala, devatas: layers.devatas, objects: true, dimensions: true })
    const png = await svgToPng(svg, width, height)
    return { png, width, height }
}

const capture3d = async (): Promise<string[]> => {
    const state = useStudio.getState()
    const previousView = state.viewMode
    const previousWalls = state.wallDisplay

    if (!viewportApi.capture) {
        state.setViewMode('split')
        for (let i = 0; i < 30 && !viewportApi.capture; i++) await wait(150)
        await wait(600)
    }

    if (!viewportApi.capture) return []

    const images: string[] = []
    state.setWallDisplay('cutaway')

    for (const preset of ['iso', 'top'] as const) {
        useStudio.getState().requestCamera(preset, true)
        await nextFrames(4)
        await wait(120)
        const image = viewportApi.capture?.()
        if (image) images.push(image)
    }

    useStudio.getState().setWallDisplay('full')
    useStudio.getState().requestCamera('iso', true)
    await nextFrames(4)
    await wait(120)
    const exterior = viewportApi.capture?.()
    if (exterior) images.push(exterior)

    useStudio.getState().setWallDisplay(previousWalls)
    if (previousView !== useStudio.getState().viewMode) useStudio.getState().setViewMode(previousView)

    return images
}

const fitImage = (imageW: number, imageH: number, boxW: number, boxH: number) => {
    const scale = Math.min(boxW / imageW, boxH / imageH)
    return { w: imageW * scale, h: imageH * scale }
}

export const buildReport = async (project: Project, options: ReportOptions): Promise<void> => {
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const analysis: Analysis = analyseProject(project)
    const floors = project.floors.filter(floor => options.floorIds.includes(floor.id))
    const compliance = Math.round(complianceShare(analysis) * 100)
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    let pageNumber = 1

    const footer = () => {
        doc.setFontSize(8)
        doc.setTextColor(140, 130, 118)
        doc.text(`${project.name}  |  Vastu Interactive Studio  |  ${RULE_SET_NAME} v${RULE_SET_VERSION}`, PAGE.margin, PAGE.h - 7)
        doc.text(String(pageNumber), PAGE.w - PAGE.margin, PAGE.h - 7, { align: 'right' })
    }

    const heading = (title: string, subtitle?: string) => {
        doc.setFillColor(28, 27, 25)
        doc.rect(0, 0, PAGE.w, 18, 'F')
        doc.setTextColor(242, 234, 217)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(13)
        doc.text(title, PAGE.margin, 11.5)
        if (subtitle) {
            doc.setFont('helvetica', 'normal')
            doc.setFontSize(9)
            doc.setTextColor(190, 180, 165)
            doc.text(subtitle, PAGE.w - PAGE.margin, 11.5, { align: 'right' })
        }
        doc.setTextColor(43, 39, 35)
    }

    const newPage = (title: string, subtitle?: string) => {
        footer()
        doc.addPage()
        pageNumber += 1
        heading(title, subtitle)
    }

    doc.setFillColor(245, 241, 234)
    doc.rect(0, 0, PAGE.w, PAGE.h, 'F')
    doc.setFillColor(28, 27, 25)
    doc.rect(0, 0, 96, PAGE.h, 'F')
    doc.setTextColor(224, 160, 67)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text('VASTU ANALYSIS REPORT', 12, 24)
    doc.setTextColor(242, 234, 217)
    doc.setFontSize(22)
    doc.text(doc.splitTextToSize(project.name, 76), 12, 38)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(190, 180, 165)

    const plotBox = bbox(project.site.plot)
    const facts = [
        ['Prepared', date],
        ['Property type', project.propertyType === 'custom' ? 'Custom' : project.propertyType.toUpperCase()],
        ['Plot', `${formatLength(plotBox.maxX - plotBox.minX, project.units)} x ${formatLength(plotBox.maxY - plotBox.minY, project.units)}`],
        ['Floors', String(project.floors.length)],
        ['North', `${formatAngle(project.site.northAngle)} from plan top`],
        ['Zones', `${project.vastu.zoneSystem} divisions, ${project.vastu.zoneMethod === 'grid' ? '3 x 3 grid' : 'radial sectors'}`],
        ['Reference', `${project.vastu.reference === 'building' ? 'Building footprint' : 'Plot'}, ${project.vastu.centreMethod === 'bbox' ? 'bounding box centre' : 'centroid'}`],
        ['Mandala', project.vastu.mandala === 'none' ? 'Not shown' : `${project.vastu.mandala}-pada`],
        ['Rule set', `${RULE_SET_NAME} v${RULE_SET_VERSION}`]
    ]

    let y = 92
    for (const [label, value] of facts) {
        doc.setTextColor(150, 140, 125)
        doc.text(label, 12, y)
        doc.setTextColor(236, 228, 212)
        doc.text(doc.splitTextToSize(value, 50), 42, y)
        y += 8.5
    }

    doc.setTextColor(43, 39, 35)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.text('Summary', 108, 24)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)

    const metrics = [
        { label: 'Applicable checks passing', value: `${compliance}%` },
        { label: 'Major findings', value: String(analysis.counts.major) },
        { label: 'Moderate findings', value: String(analysis.counts.moderate) },
        { label: 'Advisory findings', value: String(analysis.counts.minor) }
    ]

    metrics.forEach((metric, index) => {
        const x = 108 + index * 45
        doc.setFillColor(255, 253, 248)
        doc.roundedRect(x, 30, 41, 24, 2, 2, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(16)
        doc.setTextColor(43, 39, 35)
        doc.text(metric.value, x + 4, 42)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.5)
        doc.setTextColor(110, 100, 88)
        doc.text(doc.splitTextToSize(metric.label, 34), x + 4, 48)
    })

    const firstFloor = floors[0] ?? project.floors[0]
    try {
        const image = await planImage(project, firstFloor, { zones: true, mandala: false, devatas: false })
        const size = fitImage(image.width, image.height, PAGE.w - 108 - PAGE.margin, PAGE.h - 72)
        doc.addImage(image.png, 'PNG', 108, 60, size.w, size.h)
    }
    catch {
        doc.text('The plan image could not be rendered in this browser.', 108, 70)
    }

    doc.setFontSize(7.5)
    doc.setTextColor(120, 110, 98)
    doc.text(doc.splitTextToSize('The percentage counts applicable rule checks that pass; it is not a weighted score. Findings follow the selected rule set, whose sources and known variations are listed in this report. Traditional interpretations differ between schools.', PAGE.w - 108 - PAGE.margin), 108, PAGE.h - 12)

    for (const floor of floors) {
        newPage(`${floor.name}: plan and directional zones`, `${project.vastu.zoneSystem}-division zones with the Brahmasthan`)
        try {
            const image = await planImage(project, floor, { zones: true, mandala: false, devatas: false })
            const size = fitImage(image.width, image.height, PAGE.w - PAGE.margin * 2, PAGE.h - 34)
            doc.addImage(image.png, 'PNG', (PAGE.w - size.w) / 2, 22, size.w, size.h)
        }
        catch {
            doc.text('The plan image could not be rendered.', PAGE.margin, 30)
        }

        if (options.includeMandala && project.vastu.mandala !== 'none') {
            newPage(`${floor.name}: Vastu Purusha Mandala`, `${project.vastu.mandala}-pada grid${project.vastu.mandala === '81' ? ' with devatas' : ''}`)
            try {
                const image = await planImage(project, floor, { zones: false, mandala: true, devatas: project.vastu.mandala === '81' })
                const size = fitImage(image.width, image.height, PAGE.w - PAGE.margin * 2, PAGE.h - 34)
                doc.addImage(image.png, 'PNG', (PAGE.w - size.w) / 2, 22, size.w, size.h)
            }
            catch {
                doc.text('The mandala image could not be rendered.', PAGE.margin, 30)
            }
        }
    }

    if (options.include3d) {
        const images = await capture3d()
        if (images.length) {
            newPage('3D views', 'Cutaway, top and exterior views')
            const slotW = (PAGE.w - PAGE.margin * 2 - 8) / 2
            images.slice(0, 4).forEach((image, index) => {
                const x = PAGE.margin + (index % 2) * (slotW + 8)
                const yy = 24 + Math.floor(index / 2) * 88
                doc.addImage(image, 'PNG', x, yy, slotW, 84)
            })
        }
    }

    newPage('Room allocation', 'Zone of each room by the selected assignment method')
    doc.setFontSize(9)
    let rowY = 28
    const columns = [PAGE.margin, PAGE.margin + 70, PAGE.margin + 120, PAGE.margin + 160, PAGE.margin + 200]
    const tableHeader = () => {
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(110, 100, 88)
        ;['Room', 'Type', 'Floor', 'Zone', 'Area'].forEach((label, index) => doc.text(label, columns[index], rowY))
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(43, 39, 35)
        rowY += 6
    }
    tableHeader()

    for (const floor of project.floors) {
        const geometry = getFloorGeometry(floor)
        for (const room of floor.rooms) {
            if (rowY > PAGE.h - 18) {
                newPage('Room allocation (continued)')
                rowY = 28
                tableHeader()
            }
            const info = analysis.rooms[room.id]
            const area = geometry.rooms.get(room.id)?.area ?? 0
            doc.text(room.name.slice(0, 34), columns[0], rowY)
            doc.text(getRoomTypeInfo(room.type).label.slice(0, 26), columns[1], rowY)
            doc.text(floor.name, columns[2], rowY)
            doc.text(info?.zone ? zoneLabel(info.zone) : 'Not enclosed', columns[3], rowY)
            doc.text(area ? formatArea(area, project.units) : '-', columns[4], rowY)
            rowY += 5.6
        }
    }

    newPage('Findings', `${analysis.findings.length} findings from ${analysis.applicable} applicable checks`)
    rowY = 28

    if (!analysis.findings.length) {
        doc.setFontSize(11)
        doc.text('No findings: every applicable check in the selected rule set passes.', PAGE.margin, rowY)
    }

    for (const finding of analysis.findings) {
        const rule = getRule(finding.ruleId)
        const blocks: Array<{ text: string, size: number, bold?: boolean, color?: [number, number, number] }> = ([
            { text: `${SEVERITY_LABELS[finding.severity].toUpperCase()}  ${finding.ruleName}`, size: 10, bold: true, color: (finding.severity === 'major' ? [180, 60, 50] : finding.severity === 'moderate' ? [170, 120, 30] : [70, 110, 160]) as [number, number, number] },
            { text: finding.message, size: 9 },
            { text: rule ? rule.explanation : '', size: 8.5, color: [90, 82, 72] },
            { text: rule ? `Correction: ${rule.corrections.join(' ')}` : '', size: 8.5, color: [60, 90, 60] },
            { text: rule && rule.remedies.length ? `Traditional remedies (do not change the architecture): ${rule.remedies.map(remedy => remedy.text).join(' ')}` : '', size: 8, color: [110, 100, 88] },
            { text: rule ? `Basis: ${BASIS_LABELS[rule.basis]}. ${CONFIDENCE_LABELS[rule.confidence]}. Source: ${rule.source}` : '', size: 7.5, color: [140, 130, 118] }
        ] as Array<{ text: string, size: number, bold?: boolean, color?: [number, number, number] }>).filter(block => block.text)

        const lines = blocks.map(block => ({ ...block, lines: doc.splitTextToSize(block.text, PAGE.w - PAGE.margin * 2) as string[] }))
        const height = lines.reduce((sum, block) => sum + block.lines.length * block.size * 0.42 + 1.2, 0) + 4

        if (rowY + height > PAGE.h - 14) {
            newPage('Findings (continued)')
            rowY = 28
        }

        for (const block of lines) {
            doc.setFont('helvetica', block.bold ? 'bold' : 'normal')
            doc.setFontSize(block.size)
            const color = block.color ?? [43, 39, 35]
            doc.setTextColor(color[0], color[1], color[2])
            doc.text(block.lines, PAGE.margin, rowY)
            rowY += block.lines.length * block.size * 0.42 + 1.2
        }

        doc.setDrawColor(225, 218, 205)
        doc.line(PAGE.margin, rowY, PAGE.w - PAGE.margin, rowY)
        rowY += 4
    }

    const comparison = useStudio.getState().comparison
    if (options.includeComparison && comparison) {
        const before = analyseProject(comparison.baseline)
        newPage('Before and after', comparison.label)
        doc.setFontSize(10)
        doc.text(`Before: ${before.findings.length} findings, ${Math.round(complianceShare(before) * 100)}% of checks passing.`, PAGE.margin, 28)
        doc.text(`After: ${analysis.findings.length} findings, ${compliance}% of checks passing.`, PAGE.margin + 140, 28)
        try {
            const baseFloor = comparison.baseline.floors[0]
            const beforeImage = await planImage(comparison.baseline, baseFloor, { zones: true, mandala: false, devatas: false })
            const afterImage = await planImage(project, project.floors[0], { zones: true, mandala: false, devatas: false })
            const slotW = (PAGE.w - PAGE.margin * 2 - 8) / 2
            const s1 = fitImage(beforeImage.width, beforeImage.height, slotW, PAGE.h - 50)
            const s2 = fitImage(afterImage.width, afterImage.height, slotW, PAGE.h - 50)
            doc.addImage(beforeImage.png, 'PNG', PAGE.margin, 34, s1.w, s1.h)
            doc.addImage(afterImage.png, 'PNG', PAGE.margin + slotW + 8, 34, s2.w, s2.h)
        }
        catch {
            doc.text('The comparison images could not be rendered.', PAGE.margin, 40)
        }
    }

    newPage('Methodology and notes')
    doc.setFontSize(9)
    const notes = [
        `Zones are measured from the ${project.vastu.reference === 'building' ? 'building footprint' : 'plot boundary'} using its ${project.vastu.centreMethod === 'bbox' ? 'bounding-box centre' : 'area centroid'} as the Brahmasthan centre, with ${project.vastu.zoneMethod === 'grid' ? 'a 3 x 3 grid aligned to North' : 'radial compass sectors'}. Rooms are assigned to a zone by ${project.vastu.assignment === 'majority' ? 'the zone covering most of their area' : 'the position of their centre point'}.`,
        `North is set ${formatAngle(project.site.northAngle)} clockwise from the top of the plan. Each finding cites its basis: classical texts (Brihat Samhita ch. 53, Mayamata, Manasara) describe the mandala and site planning, while most room-by-room rules come from contemporary practice built on the Ashta Dikpala associations.`,
        'Severity classes describe how consistently a rule is repeated across sources, not a measured effect. Remedial objects are traditional suggestions; they do not change the architecture, and an architectural correction is listed separately wherever one exists.',
        `Disabled rules in this project: ${project.vastu.disabledRules.length ? project.vastu.disabledRules.join(', ') : 'none'}.`
    ]
    let noteY = 30
    for (const note of notes) {
        const lines = doc.splitTextToSize(note, PAGE.w - PAGE.margin * 2) as string[]
        doc.text(lines, PAGE.margin, noteY)
        noteY += lines.length * 4.4 + 4
    }

    doc.setFontSize(8.5)
    doc.setTextColor(110, 100, 88)
    const legend = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'C'] as const).map(zone => `${ZONE_INFO[zone].label}: ${ZONE_INFO[zone].dikpala}`)
    doc.text(doc.splitTextToSize(`Directional guardians used for zone associations. ${legend.join('; ')}.`, PAGE.w - PAGE.margin * 2), PAGE.margin, noteY + 4)

    footer()
    doc.save(`${safeFileName(project.name)}-vastu-report.pdf`)
}
