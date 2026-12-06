import type {
    Floor,
    Room,
    Vec2,
    Wall
} from '@/studio/model/types'
import type { BBox } from '@/studio/geometry/polygon'
import type { WallExtents } from '@/studio/geometry/walls'

import { detectFaces } from '@/studio/geometry/faces'
import {
    area,
    bbox,
    centroid,
    pointInPolygon,
    signedArea
} from '@/studio/geometry/polygon'
import { computeWallExtents } from '@/studio/geometry/walls'

export interface RoomGeometry {
    roomId: string
    polygon: Vec2[] | null
    area: number
    centroid: Vec2
    bbox: BBox | null
    shared: boolean
}

export interface WallsGeometry {
    faces: Vec2[][]
    outlines: Vec2[][]
    extents: Map<string, WallExtents>
    footprint: Vec2[] | null
    buildingBox: BBox | null
}

export interface FloorGeometry extends WallsGeometry {
    rooms: Map<string, RoomGeometry>
    unassigned: Vec2[][]
}

const wallsCache = new WeakMap<Wall[], WallsGeometry>()
const floorCache = new WeakMap<Room[], { walls: Wall[], geometry: FloorGeometry }>()

export const getWallsGeometry = (walls: Wall[]): WallsGeometry => {
    const cached = wallsCache.get(walls)
    if (cached) return cached

    const boundaryWalls = walls.filter(wall => wall.kind !== 'compound')
    const { faces, outlines } = detectFaces(boundaryWalls.map(wall => ({ a: wall.a, b: wall.b })))
    const extents = computeWallExtents(walls)

    const positiveOutlines = outlines.map(outline => [...outline].reverse())
    const footprint = positiveOutlines.length
        ? positiveOutlines.reduce((best, candidate) => area(candidate) > area(best) ? candidate : best)
        : null

    const buildingWalls = walls.filter(wall => wall.kind !== 'compound' && wall.kind !== 'separator')
    let buildingBox: BBox | null = null

    if (buildingWalls.length) {
        const points: Vec2[] = []

        for (const wall of buildingWalls) {
            const half = wall.thickness / 2
            points.push({ x: wall.a.x - half, y: wall.a.y - half }, { x: wall.a.x + half, y: wall.a.y + half })
            points.push({ x: wall.b.x - half, y: wall.b.y - half }, { x: wall.b.x + half, y: wall.b.y + half })
        }

        buildingBox = bbox(points)
    }

    const geometry: WallsGeometry = { faces, outlines: positiveOutlines, extents, footprint, buildingBox }
    wallsCache.set(walls, geometry)

    return geometry
}

export const getFloorGeometry = (floor: Floor): FloorGeometry => {
    const cached = floorCache.get(floor.rooms)
    if (cached && cached.walls === floor.walls) return cached.geometry

    const base = getWallsGeometry(floor.walls)
    const faceAreas = base.faces.map(face => area(face))
    const rooms = new Map<string, RoomGeometry>()
    const faceOwners = new Map<number, string[]>()

    for (const room of floor.rooms) {
        let bestIndex = -1

        base.faces.forEach((face, index) => {
            if (!pointInPolygon(room.anchor, face)) return
            if (bestIndex === -1 || faceAreas[index] < faceAreas[bestIndex]) bestIndex = index
        })

        if (bestIndex === -1) {
            rooms.set(room.id, { roomId: room.id, polygon: null, area: 0, centroid: room.anchor, bbox: null, shared: false })
            continue
        }

        const polygon = signedArea(base.faces[bestIndex]) >= 0 ? base.faces[bestIndex] : [...base.faces[bestIndex]].reverse()
        const owners = faceOwners.get(bestIndex) ?? []
        owners.push(room.id)
        faceOwners.set(bestIndex, owners)

        rooms.set(room.id, {
            roomId: room.id,
            polygon,
            area: faceAreas[bestIndex],
            centroid: centroid(polygon),
            bbox: bbox(polygon),
            shared: false
        })
    }

    faceOwners.forEach(owners => {
        if (owners.length < 2) return

        for (const id of owners) {
            const geometry = rooms.get(id)
            if (geometry) rooms.set(id, { ...geometry, shared: true })
        }
    })

    const unassigned = base.faces.filter((_, index) => !faceOwners.has(index))
    const geometry: FloorGeometry = { ...base, rooms, unassigned }

    floorCache.set(floor.rooms, { walls: floor.walls, geometry })

    return geometry
}

export const findFaceAt = (floor: Floor, point: Vec2): Vec2[] | null => {
    const { faces } = getWallsGeometry(floor.walls)
    let best: Vec2[] | null = null
    let bestArea = Infinity

    for (const face of faces) {
        if (!pointInPolygon(point, face)) continue

        const a = area(face)

        if (a < bestArea) {
            best = face
            bestArea = a
        }
    }

    return best
}
