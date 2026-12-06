import type { ReactNode } from 'react'

import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

export interface RoomLabelItem {
    id: string
    position: [number, number, number]
    name: string
    sub: string
}

/**
 * Lightweight replacement for drei's <Html> room labels.
 * drei creates one React root per label and unmounts it inside a layout effect,
 * which crashes React 19 with "Failed to execute 'removeChild' on 'Node'".
 * Here the labels are plain DOM nodes managed imperatively and positioned every frame.
 */
export const RoomLabels = ({ items }: { items: RoomLabelItem[] }): ReactNode => {
    const gl = useThree(state => state.gl)
    const camera = useThree(state => state.camera)
    const size = useThree(state => state.size)

    const anchorRef = useRef<THREE.Group>(null)
    const containerRef = useRef<HTMLDivElement | null>(null)
    const nodesRef = useRef(new Map<string, HTMLDivElement>())
    const vector = useMemo(() => new THREE.Vector3(), [])

    // One overlay container per label set, attached next to the WebGL canvas.
    useEffect(() => {
        const parent = gl.domElement.parentNode as HTMLElement | null
        if (!parent) return

        const container = document.createElement('div')
        container.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;'
        parent.appendChild(container)
        containerRef.current = container

        const nodes = nodesRef.current
        return () => {
            nodes.clear()
            containerRef.current = null
            if (container.parentNode) container.parentNode.removeChild(container)
        }
    }, [gl])

    // Sync label nodes with the item list.
    useEffect(() => {
        const container = containerRef.current
        if (!container) return

        const nodes = nodesRef.current
        const wanted = new Set(items.map(item => item.id))

        for (const [id, node] of nodes) {
            if (!wanted.has(id)) {
                node.remove()
                nodes.delete(id)
            }
        }

        for (const item of items) {
            let node = nodes.get(item.id)
            if (!node || node.parentNode !== container) {
                node = document.createElement('div')
                node.className = 'studio-room-label'
                node.style.visibility = 'hidden'
                container.appendChild(node)
                nodes.set(item.id, node)
            }

            node.textContent = item.name
            if (item.sub) {
                const span = document.createElement('span')
                span.textContent = item.sub
                node.appendChild(span)
            }
        }
    }, [items, gl])

    useFrame(() => {
        const anchor = anchorRef.current
        if (!anchor) return

        const byId = new Map(items.map(item => [item.id, item]))
        for (const [id, node] of nodesRef.current) {
            const item = byId.get(id)
            if (!item) continue

            vector.set(item.position[0], item.position[1], item.position[2]).applyMatrix4(anchor.matrixWorld).project(camera)
            if (vector.z > 1 || vector.z < -1) {
                node.style.visibility = 'hidden'
                continue
            }

            const x = (vector.x + 1) / 2 * size.width
            const y = (1 - vector.y) / 2 * size.height
            node.style.visibility = 'visible'
            node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
    })

    return <group ref={anchorRef} />
}
