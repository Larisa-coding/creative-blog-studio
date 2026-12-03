import { templateById } from '@/features/carousel/catalog'
import { composeTemplate } from '@/features/carousel/recipe'
import { charBudget, packBlocks, parseSource, slideCopy } from '@/features/carousel/splitText'
import type { CarouselDocument, SourceSlide } from '@/types/scene'
import { id } from '@/utils/helpers'

export const buildDocument = (input: {
  formatId: string
  width: number
  height: number
  templateId: string
  raw: string
  imageAssetIds?: string[]
}): CarouselDocument => {
  const template = templateById(input.templateId)
  const blocks = parseSource(input.raw)
  const slides = packBlocks(blocks, charBudget(input.width, input.height, template.density))
  return materialize({
    formatId: input.formatId,
    width: input.width,
    height: input.height,
    templateId: template.id,
    sourceRaw: input.raw,
    sourceSlides: slides,
    imageAssetIds: input.imageAssetIds ?? [],
  })
}

export const materialize = (input: {
  formatId: string
  width: number
  height: number
  templateId: string
  sourceRaw: string
  sourceSlides: SourceSlide[]
  imageAssetIds?: string[]
}): CarouselDocument => {
  const template = templateById(input.templateId)
  const total = input.sourceSlides.length
  const slides = input.sourceSlides.map((source, index) => {
    const copy = slideCopy(source)
    const role = index === 0 ? 'cover' : index === total - 1 && total > 1 ? 'end' : 'inner'
    return composeTemplate(template, {
      role,
      kicker: copy.kicker,
      title: copy.title,
      subtitle: copy.subtitle,
      body: copy.body,
      page: index + 1,
      total,
      width: input.width,
      height: input.height,
      imageAssetId: input.imageAssetIds?.[index] ?? null,
    })
  })
  return {
    version: 1,
    formatId: input.formatId,
    width: input.width,
    height: input.height,
    templateId: template.id,
    sourceRaw: input.sourceRaw,
    sourceSlides: input.sourceSlides,
    slides,
  }
}

export const blankDocument = (width = 1080, height = 1350): CarouselDocument =>
  buildDocument({
    formatId: 'ig-portrait',
    width,
    height,
    templateId: 'editorial-masthead',
    raw: '# Новый слайд\n\nДобавьте текст или начните с пустого поля.',
  })

export const addEmptySlide = (doc: CarouselDocument): CarouselDocument => {
  const sourceSlides = [
    ...doc.sourceSlides,
    { id: id(), blocks: [{ id: id(), kind: 'heading' as const, text: 'Новый слайд', emphasis: false }] },
  ]
  return materialize({ ...doc, sourceSlides, sourceRaw: doc.sourceRaw })
}
