import type { DxfImport } from '@/studio/export/dxf'

import { parseDxf } from '@/studio/export/dxf'

export type LoadedPlan =
    | { kind: 'image', blob: Blob, objectUrl: string, width: number, height: number, fileName: string, source: 'image' | 'svg' | 'pdf' }
    | { kind: 'vector', dxf: DxfImport, fileName: string }

const MAX_SIDE = 2600

const loadImageSize = (url: string): Promise<{ width: number, height: number, image: HTMLImageElement }> => new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight, image })
    image.onerror = () => reject(new Error('The image could not be read. Try a PNG or JPG export of the plan.'))
    image.src = url
})

const canvasToBlob = (canvas: HTMLCanvasElement, type = 'image/png', quality = 0.92): Promise<Blob> => new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The plan could not be converted to an image.')), type, quality)
})

const rasteriseSvg = async (file: File): Promise<Blob> => {
    const text = await file.text()
    const blob = new Blob([text], { type: 'image/svg+xml' })
    const url = URL.createObjectURL(blob)

    try {
        const { width, height, image } = await loadImageSize(url)
        const baseW = width || 1600
        const baseH = height || 1200
        const scale = Math.min(MAX_SIDE / baseW, MAX_SIDE / baseH, 4)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(baseW * scale)
        canvas.height = Math.round(baseH * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas is not available.')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvasToBlob(canvas)
    }
    finally {
        URL.revokeObjectURL(url)
    }
}

const rasterisePdf = async (file: File): Promise<Blob> => {
    const pdfjs = await import('pdfjs-dist')
    const scope = globalThis as unknown as { pdfjsWorker?: unknown }

    if (!scope.pdfjsWorker) {
        scope.pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs')
    }

    const data = new Uint8Array(await file.arrayBuffer())
    const pdf = await pdfjs.getDocument({ data }).promise
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(4, MAX_SIDE / Math.max(base.width, base.height))
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    await page.render({ canvas, canvasContext: ctx, viewport }).promise

    const blob = await canvasToBlob(canvas)
    void (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.()

    return blob
}

const shrinkImage = async (blob: Blob): Promise<Blob> => {
    const url = URL.createObjectURL(blob)

    try {
        const { width, height, image } = await loadImageSize(url)
        if (Math.max(width, height) <= MAX_SIDE && blob.size < 8 * 1024 * 1024) return blob

        const scale = MAX_SIDE / Math.max(width, height)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(width * scale)
        canvas.height = Math.round(height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return blob
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvasToBlob(canvas, 'image/jpeg', 0.9)
    }
    finally {
        URL.revokeObjectURL(url)
    }
}

export const ACCEPTED_PLAN_TYPES = '.png,.jpg,.jpeg,.webp,.svg,.pdf,.dxf,image/png,image/jpeg,image/webp,image/svg+xml,application/pdf'

/** Reads an uploaded plan into a raster image (PNG, JPG, WebP, SVG, PDF) or DXF line work. */
export const loadPlanFile = async (file: File): Promise<LoadedPlan> => {
    const name = file.name.toLowerCase()

    if (name.endsWith('.dxf')) {
        const dxf = parseDxf(await file.text())
        if (!dxf.segments.length) throw new Error('No lines were found in this DXF file. Lines, polylines, arcs and circles are supported.')
        return { kind: 'vector', dxf, fileName: file.name }
    }

    let blob: Blob
    let source: 'image' | 'svg' | 'pdf' = 'image'

    if (name.endsWith('.svg') || file.type === 'image/svg+xml') {
        blob = await rasteriseSvg(file)
        source = 'svg'
    }
    else if (name.endsWith('.pdf') || file.type === 'application/pdf') {
        try {
            blob = await rasterisePdf(file)
        }
        catch (error) {
            console.error('PDF rendering failed', error)
            throw new Error('This PDF could not be rendered here. Export the plan page as a PNG or JPG and upload that instead.')
        }
        source = 'pdf'
    }
    else if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || /\.(png|jpe?g|webp)$/.test(name)) {
        blob = await shrinkImage(file)
    }
    else {
        throw new Error('Upload a PNG, JPG, WebP, SVG, PDF or DXF file.')
    }

    const objectUrl = URL.createObjectURL(blob)
    const { width, height } = await loadImageSize(objectUrl)

    return { kind: 'image', blob, objectUrl, width, height, fileName: file.name, source }
}
