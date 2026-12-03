import { db, migrateDocument } from '@/database/db'
import type { AppSettings, AssetRecord, ProjectKind, ProjectRecord, ProjectStatus } from '@/types/project'
import { FORMAT_VERSION } from '@/types/project'
import { id } from '@/utils/helpers'

export type ProjectSummary = {
  id: string
  name: string
  kind: ProjectKind
  status: ProjectStatus
  createdAt: number
  updatedAt: number
}

export const listProjects = async (): Promise<ProjectSummary[]> => {
  const rows = await db.projects.orderBy('updatedAt').reverse().toArray()
  return rows.map(({ id: projectId, name, kind, status, createdAt, updatedAt }) => ({
    id: projectId,
    name,
    kind,
    status,
    createdAt,
    updatedAt,
  }))
}

export const getProject = async (projectId: string): Promise<ProjectRecord | null> => {
  const row = await db.projects.get(projectId)
  if (!row) return null
  return { ...row, document: migrateDocument(row.document as { version?: number }) }
}

export const createProject = async (input: {
  name: string
  kind: ProjectKind
  document: unknown
}): Promise<ProjectRecord> => {
  const now = Date.now()
  const record: ProjectRecord = {
    id: id(),
    name: input.name,
    kind: input.kind,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    formatVersion: FORMAT_VERSION,
    document: input.document,
  }
  await db.projects.add(record)
  return record
}

export const saveProject = async (record: ProjectRecord): Promise<void> => {
  await db.projects.put({ ...record, updatedAt: Date.now(), formatVersion: FORMAT_VERSION })
}

export const renameProject = async (projectId: string, name: string): Promise<void> => {
  await db.projects.update(projectId, { name, updatedAt: Date.now() })
}

export const markExported = async (projectId: string): Promise<void> => {
  await db.projects.update(projectId, { status: 'exported', updatedAt: Date.now() })
}

export const deleteProject = async (projectId: string): Promise<void> => {
  await db.transaction('rw', db.projects, db.assets, async () => {
    await db.assets.where('projectId').equals(projectId).delete()
    await db.projects.delete(projectId)
  })
}

export const duplicateProject = async (projectId: string): Promise<ProjectRecord | null> => {
  const source = await getProject(projectId)
  if (!source) return null
  const copy = await createProject({
    name: `${source.name} — копия`,
    kind: source.kind,
    document: structuredClone(source.document),
  })
  const assets = await db.assets.where('projectId').equals(projectId).toArray()
  await db.assets.bulkAdd(
    assets.map((asset) => ({
      ...asset,
      id: id(),
      projectId: copy.id,
      blob: asset.blob,
    })),
  )
  return copy
}

export const putAsset = async (asset: AssetRecord): Promise<void> => {
  await db.assets.put(asset)
}

export const getAsset = async (assetId: string): Promise<AssetRecord | undefined> => db.assets.get(assetId)

export const listAssets = async (projectId: string): Promise<AssetRecord[]> =>
  db.assets.where('projectId').equals(projectId).toArray()

export const deleteAsset = async (assetId: string): Promise<void> => {
  await db.assets.delete(assetId)
}

export const getSettings = async (): Promise<AppSettings> => {
  const row = await db.meta.get('settings')
  return row?.value ?? { performanceMode: 'auto' }
}

export const saveSettings = async (value: AppSettings): Promise<void> => {
  await db.meta.put({ key: 'settings', value })
}

export const readUsage = async (day: string): Promise<number> => (await db.usage.get(day))?.montages ?? 0

export const bumpUsage = async (day: string): Promise<void> => {
  const current = await readUsage(day)
  await db.usage.put({ day, montages: current + 1 })
}

export const storageEstimate = async (): Promise<{ usage: number; quota: number } | null> => {
  if (!navigator.storage?.estimate) return null
  const estimate = await navigator.storage.estimate()
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 }
}
