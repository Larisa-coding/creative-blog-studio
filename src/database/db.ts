import Dexie, { type Table } from 'dexie'
import type { AppSettings, AssetRecord, ProjectRecord, UsageRecord } from '@/types/project'

export class StudioDB extends Dexie {
  projects!: Table<ProjectRecord, string>
  assets!: Table<AssetRecord, string>
  usage!: Table<UsageRecord, string>
  meta!: Table<{ key: string; value: AppSettings }, string>

  constructor() {
    super('creative-studio')
    this.version(1).stores({
      projects: 'id, kind, updatedAt, name, status',
      assets: 'id, projectId, kind',
      usage: 'day',
      meta: 'key',
    })
  }
}

export const db = new StudioDB()

export const migrateDocument = <T extends { version?: number }>(document: T): T => {
  if (!document.version) {
    return { ...document, version: 1 }
  }
  return document
}
