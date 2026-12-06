import type { Vec2 } from '@/studio/model/types'

import { signedArea } from '@/studio/geometry/polygon'
import { cross, dot, sub } from '@/studio/geometry/vec'

export interface FaceResult {
    faces: Vec2[][]
    outlines: Vec2[][]
}

interface Seg {
    a: Vec2
    b: Vec2
}

/**
 * Finds the enclosed regions formed by a set of wall centrelines. Segments are split
 * at every intersection, T-junction and collinear overlap, merged into a planar
 * graph, and every bounded face is traced by always turning to the next edge in
 * angular order. Unbounded traces (negative area) are returned as building outlines.
 */
export const detectFaces = (segments: Seg[], tolerance = 3): FaceResult => {
    const segs = segments.filter(s => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > tolerance)
    const splits: number[][] = segs.map(() => [0, 1])

    for (let i = 0; i < segs.length; i++) {
        const s1 = segs[i]
        const r = sub(s1.b, s1.a)
        const lr = Math.hypot(r.x, r.y)

        for (let j = i + 1; j < segs.length; j++) {
            const s2 = segs[j]

            if (
                Math.max(s1.a.x, s1.b.x) + tolerance < Math.min(s2.a.x, s2.b.x)
                || Math.max(s2.a.x, s2.b.x) + tolerance < Math.min(s1.a.x, s1.b.x)
                || Math.max(s1.a.y, s1.b.y) + tolerance < Math.min(s2.a.y, s2.b.y)
                || Math.max(s2.a.y, s2.b.y) + tolerance < Math.min(s1.a.y, s1.b.y)
            ) continue

            const s = sub(s2.b, s2.a)
            const ls = Math.hypot(s.x, s.y)
            const denom = cross(r, s)
            const qp = sub(s2.a, s1.a)

            if (Math.abs(denom) / (lr * ls) < 1e-6) {
                const offLine = Math.abs(cross(qp, r)) / lr

                if (offLine > tolerance) continue

                const project = (p: Vec2, a: Vec2, dir: Vec2, l2: number) => dot(sub(p, a), dir) / l2

                const addSplit = (index: number, t: number, length: number) => {
                    const slack = tolerance / length
                    if (t > -slack && t < 1 + slack) splits[index].push(Math.min(1, Math.max(0, t)))
                }

                addSplit(i, project(s2.a, s1.a, r, lr * lr), lr)
                addSplit(i, project(s2.b, s1.a, r, lr * lr), lr)
                addSplit(j, project(s1.a, s2.a, s, ls * ls), ls)
                addSplit(j, project(s1.b, s2.a, s, ls * ls), ls)
                continue
            }

            const t = cross(qp, s) / denom
            const u = cross(qp, r) / denom
            const tt = tolerance / lr
            const tu = tolerance / ls

            if (t >= -tt && t <= 1 + tt && u >= -tu && u <= 1 + tu) {
                splits[i].push(Math.min(1, Math.max(0, t)))
                splits[j].push(Math.min(1, Math.max(0, u)))
            }
        }
    }

    const vertices: Vec2[] = []
    const grid = new Map<string, number[]>()
    const cell = tolerance * 2

    const vertexId = (p: Vec2): number => {
        const gx = Math.floor(p.x / cell)
        const gy = Math.floor(p.y / cell)

        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const bucket = grid.get(`${gx + dx}:${gy + dy}`)
                if (!bucket) continue

                for (const id of bucket) {
                    const q = vertices[id]
                    if (Math.abs(q.x - p.x) <= tolerance && Math.abs(q.y - p.y) <= tolerance) return id
                }
            }
        }

        const id = vertices.length
        vertices.push({ x: p.x, y: p.y })

        const key = `${gx}:${gy}`
        const bucket = grid.get(key)
        if (bucket) bucket.push(id)
        else grid.set(key, [id])

        return id
    }

    const edgeKeys = new Set<string>()
    const adjacency = new Map<number, number[]>()

    const addEdge = (u: number, w: number) => {
        if (u === w) return

        const key = u < w ? `${u}-${w}` : `${w}-${u}`
        if (edgeKeys.has(key)) return

        edgeKeys.add(key)

        if (!adjacency.has(u)) adjacency.set(u, [])
        if (!adjacency.has(w)) adjacency.set(w, [])

        adjacency.get(u)!.push(w)
        adjacency.get(w)!.push(u)
    }

    segs.forEach((seg, index) => {
        const ts = Array.from(new Set(splits[index].map(t => Math.round(t * 1e6) / 1e6))).sort((a, b) => a - b)
        let previous: number | null = null

        for (const t of ts) {
            const id = vertexId({ x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t })

            if (previous !== null) addEdge(previous, id)
            previous = id
        }
    })

    const sortedNeighbours = new Map<number, number[]>()

    adjacency.forEach((neighbours, id) => {
        const origin = vertices[id]

        sortedNeighbours.set(id, [...neighbours].sort((a, b) => {
            const pa = vertices[a]
            const pb = vertices[b]
            return Math.atan2(pa.y - origin.y, pa.x - origin.x) - Math.atan2(pb.y - origin.y, pb.x - origin.x)
        }))
    })

    const visited = new Set<string>()
    const faces: Vec2[][] = []
    const outlines: Vec2[][] = []

    sortedNeighbours.forEach((neighbours, start) => {
        for (const next of neighbours) {
            const startKey = `${start}>${next}`
            if (visited.has(startKey)) continue

            const loop: number[] = []
            let u = start
            let w = next
            let guard = 0

            while (guard++ < 100000) {
                const key = `${u}>${w}`

                if (visited.has(key)) break

                visited.add(key)
                loop.push(u)

                const around = sortedNeighbours.get(w)!
                const back = around.indexOf(u)
                const nextIndex = (back - 1 + around.length) % around.length
                const following = around[nextIndex]

                u = w
                w = following

                if (u === start && w === next) break
            }

            if (loop.length < 3) continue

            const polygon = loop.map(id => vertices[id])
            const a = signedArea(polygon)

            if (a > tolerance * tolerance * 10) faces.push(polygon)
            else if (a < -tolerance * tolerance * 10) outlines.push(polygon)
        }
    })

    return { faces, outlines }
}
