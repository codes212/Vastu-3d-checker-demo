export const safeFileName = (name: string): string => (name.trim().replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'vastu-design').slice(0, 80)

export const downloadBlob = (blob: Blob, fileName: string): void => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export const downloadText = (text: string, fileName: string, type: string): void => downloadBlob(new Blob([text], { type }), fileName)

export const dataUrlToBlob = (dataUrl: string): Blob => {
    const [header, data] = dataUrl.split(',')
    const mime = header.match(/data:([^;]+)/)?.[1] ?? 'application/octet-stream'
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: mime })
}

export const svgToPng = (svg: string, width: number, height: number, background = '#f5f1ea', format: 'image/png' | 'image/jpeg' = 'image/png'): Promise<string> => new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const image = new Image()

    image.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
            URL.revokeObjectURL(url)
            reject(new Error('Canvas is not available.'))
            return
        }
        ctx.fillStyle = background
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(image, 0, 0, width, height)
        URL.revokeObjectURL(url)
        resolve(canvas.toDataURL(format, 0.92))
    }

    image.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error('The plan image could not be rendered.'))
    }

    image.src = url
})

export const nextFrames = (count = 2): Promise<void> => new Promise(resolve => {
    let remaining = count
    const step = () => {
        remaining -= 1
        if (remaining <= 0) resolve()
        else window.requestAnimationFrame(step)
    }
    window.requestAnimationFrame(step)
})

export const wait = (ms: number): Promise<void> => new Promise(resolve => window.setTimeout(resolve, ms))
