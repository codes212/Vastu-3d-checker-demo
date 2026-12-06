import type { ReactNode } from 'react'
import type CameraControlsImpl from 'camera-controls'
import type { Floor, Project, Vec2 } from '@/studio/model/types'
import type { RenderQuality } from '@/studio/store/studio'

import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls } from '@react-three/drei'
import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox, centroid } from '@/studio/geometry/polygon'
import { closestPointOnSegment } from '@/studio/geometry/segment'
import { pointOnWall, wallLength, wallNormal } from '@/studio/geometry/walls'
import { floorElevations } from '@/studio/model/factory'
import { getActiveFloor, useStudio } from '@/studio/store/studio'
import { ZONE_INFO } from '@/studio/vastu/directions'
import { eastVector, getFrame, northVector } from '@/studio/vastu/frame'
import { mandalaCells } from '@/studio/vastu/mandala'
import { frameBoxPolygon, zoneOverlay } from '@/studio/vastu/overlay'
import { GROUND_DROP, planShapeGeometry } from '@/studio/three/building'
import { mat } from '@/studio/three/materials3d'
import { solarPosition } from '@/studio/three/solar'
import { getPresetTexture } from '@/studio/three/textures'
import { cameraMemory, viewportApi } from '@/studio/three/viewportApi'
import { getMaterialPreset } from '@/studio/model/materials'

export interface SceneBounds {
    center: [number, number, number]
    radius: number
    min: [number, number, number]
    max: [number, number, number]
}

export const computeBounds = (project: Project): SceneBounds => {
    const elevations = floorElevations(project)
    const points: Vec2[] = []
    let top = 0
    let bottom = 0

    project.floors.forEach((floor, index) => {
        for (const wall of floor.walls) points.push(wall.a, wall.b)
        top = Math.max(top, elevations[index] + floor.height)
        bottom = Math.min(bottom, elevations[index])
    })

    if (points.length < 2) points.push(...project.site.plot)

    const box = bbox(points)
    const minY = bottom / 1000 - GROUND_DROP
    const maxY = top / 1000
    const center: [number, number, number] = [(box.minX + box.maxX) / 2000, (minY + maxY) / 2, (box.minY + box.maxY) / 2000]
    const radius = Math.max(4, Math.hypot((box.maxX - box.minX) / 1000, (box.maxY - box.minY) / 1000, maxY - minY) / 2)

    return { center, radius, min: [box.minX / 1000, minY, box.minY / 1000], max: [box.maxX / 1000, maxY, box.maxY / 1000] }
}

const toWorldDir = (v: Vec2): THREE.Vector3 => new THREE.Vector3(v.x, 0, v.y)

interface CameraRigProps {
    bounds: SceneBounds
    projectKey: string
}

export const CameraRig = ({ bounds, projectKey }: CameraRigProps): ReactNode => {
    const controls = useRef<CameraControlsImpl>(null)
    const request = useStudio(state => state.cameraRequest)
    const walk = useStudio(state => state.walk)
    const { camera } = useThree()
    const boundsRef = useRef(bounds)
    const wasWalking = useRef(false)
    boundsRef.current = bounds

    const applyPreset = (preset: string, smooth: boolean) => {
        const c = controls.current
        if (!c) return

        const state = useStudio.getState()
        const { center, radius } = boundsRef.current
        const [cx, cy, cz] = center
        const north = toWorldDir(northVector(state.project.site.northAngle))
        const east = toWorldDir(eastVector(state.project.site.northAngle))
        const perspective = camera as THREE.PerspectiveCamera

        if (perspective.isPerspectiveCamera) {
            perspective.fov = preset === 'north' || preset === 'east' || preset === 'south' || preset === 'west' ? 24 : 40
            perspective.updateProjectionMatrix()
        }

        // Distance at which the bounding sphere fits both the vertical and the horizontal field of view,
        // so narrow viewports such as the split view still frame the whole building.
        const fitDistance = (fov: number) => {
            const aspect = perspective.isPerspectiveCamera && perspective.aspect > 0 ? perspective.aspect : 1
            const vertical = (fov * Math.PI) / 180
            const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect)
            return radius / Math.sin(Math.min(vertical, horizontal) / 2)
        }

        const elevationDistance = fitDistance(24) * 1.02

        if (preset === 'top') {
            const height = Math.max(radius * 2.2, fitDistance(40) * 1.02)
            c.setLookAt(cx, cy + height, cz + 0.01, cx, cy, cz, smooth)
            return
        }

        if (preset === 'north' || preset === 'south' || preset === 'east' || preset === 'west') {
            const dir = preset === 'north' ? north : preset === 'south' ? north.clone().negate() : preset === 'east' ? east : east.clone().negate()
            c.setLookAt(cx + dir.x * elevationDistance, cy + radius * 0.08, cz + dir.z * elevationDistance, cx, cy, cz, smooth)
            return
        }

        if (preset === 'focus') {
            const target = focusTarget()
            if (target) {
                c.setLookAt(target.x + target.r * 1.6, target.y + target.r * 1.4, target.z + target.r * 1.6, target.x, target.y, target.z, smooth)
                return
            }
        }

        const iso = new THREE.Vector3(0.62, 0.62, 0.72).normalize()
        const distance = Math.max(radius * 2.4, fitDistance(40) * 1.02)
        c.setLookAt(cx + iso.x * distance, cy + iso.y * distance, cz + iso.z * distance, cx, cy - radius * 0.1, cz, smooth)
    }

    useEffect(() => {
        const c = controls.current
        if (!c) return

        if (cameraMemory.position && cameraMemory.target && cameraMemory.projectKey === projectKey) {
            c.setLookAt(...cameraMemory.position, ...cameraMemory.target, false)
        }
        else {
            applyPreset('iso', false)
            cameraMemory.projectKey = projectKey
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectKey])

    useEffect(() => {
        if (request) applyPreset(request.preset, !request.instant)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [request?.nonce])

    useEffect(() => {
        if (walk) {
            wasWalking.current = true
            return
        }

        // Only when leaving the walkthrough: on first mount this would override the starting view.
        const c = controls.current
        if (!wasWalking.current || !c) return
        wasWalking.current = false
        const direction = new THREE.Vector3()
        camera.getWorldDirection(direction)
        const position = camera.position.clone()
        const target = position.clone().add(direction.multiplyScalar(4))
        c.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [walk])

    const save = () => {
        const c = controls.current
        if (!c) return
        const position = c.getPosition(new THREE.Vector3())
        const target = c.getTarget(new THREE.Vector3())
        cameraMemory.position = [position.x, position.y, position.z]
        cameraMemory.target = [target.x, target.y, target.z]
        cameraMemory.projectKey = projectKey
    }

    if (walk) return null

    return (
        <CameraControls
            ref={controls}
            makeDefault
            minDistance={0.6}
            maxDistance={260}
            dollyToCursor
            smoothTime={0.22}
            onRest={save}
            onControlEnd={save}
        />
    )
}

const focusTarget = (): { x: number, y: number, z: number, r: number } | null => {
    const state = useStudio.getState()
    const floor = getActiveFloor(state)
    const index = state.project.floors.findIndex(entry => entry.id === floor.id)
    const elevation = (floorElevations(state.project)[index] ?? 0) / 1000
    const item = state.selection[0]

    if (!item) {
        const geometry = getFloorGeometry(floor)
        if (!geometry.buildingBox) return null
        const box = geometry.buildingBox
        return { x: (box.minX + box.maxX) / 2000, y: elevation + 1, z: (box.minY + box.maxY) / 2000, r: Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2000 }
    }

    if (item.kind === 'object') {
        const object = floor.objects.find(entry => entry.id === item.id)
        if (!object) return null
        return { x: object.position.x / 1000, y: elevation + object.elevation / 1000 + object.size.h / 2000, z: object.position.y / 1000, r: Math.max(1, Math.hypot(object.size.w, object.size.d, object.size.h) / 1000) }
    }

    if (item.kind === 'room') {
        const polygon = getFloorGeometry(floor).rooms.get(item.id)?.polygon
        if (!polygon) return null
        const box = bbox(polygon)
        const c = centroid(polygon)
        return { x: c.x / 1000, y: elevation + 1.2, z: c.y / 1000, r: Math.max(2, Math.hypot(box.maxX - box.minX, box.maxY - box.minY) / 2000) }
    }

    if (item.kind === 'wall') {
        const wall = floor.walls.find(entry => entry.id === item.id)
        if (!wall) return null
        return { x: (wall.a.x + wall.b.x) / 2000, y: elevation + 1.4, z: (wall.a.y + wall.b.y) / 2000, r: Math.max(2, wallLength(wall) / 1500) }
    }

    return null
}

const walkBlocked = (floor: Floor, p: Vec2, radius = 220): boolean => {
    for (const wall of floor.walls) {
        if (wall.kind === 'separator' || wall.hidden) continue

        const hit = closestPointOnSegment(p, wall.a, wall.b)
        if (hit.distance > wall.thickness / 2 + radius) continue

        const offset = hit.t * wallLength(wall)
        const passable = floor.openings.some(opening => opening.wallId === wall.id
            && (opening.kind === 'door' || opening.kind === 'opening' || opening.kind === 'gate')
            && offset > opening.offset - opening.width / 2 + radius * 0.4
            && offset < opening.offset + opening.width / 2 - radius * 0.4)

        if (!passable) return true
    }

    for (const object of floor.objects) {
        if (object.hidden || object.size.h < 400 || object.elevation > 1200) continue
        const dx = p.x - object.position.x
        const dy = p.y - object.position.y
        const r = (Math.min(object.size.w, object.size.d) / 2) * 0.8
        if (dx * dx + dy * dy < r * r) return true
    }

    return false
}

const walkStart = (floor: Floor): { point: Vec2, yaw: number } => {
    const entrance = floor.openings.find(opening => opening.isMainEntrance) ?? floor.openings.find(opening => opening.kind === 'door')
    const geometry = getFloorGeometry(floor)

    if (entrance) {
        const wall = floor.walls.find(entry => entry.id === entrance.wallId)
        if (wall) {
            const p = pointOnWall(wall, entrance.offset)
            const n = wallNormal(wall)
            const s = entrance.swing === 'A' ? 1 : -1
            const inside = { x: p.x + n.x * s * 900, y: p.y + n.y * s * 900 }
            const facing = { x: n.x * s, y: n.y * s }
            return { point: inside, yaw: Math.atan2(-facing.x, -facing.y) }
        }
    }

    const box = geometry.buildingBox
    return { point: box ? { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 } : { x: 3000, y: 3000 }, yaw: 0 }
}

export const WalkController = ({ floor, floorY }: { floor: Floor, floorY: number }): ReactNode => {
    const walk = useStudio(state => state.walk)
    const { camera, gl } = useThree()
    const keys = useRef(new Set<string>())
    const yaw = useRef(0)
    const pitch = useRef(0)
    const floorRef = useRef(floor)
    floorRef.current = floor

    useEffect(() => {
        if (!walk) return

        const start = walkStart(floorRef.current)
        camera.position.set(start.point.x / 1000, floorY + 1.6, start.point.y / 1000)
        yaw.current = start.yaw
        pitch.current = -0.05

        const perspective = camera as THREE.PerspectiveCamera
        if (perspective.isPerspectiveCamera) {
            perspective.fov = 62
            perspective.updateProjectionMatrix()
        }

        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
            if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
                keys.current.add(event.code)
                event.preventDefault()
                event.stopImmediatePropagation()
            }
            if (event.code === 'Escape' || event.code === 'KeyQ') {
                event.stopImmediatePropagation()
                useStudio.getState().setWalk(false)
            }
        }

        const onKeyUp = (event: KeyboardEvent) => keys.current.delete(event.code)

        let dragging = false
        let lastX = 0
        let lastY = 0

        const onPointerDown = (event: PointerEvent) => {
            dragging = true
            lastX = event.clientX
            lastY = event.clientY
        }

        const onPointerMove = (event: PointerEvent) => {
            if (!dragging) return
            yaw.current -= (event.clientX - lastX) * 0.0045
            pitch.current = Math.max(-1.2, Math.min(1.2, pitch.current - (event.clientY - lastY) * 0.0035))
            lastX = event.clientX
            lastY = event.clientY
        }

        const onPointerUp = () => {
            dragging = false
        }

        const element = gl.domElement
        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('keyup', onKeyUp, true)
        element.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerUp)

        return () => {
            window.removeEventListener('keydown', onKeyDown, true)
            window.removeEventListener('keyup', onKeyUp, true)
            element.removeEventListener('pointerdown', onPointerDown)
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerUp)
            keys.current.clear()
            if (perspective.isPerspectiveCamera) {
                perspective.fov = 40
                perspective.updateProjectionMatrix()
            }
        }
    }, [walk, camera, gl, floorY])

    useFrame((_, delta) => {
        if (!walk) return

        const pressed = keys.current
        const speed = (pressed.has('ShiftLeft') || pressed.has('ShiftRight') ? 3.2 : 1.6) * Math.min(delta, 0.05)
        const forward = (pressed.has('KeyW') || pressed.has('ArrowUp') ? 1 : 0) - (pressed.has('KeyS') || pressed.has('ArrowDown') ? 1 : 0)
        const strafe = (pressed.has('KeyD') ? 1 : 0) - (pressed.has('KeyA') ? 1 : 0)
        const turn = (pressed.has('ArrowLeft') ? 1 : 0) - (pressed.has('ArrowRight') ? 1 : 0)

        yaw.current += turn * Math.min(delta, 0.05) * 1.8

        if (forward || strafe) {
            const fx = -Math.sin(yaw.current)
            const fz = -Math.cos(yaw.current)
            const rx = Math.cos(yaw.current)
            const rz = -Math.sin(yaw.current)
            const dx = (fx * forward + rx * strafe) * speed
            const dz = (fz * forward + rz * strafe) * speed
            const current = { x: camera.position.x * 1000, y: camera.position.z * 1000 }
            const tryMove = (mx: number, mz: number) => {
                const next = { x: current.x + mx * 1000, y: current.y + mz * 1000 }
                if (walkBlocked(floorRef.current, next)) return false
                camera.position.x += mx
                camera.position.z += mz
                current.x = next.x
                current.y = next.y
                return true
            }

            if (!tryMove(dx, dz)) {
                tryMove(dx, 0)
                tryMove(0, dz)
            }
        }

        camera.position.y = floorY + 1.6
        camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ')
    })

    return null
}

export const SunLight = ({ bounds, quality }: { bounds: SceneBounds, quality: RenderQuality }): ReactNode => {
    const sun = useStudio(state => state.sun)
    const latitude = useStudio(state => state.project.site.latitude)
    const northAngle = useStudio(state => state.project.site.northAngle)
    const light = useRef<THREE.DirectionalLight>(null)
    const { scene } = useThree()

    const { azimuth, elevation } = solarPosition(latitude, sun.dayOfYear, sun.hour)
    const visibleElevation = Math.max(elevation, 6)
    const north = northVector(northAngle)
    const east = eastVector(northAngle)
    const az = (azimuth * Math.PI) / 180
    const el = (visibleElevation * Math.PI) / 180
    const hx = north.x * Math.cos(az) + east.x * Math.sin(az)
    const hz = north.y * Math.cos(az) + east.y * Math.sin(az)
    const distance = bounds.radius * 3 + 20
    const [cx, cy, cz] = bounds.center
    const position: [number, number, number] = [cx + hx * Math.cos(el) * distance, cy + Math.sin(el) * distance, cz + hz * Math.cos(el) * distance]
    const daylight = elevation > 0
    const intensity = daylight ? 1.2 + Math.min(1.4, elevation / 35) : 0.35
    const color = elevation < 12 && daylight ? '#ffd8a8' : daylight ? '#fff4e2' : '#9fb3d9'
    const shadowSize = quality === 'realistic' ? 4096 : 2048
    const extent = bounds.radius * 1.4 + 2

    useEffect(() => {
        const current = light.current
        if (!current) return
        scene.add(current.target)
        current.target.position.set(cx, cy, cz)
        current.target.updateMatrixWorld()
        return () => {
            scene.remove(current.target)
        }
    }, [scene, cx, cy, cz])

    return (
        <directionalLight
            ref={light}
            position={position}
            intensity={intensity}
            color={color}
            castShadow={quality !== 'draft'}
            shadow-mapSize={[shadowSize, shadowSize]}
            shadow-camera-left={-extent}
            shadow-camera-right={extent}
            shadow-camera-top={extent}
            shadow-camera-bottom={-extent}
            shadow-camera-near={0.5}
            shadow-camera-far={distance * 2 + 40}
            shadow-bias={-0.0004}
            shadow-normalBias={0.03}
        />
    )
}

export const SectionClipper = ({ bounds }: { bounds: SceneBounds }): ReactNode => {
    const section = useStudio(state => state.section)
    const { gl } = useThree()

    useEffect(() => {
        if (!section.enabled) {
            gl.clippingPlanes = []
            return
        }

        const axisIndex = section.axis === 'x' ? 0 : 2
        const min = bounds.min[axisIndex] - 0.5
        const max = bounds.max[axisIndex] + 0.5
        const value = min + (max - min) * section.position
        const normal = section.axis === 'x' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, -1)
        gl.clippingPlanes = [new THREE.Plane(normal, value)]

        return () => {
            gl.clippingPlanes = []
        }
    }, [section, bounds, gl])

    return null
}

export const Ground = ({ project, bounds }: { project: Project, bounds: SceneBounds }): ReactNode => {
    const plotGeometry = useMemo(() => planShapeGeometry(project.site.plot), [project.site.plot])
    const grassPreset = getMaterialPreset('ground-grass')
    const plotMaterial = useMemo(() => {
        const texture = grassPreset ? getPresetTexture(grassPreset, project.site.groundColor) : null
        return mat('#ffffff', 1, 0, { map: texture })
    }, [grassPreset, project.site.groundColor])

    useEffect(() => () => plotGeometry.dispose(), [plotGeometry])

    const size = bounds.radius * 12 + 60

    return (
        <group position={[0, -GROUND_DROP, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bounds.center[0], -0.01, bounds.center[2]]} receiveShadow>
                <planeGeometry args={[size, size]} />
                <meshStandardMaterial color='#d9d2c4' roughness={1} />
            </mesh>
            <mesh geometry={plotGeometry} material={plotMaterial} position={[0, 0.001, 0]} receiveShadow />
        </group>
    )
}

export const VastuOverlay3D = ({ project, floor, y }: { project: Project, floor: Floor, y: number }): ReactNode => {
    const layers = useStudio(state => state.layers)
    const frame = getFrame(project, floor)
    const show = layers.zones || layers.mandala

    const result = useMemo(() => {
        if (!show || typeof document === 'undefined') return null

        const overlay = zoneOverlay(frame)
        const box = bbox(frameBoxPolygon(frame))
        const width = box.maxX - box.minX
        const height = box.maxY - box.minY
        if (width <= 0 || height <= 0) return null

        const canvasWidth = 1024
        const canvasHeight = Math.max(64, Math.round((1024 * height) / width))
        const canvas = document.createElement('canvas')
        canvas.width = canvasWidth
        canvas.height = canvasHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return null

        const toCanvas = (p: Vec2): [number, number] => [((p.x - box.minX) / width) * canvasWidth, ((p.y - box.minY) / height) * canvasHeight]
        const path = (points: Vec2[]) => {
            ctx.beginPath()
            points.forEach((point, index) => {
                const [px, py] = toCanvas(point)
                if (index === 0) ctx.moveTo(px, py)
                else ctx.lineTo(px, py)
            })
            ctx.closePath()
        }

        if (layers.zones) {
            for (const zone of overlay.zones) {
                path(zone.polygon)
                ctx.fillStyle = zone.color
                ctx.globalAlpha = 0.32
                ctx.fill()
                ctx.globalAlpha = 0.9
                ctx.strokeStyle = zone.color
                ctx.lineWidth = 3
                ctx.stroke()
                const [lx, ly] = toCanvas(zone.labelAt)
                ctx.globalAlpha = 1
                ctx.fillStyle = '#ffffff'
                ctx.font = `700 ${project.vastu.zoneSystem === 32 ? 22 : 40}px sans-serif`
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                ctx.strokeStyle = zone.color
                ctx.lineWidth = 6
                ctx.strokeText(zone.short, lx, ly)
                ctx.fillText(zone.short, lx, ly)
            }
        }

        if (layers.mandala && project.vastu.mandala !== 'none') {
            const cells = mandalaCells(frame, project.vastu.mandala)
            for (const cell of cells) {
                path(cell.polygon)
                ctx.globalAlpha = cell.group === 'brahma' ? 0.35 : 0.08
                ctx.fillStyle = cell.group === 'brahma' ? '#d7b24a' : '#a0522d'
                ctx.fill()
                ctx.globalAlpha = 0.7
                ctx.strokeStyle = '#7a3f22'
                ctx.lineWidth = 2
                ctx.stroke()
            }

            if (layers.devatas && project.vastu.mandala === '81') {
                ctx.globalAlpha = 1
                ctx.fillStyle = '#5a2c16'
                ctx.textAlign = 'center'
                ctx.textBaseline = 'middle'
                for (const cell of cells) {
                    if (!cell.devata || cell.group === 'inner') continue
                    if (cell.group === 'brahma' && !(cell.row === 4 && cell.col === 4)) continue
                    const [cx, cy] = toCanvas(cell.centre)
                    ctx.font = cell.group === 'brahma' ? '700 30px serif' : '600 14px serif'
                    ctx.fillText(cell.devata, cx, cy)
                }
            }
        }

        if (layers.brahmasthan) {
            path(overlay.brahmasthan)
            ctx.globalAlpha = 0.35
            ctx.fillStyle = ZONE_INFO.C.color
            ctx.fill()
            ctx.globalAlpha = 1
            ctx.setLineDash([12, 8])
            ctx.strokeStyle = '#b8912c'
            ctx.lineWidth = 3
            ctx.stroke()
            ctx.setLineDash([])
        }

        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 4

        return { texture, cx: (box.minX + box.maxX) / 2000, cz: (box.minY + box.maxY) / 2000, w: width / 1000, h: height / 1000 }
    }, [show, frame, layers.zones, layers.mandala, layers.devatas, layers.brahmasthan, project.vastu.mandala, project.vastu.zoneSystem])

    useEffect(() => () => result?.texture.dispose(), [result])

    if (!result) return null

    return (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[result.cx, y + 0.03, result.cz]} renderOrder={6}>
            <planeGeometry args={[result.w, result.h]} />
            <meshBasicMaterial map={result.texture} transparent depthWrite={false} opacity={0.92} polygonOffset polygonOffsetFactor={-4} toneMapped={false} />
        </mesh>
    )
}

export const ApiBinder = ({ floorY }: { floorY: number }): ReactNode => {
    const { camera, gl, scene } = useThree()

    useEffect(() => {
        viewportApi.dropToPlan = (clientX, clientY) => {
            const rect = gl.domElement.getBoundingClientRect()
            const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
            const raycaster = new THREE.Raycaster()
            raycaster.setFromCamera(ndc, camera)
            const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -floorY)
            const hit = new THREE.Vector3()
            if (!raycaster.ray.intersectPlane(plane, hit)) return null
            return { x: Math.round(hit.x * 1000), y: Math.round(hit.z * 1000) }
        }

        viewportApi.capture = () => {
            try {
                gl.render(scene, camera)
                return gl.domElement.toDataURL('image/png')
            }
            catch {
                return null
            }
        }

        return () => {
            viewportApi.dropToPlan = null
            viewportApi.capture = null
        }
    }, [camera, gl, scene, floorY])

    return null
}
