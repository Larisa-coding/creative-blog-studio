import { templateById, TEMPLATES } from '@/features/carousel/catalog'
import { tintPalette, type Swatch } from '@/features/carousel/colors'
import { COPY_ANGLES, writeCarousel, type CopyAngle } from '@/features/carousel/copywrite'
import type { DraftSource } from '@/features/carousel/draftText'
import { materialize } from '@/features/carousel/buildDocument'
import { charBudget, packBlocks, parseSource } from '@/features/carousel/splitText'
import type { CarouselDocument } from '@/types/scene'

const PHOTO_STYLES = ['fashion-crop', 'collage-frames', 'editorial-masthead', 'swiss-index']
const TEXT_STYLES = ['editorial-masthead', 'brutal-stamp', 'swiss-index', 'business-agenda']

export type CarouselProposal = {
  id: string
  templateId: string
  name: string
  angle: CopyAngle
  note: string
  document: CarouselDocument
}

export const proposeCarousels = (input: {
  topic: string
  keywords: string
  ownText: string
  formatId: string
  width: number
  height: number
  imageAssetIds: string[]
  swatches: Swatch[]
  allow: (templateId: string) => boolean
  drafts?: string[]
  draftSource?: DraftSource | null
}): CarouselProposal[] => {
  const preferred = input.imageAssetIds.length ? PHOTO_STYLES : TEXT_STYLES
  const ids = preferred.filter((templateId) => input.allow(templateId))
  const fallback = TEMPLATES.filter((template) => input.allow(template.id)).map((template) => template.id)
  const chosen = [...ids, ...fallback.filter((templateId) => !ids.includes(templateId))].slice(0, 4)
  const custom = input.ownText.trim()
  return chosen.map((templateId, index) => {
    const template = templateById(templateId)
    const angle = COPY_ANGLES[index % COPY_ANGLES.length] ?? 'hook'
    const raw = custom || input.drafts?.[index] || writeCarousel(input.topic, input.keywords, angle)
    const palette = input.swatches.length ? tintPalette(template.palette, input.swatches) : null
    const sourceSlides = packBlocks(parseSource(raw), charBudget(input.width, input.height, template.density))
    const document = materialize({
      formatId: input.formatId,
      width: input.width,
      height: input.height,
      templateId,
      sourceRaw: raw,
      sourceSlides,
      imageAssetIds: input.imageAssetIds,
      coverPhoto: input.imageAssetIds.length > 0,
      palette,
    })
    return {
      id: `${templateId}-${angle}`,
      templateId,
      name: template.name,
      angle,
      note: custom ? 'Ваш текст' : input.draftSource === 'model' ? `${angleLabel(angle)} · нейросеть` : `${angleLabel(angle)} · на устройстве`,
      document,
    }
  })
}

const angleLabel = (angle: CopyAngle): string => {
  if (angle === 'steps') return 'Шаги'
  if (angle === 'list') return 'Список'
  if (angle === 'story') return 'История'
  return 'Крючок'
}
