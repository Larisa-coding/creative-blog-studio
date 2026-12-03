import JSZip from 'jszip'
import { z } from 'zod'
import { createProject, getProject, listAssets, putAsset } from '@/database/projects'
import type { AssetRecord, ProjectKind } from '@/types/project'
import { tr } from '@/i18n/locale'
import { id } from '@/utils/helpers'

const archiveSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(['carousel', 'reel']),
  document: z.unknown(),
  assets: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['image', 'video', 'audio', 'font', 'export']),
      name: z.string(),
      mime: z.string(),
      file: z.string(),
    }),
  ),
})

export const exportProjectArchive = async (projectId: string): Promise<Blob> => {
  const project = await getProject(projectId)
  if (!project) throw new Error(tr('Проект не найден', 'Project not found'))
  const assets = await listAssets(projectId)
  const zip = new JSZip()
  const manifest = {
    name: project.name,
    kind: project.kind,
    document: project.document,
    assets: assets.map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      name: asset.name,
      mime: asset.mime,
      file: `assets/${asset.id}`,
    })),
  }
  zip.file('project.json', JSON.stringify(manifest))
  for (const asset of assets) {
    zip.file(`assets/${asset.id}`, asset.blob)
  }
  return zip.generateAsync({ type: 'blob' })
}

export const importProjectArchive = async (file: Blob): Promise<string> => {
  const zip = await JSZip.loadAsync(file)
  const jsonFile = zip.file('project.json')
  if (!jsonFile) throw new Error(tr('В архиве нет project.json', 'The archive has no project.json'))
  const parsed = archiveSchema.parse(JSON.parse(await jsonFile.async('string')))
  const idMap = new Map(parsed.assets.map((asset) => [asset.id, id()]))
  let documentText = JSON.stringify(parsed.document)
  for (const [from, to] of idMap) documentText = documentText.split(from).join(to)
  const record = await createProject({
    name: parsed.name,
    kind: parsed.kind as ProjectKind,
    document: JSON.parse(documentText) as unknown,
  })
  for (const asset of parsed.assets) {
    const packed = zip.file(asset.file)
    if (!packed) continue
    const blob = await packed.async('blob')
    const stored: AssetRecord = {
      id: idMap.get(asset.id) ?? id(),
      projectId: record.id,
      kind: asset.kind,
      name: asset.name,
      mime: asset.mime,
      blob: new Blob([blob], { type: asset.mime }),
    }
    await putAsset(stored)
  }
  return record.id
}
