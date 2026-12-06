import type {
    Dimension,
    Floor,
    Opening,
    OpeningKind,
    PlacedObject,
    Project,
    Room,
    RoomType,
    SelectionItem,
    Setbacks,
    SurfaceFinish,
    Underlay,
    Vec2,
    VastuConfig,
    Wall,
    WallKind
} from '@/studio/model/types'
import type { AssetDef } from '@/studio/assets/types'

import { defaultMaterials, getAsset } from '@/studio/assets/catalog'
import { closestPointOnSegment, distanceToSegment, projectParam } from '@/studio/geometry/segment'
import { getFloorGeometry, getWallsGeometry } from '@/studio/geometry/rooms'
import { bbox, centroid, pointInPolygon } from '@/studio/geometry/polygon'
import { cross, dist, sub, toDeg } from '@/studio/geometry/vec'
import {
    clampOpeningOffset,
    endpointsAt,
    openingFits,
    teeStems,
    wallDirection,
    wallLength,
    wallNormal,
    wallsAlongPolygon
} from '@/studio/geometry/walls'
import {
    createFloor,
    createOpening,
    createRoom,
    createWall,
    DEFAULTS,
    floorElevations,
    floorName,
    uid,
    wallThicknessFor
} from '@/studio/model/factory'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'
import { getActiveFloor, useStudio } from '@/studio/store/studio'

const store = () => useStudio.getState()

export const activeFloor = (): Floor => getActiveFloor(store())

const findFloor = (project: Project, floorId: string): Floor | undefined => project.floors.find(floor => floor.id === floorId)

/** Rotation (plan degrees) that turns an object's front (+y) towards a direction. */
export const rotationFacing = (direction: Vec2): number => toDeg(Math.atan2(-direction.x, direction.y))

export interface WallSnap {
    wall: Wall
    position: Vec2
    rotation: number
    side: 'A' | 'B'
    distance: number
}

/** Finds where a wall-mounted object of the given depth should sit near a point. */
export const snapToWall = (floor: Floor, point: Vec2, depth: number, maxDistance = 900): WallSnap | null => {
    let best: WallSnap | null = null

    for (const wall of floor.walls) {
        if (wall.kind === 'separator' || wall.hidden) continue

        const hit = closestPointOnSegment(point, wall.a, wall.b)
        if (hit.distance > maxDistance) continue
        if (best && hit.distance >= best.distance) continue

        const normal = wallNormal(wall)
        const side: 'A' | 'B' = cross(wallDirection(wall), sub(point, wall.a)) >= 0 ? 'A' : 'B'
        const outward = side === 'A' ? normal : { x: -normal.x, y: -normal.y }
        const offset = wall.thickness / 2 + depth / 2 + 2

        best = {
            wall,
            position: { x: Math.round(hit.point.x + outward.x * offset), y: Math.round(hit.point.y + outward.y * offset) },
            rotation: Math.round(rotationFacing(outward) * 10) / 10,
            side,
            distance: hit.distance
        }
    }

    return best
}

export const createObjectFromAsset = (asset: AssetDef, position: Vec2, floor: Floor, overrides: Partial<PlacedObject> = {}): PlacedObject => {
    const base: PlacedObject = {
        id: uid('obj'),
        assetId: asset.id,
        name: asset.name,
        position: { x: Math.round(position.x), y: Math.round(position.y) },
        elevation: asset.elevation ?? 0,
        rotation: 0,
        size: { ...asset.size },
        materials: defaultMaterials(asset),
        wallId: null
    }

    if (asset.tags.includes('column') || asset.tags.includes('staircase')) base.size.h = floor.height

    if (asset.mount === 'wall') {
        const snap = snapToWall(floor, position, asset.size.d, 4000)

        if (snap) {
            base.position = snap.position
            base.rotation = snap.rotation
            base.wallId = snap.wall.id
        }
    }

    return { ...base, ...overrides }
}

const autoClassifyWalls = (floor: Floor): void => {
    const { outlines } = getWallsGeometry(floor.walls)

    for (const wall of floor.walls) {
        if (wall.kind !== 'exterior' && wall.kind !== 'interior') continue

        const midpoint = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }
        let onOutline = false

        for (const outline of outlines) {
            for (let i = 0; i < outline.length && !onOutline; i++) {
                const p = outline[i]
                const q = outline[(i + 1) % outline.length]
                if (distanceToSegment(midpoint, p, q) <= 3) onOutline = true
            }
            if (onOutline) break
        }

        const desired: WallKind = onOutline ? 'exterior' : 'interior'
        if (wall.kind === desired) continue

        const hadDefaultThickness = Math.abs(wall.thickness - wallThicknessFor(wall.kind)) < 0.5
        wall.kind = desired
        if (hadDefaultThickness) wall.thickness = wallThicknessFor(desired)
    }
}

export const actions = {
    addWall: (a: Vec2, b: Vec2, kind?: WallKind): Wall | null => {
        if (dist(a, b) < 20) return null

        const wall = createWall(a, b, kind ?? store().toolOptions.wallKind)
        store().commitFloor(floor => {
            floor.walls.push(wall)
        })

        return wall
    },

    addWalls: (walls: Wall[]): void => {
        if (!walls.length) return
        store().commitFloor(floor => {
            floor.walls.push(...walls)
        })
    },

    updateWall: (id: string, patch: Partial<Wall>): void => {
        store().commitFloor(floor => {
            const wall = floor.walls.find(entry => entry.id === id)
            if (wall) Object.assign(wall, patch)
        })
    },

    updateWalls: (ids: string[], patch: Partial<Wall>): void => {
        store().commitFloor(floor => {
            for (const wall of floor.walls) {
                if (ids.includes(wall.id)) Object.assign(wall, patch)
            }
        })
    },

    addRoomFromPolygon: (polygon: Vec2[], type: RoomType, name?: string): Room | null => {
        if (polygon.length < 3) return null

        const floor = activeFloor()
        const kind = store().toolOptions.wallKind === 'separator' ? 'separator' : 'interior'
        const walls = wallsAlongPolygon(floor.walls, polygon, kind)
        const anchor = centroid(polygon)
        const room = createRoom(pointInPolygon(anchor, polygon) ? anchor : polygon[0], type, name ?? uniqueRoomName(floor, type))

        store().commitFloor(draft => {
            draft.walls.push(...walls)
            draft.rooms.push(room)
            autoClassifyWalls(draft as unknown as Floor)
        })

        store().select([{ kind: 'room', id: room.id }])

        return room
    },

    addRoomTag: (anchor: Vec2, type: RoomType, name?: string): Room => {
        const floor = activeFloor()
        const room = createRoom(anchor, type, name ?? uniqueRoomName(floor, type))

        store().commitFloor(draft => {
            draft.rooms.push(room)
        })

        store().select([{ kind: 'room', id: room.id }])

        return room
    },

    updateRoom: (id: string, patch: Partial<Room>): void => {
        store().commitFloor(floor => {
            const room = floor.rooms.find(entry => entry.id === id)
            if (room) Object.assign(room, patch)
        })
    },

    setRoomType: (id: string, type: RoomType): void => {
        store().commitFloor(floor => {
            const room = floor.rooms.find(entry => entry.id === id)
            if (!room) return

            const previousDefault = getRoomTypeInfo(room.type).defaultName
            const isDefaultName = room.name === previousDefault || room.name.startsWith(`${previousDefault} `)

            room.type = type
            if (isDefaultName) room.name = uniqueRoomName(floor as unknown as Floor, type, room.id)
            room.floorMaterial = { ...room.floorMaterial, materialId: getRoomTypeInfo(type).floorMaterial }
        })
    },

    addOpening: (wallId: string, kind: OpeningKind, offset: number, overrides: Partial<Opening> = {}): Opening | null => {
        const floor = activeFloor()
        const wall = floor.walls.find(entry => entry.id === wallId)
        if (!wall) return null

        const opening = createOpening(wallId, kind, 0, overrides)
        opening.offset = Math.round(clampOpeningOffset(wall, opening.width, offset))

        if (!openingFits(wall, floor.openings, opening)) {
            store().notify('There is not enough free wall here for that opening.', 'warning')
            return null
        }

        store().commitFloor(draft => {
            draft.openings.push(opening)
        })

        store().select([{ kind: 'opening', id: opening.id }])

        return opening
    },

    updateOpening: (id: string, patch: Partial<Opening>): void => {
        store().commitFloor(floor => {
            const opening = floor.openings.find(entry => entry.id === id)
            if (!opening) return

            Object.assign(opening, patch)

            const wall = floor.walls.find(entry => entry.id === opening.wallId)
            if (wall) opening.offset = Math.round(clampOpeningOffset(wall as unknown as Wall, opening.width, opening.offset))
        })
    },

    setMainEntrance: (id: string, value: boolean): void => {
        store().commit(project => {
            for (const floor of project.floors) {
                for (const opening of floor.openings) {
                    if (opening.id === id) opening.isMainEntrance = value
                    else if (value) opening.isMainEntrance = false
                }
            }
        })
    },

    addObject: (assetId: string, position: Vec2, overrides: Partial<PlacedObject> = {}): PlacedObject | null => {
        const asset = getAsset(assetId)
        if (!asset) return null

        const floor = activeFloor()
        const object = createObjectFromAsset(asset, position, floor, overrides)

        store().commitFloor(draft => {
            draft.objects.push(object)
        })

        store().select([{ kind: 'object', id: object.id }])

        return object
    },

    updateObject: (id: string, patch: Partial<PlacedObject>): void => {
        store().commitFloor(floor => {
            const object = floor.objects.find(entry => entry.id === id)
            if (object) Object.assign(object, patch)
        })
    },

    updateObjects: (ids: string[], recipe: (object: PlacedObject) => void): void => {
        store().commitFloor(floor => {
            for (const object of floor.objects) {
                if (ids.includes(object.id)) recipe(object as unknown as PlacedObject)
            }
        })
    },

    setObjectMaterial: (ids: string[], slot: string, color: string): void => {
        store().commitFloor(floor => {
            for (const object of floor.objects) {
                if (ids.includes(object.id)) object.materials[slot] = color
            }
        })
    },

    addDimension: (a: Vec2, b: Vec2): Dimension => {
        const dimension: Dimension = { id: uid('dim'), a: { ...a }, b: { ...b }, offset: 400 }

        store().commitFloor(floor => {
            floor.dimensions.push(dimension)
        })

        return dimension
    },

    deleteItems: (items: SelectionItem[]): void => {
        if (!items.length) return

        const floor = activeFloor()
        const locked = items.filter(item => {
            if (item.kind === 'wall') return floor.walls.find(wall => wall.id === item.id)?.locked
            if (item.kind === 'object') return floor.objects.find(object => object.id === item.id)?.locked
            if (item.kind === 'room') return floor.rooms.find(room => room.id === item.id)?.locked
            if (item.kind === 'opening') return floor.openings.find(opening => opening.id === item.id)?.locked
            return false
        })

        const deletable = items.filter(item => !locked.includes(item))

        if (!deletable.length) {
            store().notify('The selected items are locked.', 'warning')
            return
        }

        const ids = (kind: SelectionItem['kind']) => new Set(deletable.filter(item => item.kind === kind).map(item => item.id))
        const walls = ids('wall')
        const openings = ids('opening')
        const rooms = ids('room')
        const objects = ids('object')
        const dimensions = ids('dimension')

        store().commitFloor(draft => {
            draft.walls = draft.walls.filter(wall => !walls.has(wall.id))
            draft.openings = draft.openings.filter(opening => !openings.has(opening.id) && !walls.has(opening.wallId))
            draft.rooms = draft.rooms.filter(room => !rooms.has(room.id))
            draft.objects = draft.objects.filter(object => !objects.has(object.id))
            draft.dimensions = draft.dimensions.filter(dimension => !dimensions.has(dimension.id))

            for (const object of draft.objects) {
                if (object.wallId && walls.has(object.wallId)) object.wallId = null
            }
        })

        store().clearSelection()

        if (locked.length) store().notify(`${locked.length} locked item${locked.length === 1 ? ' was' : 's were'} kept.`, 'info')
    },

    duplicateSelection: (): void => {
        const state = store()
        const floor = activeFloor()
        const offset = Math.max(state.gridSize * 2, 300)
        const newObjects: PlacedObject[] = []
        const newWalls: Wall[] = []
        const groupMap = new Map<string, string>()

        for (const item of state.selection) {
            if (item.kind === 'object') {
                const source = floor.objects.find(object => object.id === item.id)
                if (!source) continue

                let groupId: string | null = null
                if (source.groupId) {
                    groupId = groupMap.get(source.groupId) ?? uid('group')
                    groupMap.set(source.groupId, groupId)
                }

                newObjects.push({
                    ...source,
                    id: uid('obj'),
                    position: { x: source.position.x + offset, y: source.position.y + offset },
                    materials: { ...source.materials },
                    size: { ...source.size },
                    locked: false,
                    wallId: null,
                    groupId
                })
            }

            if (item.kind === 'wall') {
                const source = floor.walls.find(wall => wall.id === item.id)
                if (!source) continue

                newWalls.push({
                    ...source,
                    id: uid('wall'),
                    a: { x: source.a.x + offset, y: source.a.y + offset },
                    b: { x: source.b.x + offset, y: source.b.y + offset },
                    locked: false
                })
            }
        }

        if (!newObjects.length && !newWalls.length) {
            store().notify('Select objects or walls to duplicate.', 'info')
            return
        }

        store().commitFloor(draft => {
            draft.objects.push(...newObjects)
            draft.walls.push(...newWalls)
        })

        store().select([
            ...newObjects.map(object => ({ kind: 'object' as const, id: object.id })),
            ...newWalls.map(wall => ({ kind: 'wall' as const, id: wall.id }))
        ])
    },

    setLocked: (items: SelectionItem[], locked: boolean): void => {
        store().commitFloor(floor => {
            for (const item of items) {
                const collection = item.kind === 'wall' ? floor.walls : item.kind === 'object' ? floor.objects : item.kind === 'room' ? floor.rooms : item.kind === 'opening' ? floor.openings : null
                const entry = collection?.find(candidate => candidate.id === item.id)
                if (entry) entry.locked = locked
            }
        })
    },

    setHidden: (items: SelectionItem[], hidden: boolean): void => {
        store().commitFloor(floor => {
            for (const item of items) {
                if (item.kind === 'object') {
                    const object = floor.objects.find(entry => entry.id === item.id)
                    if (object) object.hidden = hidden
                }
                if (item.kind === 'wall') {
                    const wall = floor.walls.find(entry => entry.id === item.id)
                    if (wall) wall.hidden = hidden
                }
            }
        })
    },

    showAllHidden: (): void => {
        store().commitFloor(floor => {
            for (const object of floor.objects) object.hidden = false
            for (const wall of floor.walls) wall.hidden = false
        })
    },

    groupSelection: (): void => {
        const ids = store().selection.filter(item => item.kind === 'object').map(item => item.id)
        if (ids.length < 2) {
            store().notify('Select two or more objects to group.', 'info')
            return
        }

        const groupId = uid('group')
        actions.updateObjects(ids, object => {
            object.groupId = groupId
        })
        store().notify(`Grouped ${ids.length} objects.`, 'success')
    },

    ungroupSelection: (): void => {
        const ids = store().selection.filter(item => item.kind === 'object').map(item => item.id)
        actions.updateObjects(ids, object => {
            object.groupId = null
        })
    },

    alignSelection: (mode: 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom'): void => {
        const floor = activeFloor()
        const selected = floor.objects.filter(object => store().selection.some(item => item.kind === 'object' && item.id === object.id))

        if (selected.length < 2) {
            store().notify('Select two or more objects to align.', 'info')
            return
        }

        const boxes = selected.map(object => {
            const r = Math.abs(object.rotation % 180) > 45 && Math.abs(object.rotation % 180) < 135
            const w = r ? object.size.d : object.size.w
            const d = r ? object.size.w : object.size.d
            return { id: object.id, minX: object.position.x - w / 2, maxX: object.position.x + w / 2, minY: object.position.y - d / 2, maxY: object.position.y + d / 2, w, d }
        })

        const minX = Math.min(...boxes.map(box => box.minX))
        const maxX = Math.max(...boxes.map(box => box.maxX))
        const minY = Math.min(...boxes.map(box => box.minY))
        const maxY = Math.max(...boxes.map(box => box.maxY))

        store().commitFloor(draft => {
            for (const box of boxes) {
                const object = draft.objects.find(entry => entry.id === box.id)
                if (!object || object.locked) continue

                if (mode === 'left') object.position.x = minX + box.w / 2
                if (mode === 'right') object.position.x = maxX - box.w / 2
                if (mode === 'centre') object.position.x = (minX + maxX) / 2
                if (mode === 'top') object.position.y = minY + box.d / 2
                if (mode === 'bottom') object.position.y = maxY - box.d / 2
                if (mode === 'middle') object.position.y = (minY + maxY) / 2
            }
        })
    },

    nudgeSelection: (dx: number, dy: number): void => {
        const selection = store().selection
        if (!selection.length) return

        store().commitFloor(floor => {
            for (const item of selection) {
                if (item.kind === 'object') {
                    const object = floor.objects.find(entry => entry.id === item.id)
                    if (object && !object.locked) {
                        object.position.x += dx
                        object.position.y += dy
                    }
                }
                if (item.kind === 'room') {
                    const room = floor.rooms.find(entry => entry.id === item.id)
                    if (room && !room.locked) {
                        room.anchor.x += dx
                        room.anchor.y += dy
                    }
                }
                if (item.kind === 'wall') {
                    const wall = floor.walls.find(entry => entry.id === item.id)
                    if (wall && !wall.locked) {
                        wall.a.x += dx
                        wall.a.y += dy
                        wall.b.x += dx
                        wall.b.y += dy
                    }
                }
            }
        })
    },

    rotateSelection: (degrees: number): void => {
        const ids = store().selection.filter(item => item.kind === 'object').map(item => item.id)
        if (!ids.length) return

        actions.updateObjects(ids, object => {
            if (object.locked) return
            object.rotation = ((object.rotation + degrees) % 360 + 360) % 360
        })
    },

    paintRoom: (roomId: string, patch: { wall?: SurfaceFinish, floor?: SurfaceFinish, ceilingColor?: string }): void => {
        const floor = activeFloor()
        const geometry = getFloorGeometry(floor).rooms.get(roomId)

        store().commitFloor(draft => {
            const room = draft.rooms.find(entry => entry.id === roomId)
            if (!room) return

            if (patch.floor) room.floorMaterial = { ...patch.floor }
            if (patch.ceilingColor) room.ceilingColor = patch.ceilingColor

            if (!patch.wall || !geometry?.polygon) return

            const polygon = geometry.polygon
            const inside = geometry.centroid

            for (const wall of draft.walls) {
                if (wall.kind === 'separator') continue

                let bounds = false

                for (let i = 0; i < polygon.length; i++) {
                    const p = polygon[i]
                    const q = polygon[(i + 1) % polygon.length]
                    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }

                    if (distanceToSegment(mid, wall.a, wall.b) <= 3) {
                        bounds = true
                        break
                    }
                }

                if (!bounds) continue

                const side = cross(wallDirection(wall as unknown as Wall), sub(inside, wall.a)) >= 0 ? 'sideA' : 'sideB'
                wall[side] = { ...patch.wall }
            }
        })
    },

    paintWallSide: (wallId: string, side: 'A' | 'B' | 'both', finish: SurfaceFinish): void => {
        store().commitFloor(floor => {
            const wall = floor.walls.find(entry => entry.id === wallId)
            if (!wall) return
            if (side === 'A' || side === 'both') wall.sideA = { ...finish }
            if (side === 'B' || side === 'both') wall.sideB = { ...finish }
        })
    },

    paintAllWalls: (finish: SurfaceFinish, scope: 'interior' | 'exterior'): void => {
        store().commitFloor(floor => {
            const { footprint } = getWallsGeometry(floor.walls as unknown as Wall[])

            for (const wall of floor.walls) {
                if (wall.kind === 'separator' || wall.kind === 'compound') continue

                if (scope === 'interior') {
                    if (wall.kind === 'exterior' && footprint) {
                        const n = wallNormal(wall as unknown as Wall)
                        const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }
                        const probe = { x: mid.x + n.x * (wall.thickness / 2 + 50), y: mid.y + n.y * (wall.thickness / 2 + 50) }
                        const sideAInside = pointInPolygon(probe, footprint)
                        if (sideAInside) wall.sideA = { ...finish }
                        else wall.sideB = { ...finish }
                    }
                    else {
                        wall.sideA = { ...finish }
                        wall.sideB = { ...finish }
                    }
                    continue
                }

                if (wall.kind !== 'exterior' || !footprint) continue

                const n = wallNormal(wall as unknown as Wall)
                const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }
                const probe = { x: mid.x + n.x * (wall.thickness / 2 + 50), y: mid.y + n.y * (wall.thickness / 2 + 50) }
                const sideAInside = pointInPolygon(probe, footprint)

                if (sideAInside) wall.sideB = { ...finish }
                else wall.sideA = { ...finish }
            }
        })
    },

    addFloor: (copyWalls: boolean): void => {
        const state = store()
        const project = state.project
        const top = [...project.floors].sort((a, b) => b.level - a.level)[0]
        const level = (top?.level ?? -1) + 1
        const floor = createFloor(level)

        if (copyWalls && top) {
            const idMap = new Map<string, string>()

            floor.walls = top.walls
                .filter(wall => wall.kind === 'exterior')
                .map(wall => {
                    const id = uid('wall')
                    idMap.set(wall.id, id)
                    return { ...wall, id, a: { ...wall.a }, b: { ...wall.b }, locked: false }
                })

            floor.height = top.height
        }

        state.commit(draft => {
            draft.floors.push(floor)
        })

        state.setActiveFloor(floor.id)
        state.notify(`${floor.name} added.`, 'success')
    },

    addBasement: (): void => {
        const state = store()
        const lowest = [...state.project.floors].sort((a, b) => a.level - b.level)[0]
        const level = Math.min(-1, (lowest?.level ?? 0) - 1)
        const floor = createFloor(level)

        state.commit(draft => {
            draft.floors.push(floor)
        })

        state.setActiveFloor(floor.id)
    },

    deleteFloor: (floorId: string): void => {
        const state = store()
        if (state.project.floors.length <= 1) {
            state.notify('A project needs at least one floor.', 'warning')
            return
        }

        state.commit(draft => {
            draft.floors = draft.floors.filter(floor => floor.id !== floorId)
        })

        if (state.activeFloorId === floorId) state.setActiveFloor(store().project.floors[0].id)
    },

    updateFloor: (floorId: string, patch: Partial<Pick<Floor, 'name' | 'height' | 'slabThickness'>>): void => {
        store().commit(project => {
            const floor = findFloor(project as unknown as Project, floorId)
            const target = project.floors.find(entry => entry.id === floorId)
            if (floor && target) Object.assign(target, patch)
        })
    },

    renumberFloors: (): void => {
        store().commit(project => {
            for (const floor of project.floors) {
                if (/^(Ground floor|First floor|Second floor|Third floor|Floor \d+|Basement \d+)$/.test(floor.name)) floor.name = floorName(floor.level)
            }
        })
    },

    setNorth: (angle: number): void => {
        const normalized = Math.round((((angle % 360) + 360) % 360) * 10) / 10
        store().commit(project => {
            project.site.northAngle = normalized
        })
    },

    setPlotRect: (width: number, depth: number): void => {
        store().commit(project => {
            const box = bbox(project.site.plot as unknown as Vec2[])
            project.site.plot = [
                { x: box.minX, y: box.minY },
                { x: box.minX + width, y: box.minY },
                { x: box.minX + width, y: box.minY + depth },
                { x: box.minX, y: box.minY + depth }
            ]
        })
    },

    setPlot: (polygon: Vec2[]): void => {
        if (polygon.length < 3) return
        store().commit(project => {
            project.site.plot = polygon.map(point => ({ x: Math.round(point.x), y: Math.round(point.y) }))
        })
    },

    setSetbacks: (setbacks: Partial<Setbacks>): void => {
        store().commit(project => {
            project.site.setbacks = { ...project.site.setbacks, ...setbacks }
        })
    },

    setSite: (patch: Partial<Project['site']>): void => {
        store().commit(project => {
            Object.assign(project.site, patch)
        })
    },

    setVastu: (patch: Partial<VastuConfig>): void => {
        store().commit(project => {
            Object.assign(project.vastu, patch)
        })
    },

    toggleRule: (ruleId: string, enabled: boolean): void => {
        store().commit(project => {
            const set = new Set(project.vastu.disabledRules)
            if (enabled) set.delete(ruleId)
            else set.add(ruleId)
            project.vastu.disabledRules = Array.from(set)
        })
    },

    setUnits: (units: Project['units']): void => {
        store().commit(project => {
            project.units = units
        })
    },

    renameProject: (name: string): void => {
        const trimmed = name.trim()
        if (!trimmed) return
        store().commit(project => {
            project.name = trimmed
        })
    },

    addCompoundWall: (): void => {
        const state = store()
        const floor = state.project.floors.find(entry => entry.level === 0) ?? state.project.floors[0]
        const existing = floor.walls.filter(wall => wall.kind === 'compound')

        if (existing.length) {
            state.notify('This plot already has a compound wall.', 'info')
            return
        }

        const plot = state.project.site.plot
        const walls: Wall[] = plot.map((point, index) => createWall(point, plot[(index + 1) % plot.length], 'compound'))
        const longest = walls.reduce((best, wall) => wallLength(wall) > wallLength(best) ? wall : best, walls[0])
        const gate = createOpening(longest.id, 'gate', wallLength(longest) / 2)

        state.commitFloor(draft => {
            draft.walls.push(...walls)
            draft.openings.push(gate)
        }, floor.id)

        state.notify('Compound wall added along the plot with a gate. Move the gate along its wall as needed.', 'success')
    },

    autoClassifyWalls: (): void => {
        store().commitFloor(floor => {
            autoClassifyWalls(floor as unknown as Floor)
        })
        store().notify('Walls on the building outline are now exterior walls; the rest are interior.', 'success')
    },

    setUnderlay: (underlay: Underlay | null, floorId?: string): void => {
        store().commitFloor(floor => {
            floor.underlay = underlay
        }, floorId)
    },

    patchUnderlay: (patch: Partial<Underlay>, floorId?: string): void => {
        store().commitFloor(floor => {
            if (floor.underlay) Object.assign(floor.underlay, patch)
        }, floorId)
    },

    calibrateUnderlay: (a: Vec2, b: Vec2, realLength: number): void => {
        const floor = activeFloor()
        const underlay = floor.underlay
        const measured = dist(a, b)

        if (!underlay || measured < 1 || realLength <= 0) return

        const factor = realLength / measured
        const anchor = a

        store().commitFloor(draft => {
            if (!draft.underlay) return

            const position = draft.underlay.position
            draft.underlay.position = {
                x: anchor.x + (position.x - anchor.x) * factor,
                y: anchor.y + (position.y - anchor.y) * factor
            }
            draft.underlay.scale *= factor
            draft.underlay.calibrated = true
        })

        store().notify('Plan calibrated. Trace walls over it with the wall or room tools, or try automatic wall detection.', 'success')
    }
}

export const uniqueRoomName = (floor: Floor, type: RoomType, excludeId?: string): string => {
    const base = getRoomTypeInfo(type).defaultName
    const taken = new Set(floor.rooms.filter(room => room.id !== excludeId).map(room => room.name))

    if (!taken.has(base)) return base

    let index = 2
    while (taken.has(`${base} ${index}`)) index++

    return `${base} ${index}`
}

/**
 * Moves the endpoint of a wall, dragging along every other wall endpoint that shares
 * the same junction so connections stay closed.
 */
export const moveWallEndpoint = (floor: Floor, wallId: string, end: 'a' | 'b', target: Vec2, original: Floor): void => {
    const sourceWall = original.walls.find(wall => wall.id === wallId)
    if (!sourceWall) return

    const point = sourceWall[end]
    const refs = endpointsAt(original.walls, point)

    for (const ref of refs) {
        const wall = floor.walls.find(entry => entry.id === ref.wallId)
        if (!wall || (wall.locked && ref.wallId !== wallId)) continue
        wall[ref.end] = { x: Math.round(target.x), y: Math.round(target.y) }
    }
}

/**
 * Translates a wall and keeps its junctions: walls sharing its endpoints move their
 * matching endpoint, and T-junction stems slide along their own direction so they
 * still meet the moved wall.
 */
export const moveWallBody = (floor: Floor, wallId: string, delta: Vec2, original: Floor): void => {
    const source = original.walls.find(wall => wall.id === wallId)
    if (!source) return

    const target = floor.walls.find(wall => wall.id === wallId)
    if (!target) return

    const newA = { x: Math.round(source.a.x + delta.x), y: Math.round(source.a.y + delta.y) }
    const newB = { x: Math.round(source.b.x + delta.x), y: Math.round(source.b.y + delta.y) }

    for (const end of ['a', 'b'] as const) {
        const refs = endpointsAt(original.walls, source[end])
        for (const ref of refs) {
            const wall = floor.walls.find(entry => entry.id === ref.wallId)
            if (!wall) continue
            wall[ref.end] = end === 'a' ? { ...newA } : { ...newB }
        }
    }

    target.a = newA
    target.b = newB

    for (const stem of teeStems(original.walls, source)) {
        const stemOriginal = original.walls.find(wall => wall.id === stem.wallId)
        const stemWall = floor.walls.find(wall => wall.id === stem.wallId)
        if (!stemOriginal || !stemWall) continue

        const fixed = stem.end === 'a' ? stemOriginal.b : stemOriginal.a
        const moving = stemOriginal[stem.end]
        const direction = sub(moving, fixed)
        const denominator = cross(direction, sub(newB, newA))

        if (Math.abs(denominator) < 1e-9) continue

        const t = cross(sub(newA, fixed), sub(newB, newA)) / denominator
        stemWall[stem.end] = { x: Math.round(fixed.x + direction.x * t), y: Math.round(fixed.y + direction.y * t) }
    }
}

export const openingOffsetOnWall = (wall: Wall, point: Vec2): number => projectParam(point, wall.a, wall.b) * wallLength(wall)

export const floorElevationOf = (project: Project, floorId: string): number => {
    const index = project.floors.findIndex(floor => floor.id === floorId)
    return floorElevations(project)[index] ?? 0
}

export const defaultsForOpening = (kind: OpeningKind): Partial<Opening> => {
    const options = store().toolOptions

    if (kind === 'window') {
        return {
            style: options.windowStyle,
            width: options.windowWidth,
            height: options.windowStyle === 'ventilator' ? DEFAULTS.ventilatorHeight : options.windowHeight,
            sill: options.windowStyle === 'ventilator' ? DEFAULTS.ventilatorSill : options.windowSill
        }
    }

    if (kind === 'opening') return { width: options.openingWidth, style: 'arch' }

    return {
        style: options.doorStyle,
        width: options.doorWidth,
        height: options.doorStyle === 'double' || options.doorStyle === 'french' ? 2250 : DEFAULTS.doorHeight
    }
}
