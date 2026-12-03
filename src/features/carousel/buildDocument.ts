import { templateById } from '@/features/carousel/catalog'
import { composeTemplate, type Palette, type RecipeNode, type Template } from '@/features/carousel/recipe'
import { charBudget, packBlocks, parseSource, slideCopy } from '@/features/carousel/splitText'
import type { CarouselDocument, Slide, SourceSlide } from '@/types/scene'
import { id } from '@/utils/helpers'

const withPhotoCover = (template: Template): Template => {
  if (template.cover.nodes.some((node) => node.k === 'image')) return template
  const nodes: RecipeNode[] = [
    { k: 'image', box: [0.06, 0.05, 0.88, 0.48], frame: '$ink' },
    { k: 'text', role: 'kicker', box: [0.06, 0.56, 0.6, 0.04], face: 'mono', size: 0.02, color: '$accent', track: 3 },
    { k: 'text', role: 'title', box: [0.06, 0.62, 0.88, 0.16], face: 'display', size: 0.052, color: '$ink', line: 0.96 },
    { k: 'text', role: 'body', box: [0.06, 0.8, 0.88, 0.14], face: 'body', size: 0.024, color: '$ink' },
  ]
  return { ...template, cover: { ...template.cover, nodes } }
}

const imageIdsFromSlides = (slides: Slide[] | undefined): string[] => {
  const ids: string[] = []
  for (const slide of slides ?? []) {
    for (const object of slide.objects) {
      if (object.type === 'image' && !ids.includes(object.assetId)) ids.push(object.assetId)
    }
  }
  return ids
}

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
  slides?: Slide[]
  coverPhoto?: boolean
  palette?: Palette | null
}): CarouselDocument => {
  const imageAssetIds = input.imageAssetIds?.length ? input.imageAssetIds : imageIdsFromSlides(input.slides)
  let template = templateById(input.templateId)
  if (input.palette) template = { ...template, palette: input.palette }
  if (input.coverPhoto && imageAssetIds.length) template = withPhotoCover(template)
  const total = input.sourceSlides.length
  const slides = input.sourceSlides.map((source, index) => {
    const copy = slideCopy(source)
    const role = index === 0 ? 'cover' : index === total - 1 && total > 1 ? 'end' : 'inner'
    const imageAssetId = imageAssetIds.length ? (imageAssetIds[index] ?? imageAssetIds[index % imageAssetIds.length] ?? null) : null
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
      imageAssetId,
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
    coverPhoto: Boolean(input.coverPhoto && imageAssetIds.length),
    palette: input.palette ?? null,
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
