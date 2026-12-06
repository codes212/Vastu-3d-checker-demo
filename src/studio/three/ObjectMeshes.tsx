import type { ReactNode } from 'react'
import type { Floor, PlacedObject, SelectionItem } from '@/studio/model/types'

import * as THREE from 'three'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { TransformControls } from '@react-three/drei'
import { getAsset } from '@/studio/assets/catalog'
import { buildAssetModel, disposeModel, loadGltfModel } from '@/studio/three/builders'
import { GROUND_DROP } from '@/studio/three/building'
import { highlightMat } from '@/studio/three/materials3d'
import { useStudio } from '@/studio/store/studio'

/** Live THREE groups of placed objects, used by the transform gizmo. */
export const objectGroups = new Map<string, THREE.Group>()

const outlineMaterial = new THREE.LineBasicMaterial({ color: '#3f74d8', transparent: true, opacity: 0.95, depthTest: false })
const hoverMaterial = new THREE.LineBasicMaterial({ color: '#3f74d8', transparent: true, opacity: 0.45, depthTest: false })

interface ObjectMeshProps {
    object: PlacedObject
    groundLevel: boolean
    selected: boolean
    hovered: boolean
    highlighted: boolean
    onSelect: (item: SelectionItem, additive: boolean) => void
    onHover: (item: SelectionItem | null) => void
}

export const ObjectMesh = memo(({ object, groundLevel, selected, hovered, highlighted, onSelect, onHover }: ObjectMeshProps): ReactNode => {
    const asset = getAsset(object.assetId)
    const groupRef = useRef<THREE.Group>(null)
    const materialsKey = JSON.stringify(object.materials)
    const [gltf, setGltf] = useState<THREE.Group | null>(null)

    const model = useMemo(() => asset ? buildAssetModel(asset, object.size, object.materials) : null, [asset, object.size, materialsKey])

    useEffect(() => () => {
        if (model) disposeModel(model)
    }, [model])

    useEffect(() => {
        if (!asset?.model?.url) return
        let cancelled = false
        loadGltfModel(asset.model.url, object.size)
            .then(loaded => {
                if (!cancelled) setGltf(loaded)
            })
            .catch(error => console.error(`Could not load the model for ${asset.name}`, error))
        return () => {
            cancelled = true
        }
    }, [asset, object.size])

    useEffect(() => {
        const current = groupRef.current
        if (!current) return
        objectGroups.set(object.id, current)
        return () => {
            if (objectGroups.get(object.id) === current) objectGroups.delete(object.id)
        }
    }, [object.id])

    const edges = useMemo(() => {
        const geometry = new THREE.BoxGeometry(object.size.w / 1000 + 0.04, object.size.h / 1000 + 0.04, object.size.d / 1000 + 0.04)
        const result = new THREE.EdgesGeometry(geometry)
        geometry.dispose()
        return result
    }, [object.size])

    useEffect(() => () => edges.dispose(), [edges])

    if (!asset || !model || object.hidden) return null

    const drop = groundLevel && (asset.mount === 'outdoor') ? -GROUND_DROP : 0
    const item: SelectionItem = { kind: 'object', id: object.id }

    return (
        <group
            ref={groupRef}
            position={[object.position.x / 1000, object.elevation / 1000 + drop, object.position.y / 1000]}
            rotation={[0, -(object.rotation * Math.PI) / 180, 0]}
            userData={{ objectId: object.id, drop }}
            onClick={event => {
                event.stopPropagation()
                if (event.delta > 4) return
                onSelect(item, event.nativeEvent.shiftKey)
            }}
            onPointerOver={event => {
                event.stopPropagation()
                onHover(item)
            }}
            onPointerOut={() => onHover(null)}
        >
            <primitive object={gltf ?? model} />
            {(selected || hovered) && (
                <lineSegments geometry={edges} material={selected ? outlineMaterial : hoverMaterial} position={[0, object.size.h / 2000, 0]} renderOrder={5} />
            )}
            {highlighted && (
                <mesh position={[0, object.size.h / 2000, 0]} material={highlightMat()} renderOrder={4}>
                    <boxGeometry args={[object.size.w / 1000 + 0.1, object.size.h / 1000 + 0.1, object.size.d / 1000 + 0.1]} />
                </mesh>
            )}
        </group>
    )
})

ObjectMesh.displayName = 'ObjectMesh'

interface GizmoProps {
    floor: Floor
    floorY: number
}

/** Move, rotate and resize gizmo for the selected object, writing straight back to the model. */
export const ObjectGizmo = ({ floor, floorY }: GizmoProps): ReactNode => {
    const selection = useStudio(state => state.selection)
    const transformMode = useStudio(state => state.transformMode)
    const snap = useStudio(state => state.snap)
    const angleSnap = useStudio(state => state.angleSnap)
    const gridSize = useStudio(state => state.gridSize)
    const walk = useStudio(state => state.walk)
    const comparison = useStudio(state => state.comparison)
    const [target, setTarget] = useState<THREE.Group | null>(null)
    const dragging = useRef(false)

    const selectedId = selection.length === 1 && selection[0].kind === 'object' ? selection[0].id : null
    const object = selectedId ? floor.objects.find(entry => entry.id === selectedId) : undefined
    const asset = object ? getAsset(object.assetId) : null

    useEffect(() => {
        if (!selectedId) {
            setTarget(null)
            return
        }

        let frame = 0
        const find = () => {
            const group = objectGroups.get(selectedId)
            if (group) setTarget(group)
            else frame = window.requestAnimationFrame(find)
        }

        find()

        return () => window.cancelAnimationFrame(frame)
    }, [selectedId, floor])

    if (!object || !asset || !target || object.locked || walk || comparison?.showing === 'before') return null

    const mode = transformMode === 'rotate' ? 'rotate' : transformMode === 'resize' ? 'scale' : 'translate'
    const vertical = asset.mount === 'wall' || asset.mount === 'ceiling' || asset.mount === 'roof'

    const readBack = (commitScale: boolean) => {
        const state = useStudio.getState()
        const drop = typeof target.userData.drop === 'number' ? target.userData.drop : 0
        const x = Math.round(target.position.x * 1000)
        const y = Math.round(target.position.z * 1000)
        const elevation = Math.max(0, Math.round((target.position.y - drop) * 1000))
        let rotation = (-target.rotation.y * 180) / Math.PI
        rotation = Math.round(((rotation % 360) + 360) % 360 * 10) / 10

        const recipe = (draft: Floor) => {
            const entry = draft.objects.find(candidate => candidate.id === object.id)
            if (!entry) return
            entry.position = { x, y }
            entry.elevation = elevation
            entry.rotation = rotation

            if (commitScale) {
                const sx = Math.abs(target.scale.x)
                const sy = Math.abs(target.scale.y)
                const sz = Math.abs(target.scale.z)
                if (asset.resizable.w) entry.size.w = Math.max(30, Math.round(object.size.w * sx))
                if (asset.resizable.h) entry.size.h = Math.max(5, Math.round(object.size.h * sy))
                if (asset.resizable.d) entry.size.d = Math.max(5, Math.round(object.size.d * sz))
            }
        }

        state.liveFloor(draft => recipe(draft as unknown as Floor))
    }

    void floorY

    return (
        <TransformControls
            object={target}
            mode={mode}
            showX={mode !== 'rotate'}
            showY={mode === 'rotate' || mode === 'scale' || vertical}
            showZ={mode !== 'rotate'}
            translationSnap={snap ? gridSize / 2000 : null}
            rotationSnap={angleSnap ? Math.PI / 12 : null}
            scaleSnap={snap ? 0.05 : null}
            size={0.8}
            onMouseDown={() => {
                dragging.current = true
                useStudio.getState().beginTransaction()
            }}
            onObjectChange={() => {
                if (!dragging.current || mode === 'scale') return
                readBack(false)
            }}
            onMouseUp={() => {
                if (!dragging.current) return
                dragging.current = false
                readBack(mode === 'scale')
                target.scale.set(1, 1, 1)
                useStudio.getState().endTransaction()
            }}
        />
    )
}
