import { templateById, TEMPLATES } from '@/features/carousel/catalog'
import { writeCarouselEn } from '@/features/carousel/copywriteEn'
import { ANGLE_EN, TEMPLATE_EN } from '@/i18n/catalogEn'
import type { Locale } from '@/i18n/locale'
import { tintPalette, type Swatch } from '@/features/carousel/colors'
import { COPY_ANGLES, writeCarousel, type CopyAngle } from '@/features/carousel/copywrite'
import type { DraftSource } from '@/features/carousel/draftText'
import { materialize } from '@/features/carousel/buildDocument'
import { charBudget, packBlocks, parseSource } from '@/features/carousel/splitText'
import type { CarouselDocument } from '@/types/scene'

const variedTemplates = (preferredId: string | undefined, allow: (templateId: string) => boolean): string[] => {
  const picked: string[] = []
  const categories = new Set<string>()
  const take = (templateId: string) => {
    if (picked.length >= 4 || picked.includes(templateId) || !allow(templateId)) return
    picked.push(templateId)
    categories.add(templateById(templateId).category)
  }
  if (preferredId) take(preferredId)
  for (const template of TEMPLATES) {
    if (categories.has(template.category)) continue
    take(template.id)
  }
  for (const template of TEMPLATES) take(template.id)
  return picked
}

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
  templateId?: string
  locale?: Locale
}): CarouselProposal[] => {
  const chosen = variedTemplates(input.templateId, input.allow)
  const custom = input.ownText.trim()
  return chosen.map((templateId, index) => {
    const template = templateById(templateId)
    const angle = COPY_ANGLES[index % COPY_ANGLES.length] ?? 'hook'
    const locale = input.locale ?? 'ru'
    const raw = custom || input.drafts?.[index] || (locale === 'en' ? writeCarouselEn(input.topic, input.keywords, angle) : writeCarousel(input.topic, input.keywords, angle))
    const palette = input.swatches.length ? tintPalette(template.palette, input.swatches) : null
    const sourceSlides = packBlocks(parseSource(raw), charBudget(input.width, input.height, template.density))
    const face = locale === 'en' ? TEMPLATE_EN[templateId] : undefined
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
      kicker: face?.kicker,
    })
    return {
      id: `${templateId}-${angle}`,
      templateId,
      name: face?.name ?? template.name,
      angle,
      note: custom
        ? locale === 'en' ? 'Your text' : 'Ваш текст'
        : input.draftSource === 'model'
          ? `${locale === 'en' ? ANGLE_EN[angle] : angleLabel(angle)} · ${locale === 'en' ? 'model' : 'нейросеть'}`
          : `${locale === 'en' ? ANGLE_EN[angle] : angleLabel(angle)} · ${locale === 'en' ? 'on device' : 'на устройстве'}`,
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
