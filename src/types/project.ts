export type ProjectKind = 'carousel' | 'reel'

export type ProjectStatus = 'draft' | 'exported'

export type ProjectRecord = {
  id: string
  name: string
  kind: ProjectKind
  status: ProjectStatus
  createdAt: number
  updatedAt: number
  formatVersion: 1
  document: unknown
}

export type AssetKind = 'image' | 'video' | 'audio' | 'font' | 'export'

export type AssetRecord = {
  id: string
  projectId: string
  kind: AssetKind
  name: string
  mime: string
  blob: Blob
}

export type UsageRecord = {
  day: string
  montages: number
}

export type AppSettings = {
  performanceMode: 'auto' | 'performance' | 'balanced' | 'compatibility'
}

export const FORMAT_VERSION = 1 as const
