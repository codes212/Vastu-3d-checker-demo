import type { Opening, Vec2, Wall } from '@/studio/model/types'
import type { WallExtents } from '@/studio/geometry/walls'

import * as THREE from 'three'
import { openingSpans, wallLength } from '@/studio/geometry/walls'

export const GROUND_DROP = 0.45

export interface WallPiece {
    x0: number
    x1: number
    y0: number
    y1: number
}

/**
 * Splits a wall into solid boxes around its openings, in metres along the wall from
 * point a. Lintels sit above every opening and sills below windows.
 */
export const wallPieces = (wall: Wall, openings: Opening[], extents: WallExtents | undefined, heightMm: number, cutMm: number | null): WallPiece[] => {
    const length = wallLength(wall)
    const start = -(extents?.start ?? 0)
    const end = length + (extents?.end ?? 0)
    const height = cutMm !== null ? Math.min(heightMm, cutMm) : heightMm
    const pieces: WallPiece[] = []
    let cursor = start

    const push = (x0: number, x1: number, y0: number, y1: number) => {
        if (x1 - x0 < 1 || y1 - y0 < 1) return
        pieces.push({ x0: x0 / 1000, x1: x1 / 1000, y0: y0 / 1000, y1: y1 / 1000 })
    }

    for (const span of openingSpans(wall, openings)) {
        if (span.start > cursor) push(cursor, span.start, 0, height)

        const top = span.opening.sill + span.opening.height
        if (top < height) push(span.start, span.end, top, height)
        if (span.opening.sill > 0) push(span.start, span.end, 0, Math.min(span.opening.sill, height))

        cursor = Math.max(cursor, span.end)
    }

    if (end > cursor) push(cursor, end, 0, height)

    return pieces
}

/** Box geometry whose UVs are in metres, continuous along a wall, for tiled finishes. */
export const wallPieceGeometry = (piece: WallPiece, thickness: number): THREE.BoxGeometry => {
    const w = piece.x1 - piece.x0
    const h = piece.y1 - piece.y0
    const geometry = new THREE.BoxGeometry(w, h, thickness)
    const position = geometry.attributes.position as THREE.BufferAttribute
    const uv = geometry.attributes.uv as THREE.BufferAttribute
    const cx = (piece.x0 + piece.x1) / 2
    const cy = (piece.y0 + piece.y1) / 2

    for (let face = 0; face < 6; face++) {
        for (let v = 0; v < 4; v++) {
            const index = face * 4 + v
            const x = position.getX(index) + cx
            const y = position.getY(index) + cy
            const z = position.getZ(index)

            if (face === 4 || face === 5) uv.setXY(index, face === 4 ? x : -x, y)
            else if (face === 0 || face === 1) uv.setXY(index, z, y)
            else uv.setXY(index, x, z)
        }
    }

    uv.needsUpdate = true

    return geometry
}

/** Plan polygon (mm) to a THREE.Shape in metres, mirrored so it lies flat after rotating -90 degrees on X. */
export const planShape = (points: Vec2[]): THREE.Shape => {
    const shape = new THREE.Shape()

    points.forEach((point, index) => {
        if (index === 0) shape.moveTo(point.x / 1000, -point.y / 1000)
        else shape.lineTo(point.x / 1000, -point.y / 1000)
    })

    shape.closePath()

    return shape
}

export const planShapeGeometry = (points: Vec2[]): THREE.ShapeGeometry => {
    const geometry = new THREE.ShapeGeometry(planShape(points))
    geometry.rotateX(-Math.PI / 2)
    return geometry
}

export const planExtrudeGeometry = (points: Vec2[], depth: number): THREE.ExtrudeGeometry => {
    const geometry = new THREE.ExtrudeGeometry(planShape(points), { depth, bevelEnabled: false })
    geometry.rotateX(-Math.PI / 2)
    return geometry
}

/** Hip or gable roof over a rectangle given in metres. */
export const roofGeometry = (minX: number, minZ: number, maxX: number, maxZ: number, style: 'hip' | 'gable', pitch = 25): THREE.BufferGeometry => {
    const overhang = 0.35
    const x0 = minX - overhang
    const x1 = maxX + overhang
    const z0 = minZ - overhang
    const z1 = maxZ + overhang
    const width = x1 - x0
    const depth = z1 - z0
    const alongX = width >= depth
    const span = alongX ? depth : width
    const rise = (span / 2) * Math.tan((pitch * Math.PI) / 180)
    const vertices: number[] = []

    const tri = (a: number[], b: number[], c: number[]) => vertices.push(...a, ...b, ...c)
    const quad = (a: number[], b: number[], c: number[], d: number[]) => {
        tri(a, b, c)
        tri(a, c, d)
    }

    if (alongX) {
        const cz = (z0 + z1) / 2
        const inset = style === 'hip' ? depth / 2 : 0
        const r0 = [x0 + inset, rise, cz]
        const r1 = [x1 - inset, rise, cz]
        quad([x0, 0, z0], r0, r1, [x1, 0, z0])
        quad([x1, 0, z1], r1, r0, [x0, 0, z1])
        if (style === 'hip') {
            tri([x0, 0, z1], r0, [x0, 0, z0])
            tri([x1, 0, z0], r1, [x1, 0, z1])
        }
        else {
            tri([x0, 0, z1], r0, [x0, 0, z0])
            tri([x1, 0, z0], r1, [x1, 0, z1])
        }
    }
    else {
        const cx = (x0 + x1) / 2
        const inset = style === 'hip' ? width / 2 : 0
        const r0 = [cx, rise, z0 + inset]
        const r1 = [cx, rise, z1 - inset]
        quad([x1, 0, z0], r0, r1, [x1, 0, z1])
        quad([x0, 0, z1], r1, r0, [x0, 0, z0])
        tri([x0, 0, z0], r0, [x1, 0, z0])
        tri([x1, 0, z1], r1, [x0, 0, z1])
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()

    return geometry
}
