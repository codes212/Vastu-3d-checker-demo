import type { Project } from '@/studio/model/types'

import { getFloorGeometry } from '@/studio/geometry/rooms'
import { bbox } from '@/studio/geometry/polygon'
import { normalizeProject } from '@/studio/model/factory'
import { getRoomTypeInfo } from '@/studio/model/roomTypes'

export interface PlanPreview {
    w: number
    h: number
    walls: number[][]
    rooms: Array<{ p: number[], c: string }>
}

export interface ProjectListItem {
    id: string
    name: string
    propertyType: string
    floorsCount: number
    roomsCount: number
    preview: PlanPreview | null
    createdAt: string
    updatedAt: string
}

export interface VersionListItem {
    id: string
    label: string
    note: string | null
    summary: { applicable?: number, passed?: number, findings?: number, counts?: Record<string, number> } | null
    createdAt: string
}

class ApiError extends Error {
    status: number

    constructor(message: string, status: number) {
        super(message)
        this.status = status
    }
}

const request = async <T>(url: string, init?: RequestInit): Promise<T> => {
    let response: Response

    try {
        response = await fetch(url, { credentials: 'same-origin', ...init })
    }
    catch {
        throw new ApiError('The studio could not reach the server. Check your connection and try again.', 0)
    }

    const text = await response.text()
    let payload: unknown = null

    try {
        payload = text ? JSON.parse(text) : null
    }
    catch {
        payload = null
    }

    if (!response.ok) {
        const message = (payload as { message?: string } | null)?.message ?? `Request failed (${response.status}).`
        throw new ApiError(message, response.status)
    }

    return payload as T
}

const round = (value: number) => Math.round(value * 10) / 10

export const buildPreview = (project: Project): PlanPreview | null => {
    const floor = [...project.floors].sort((a, b) => Math.abs(a.level) - Math.abs(b.level))[0]
    if (!floor) return null

    const points = floor.walls.flatMap(wall => [wall.a, wall.b])
    const source = points.length >= 2 ? points : project.site.plot
    const box = bbox(source)
    const width = Math.max(1, box.maxX - box.minX)
    const height = Math.max(1, box.maxY - box.minY)
    const scale = 100 / Math.max(width, height)
    const geometry = getFloorGeometry(floor)

    return {
        w: round(width * scale),
        h: round(height * scale),
        walls: floor.walls.filter(wall => wall.kind !== 'separator' && wall.kind !== 'compound').slice(0, 400).map(wall => [
            round((wall.a.x - box.minX) * scale),
            round((wall.a.y - box.minY) * scale),
            round((wall.b.x - box.minX) * scale),
            round((wall.b.y - box.minY) * scale)
        ]),
        rooms: floor.rooms.slice(0, 80).flatMap(room => {
            const polygon = geometry.rooms.get(room.id)?.polygon
            if (!polygon) return []
            return [{ p: polygon.flatMap(point => [round((point.x - box.minX) * scale), round((point.y - box.minY) * scale)]), c: getRoomTypeInfo(room.type).fill }]
        })
    }
}

const serializable = (project: Project): Project => ({
    ...project,
    floors: project.floors.map(floor => floor.underlay?.localOnly
        ? { ...floor, underlay: { ...floor.underlay, src: null } }
        : floor)
})

export const listProjects = async (): Promise<ProjectListItem[]> => {
    const result = await request<{ projects: ProjectListItem[] }>('/api/projects')
    return result.projects
}

export const loadProject = async (id: string): Promise<Project> => {
    const result = await request<{ project: unknown }>(`/api/projects/${encodeURIComponent(id)}`)
    return normalizeProject(result.project)
}

export const createRemoteProject = async (project: Project): Promise<{ id: string, updatedAt: string }> => request('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: serializable(project), preview: buildPreview(project) })
})

export const saveRemoteProject = async (project: Project): Promise<{ id: string, updatedAt: string }> => {
    if (!project.id) return createRemoteProject(project)

    return request(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: serializable(project), preview: buildPreview(project) })
    })
}

export const deleteRemoteProject = async (id: string): Promise<void> => {
    await request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export const listVersions = async (projectId: string): Promise<VersionListItem[]> => {
    const result = await request<{ versions: VersionListItem[] }>(`/api/projects/${encodeURIComponent(projectId)}/versions`)
    return result.versions
}

export const createVersion = async (projectId: string, label: string, project: Project, summary: unknown, note?: string): Promise<string> => {
    const result = await request<{ id: string }>(`/api/projects/${encodeURIComponent(projectId)}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, note, project: serializable(project), summary })
    })

    return result.id
}

export const loadVersion = async (projectId: string, versionId: string): Promise<{ label: string, createdAt: string, project: Project }> => {
    const result = await request<{ version: { label: string, createdAt: string, project: unknown } }>(`/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}`)
    return { label: result.version.label, createdAt: result.version.createdAt, project: normalizeProject(result.version.project) }
}

export const deleteVersion = async (projectId: string, versionId: string): Promise<void> => {
    await request(`/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}`, { method: 'DELETE' })
}

export const uploadPlanImage = async (blob: Blob): Promise<string> => {
    const result = await request<{ url: string }>('/api/uploads', {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'image/png' },
        body: blob
    })

    return result.url
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError
