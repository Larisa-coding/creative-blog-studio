import { templateById } from '@/features/carousel/catalog'
import {
  composeTemplate,
  type Palette,
  type Recipe,
  type RecipeNode,
  type Template,
} from '@/features/carousel/recipe'
import { charBudget, packBlocks, parseSource, slideCopy } from '@/features/carousel/splitText'
import type { CarouselDocument, Slide, SourceSlide } from '@/types/scene'
import { id } from '@/utils/helpers'

type Rel = readonly [number, number, number, number]

const lowerBox = (box: Rel): Rel => {
  const [x, y, width, height] = box
  const nextY = 0.5 + y * 0.46
  const nextHeight = Math.min(height * 0.46, Math.max(0.03, 0.97 - nextY))
  return [x, nextY, width, nextHeight]
}

const shiftNode = (node: RecipeNode): RecipeNode => {
  if (node.k === 'line') {
    return {
      ...node,
      a: [node.a[0], 0.5 + node.a[1] * 0.46],
      b: [node.b[0], 0.5 + node.b[1] * 0.46],
    }
  }
  return { ...node, box: lowerBox(node.box) }
}

const ensurePhotoSlot = (recipe: Recipe): Recipe => {
  if (recipe.nodes.some((node) => node.k === 'image')) return recipe
  return {
    ...recipe,
    nodes: [
      { k: 'image', box: [0.06, 0.05, 0.88, 0.42], frame: '$ink' },
      ...recipe.nodes.map(shiftNode),
    ],
  }
}

const withPhotos = (template: Template): Template => ({
  ...template,
  cover: ensurePhotoSlot(template.cover),
  inner: ensurePhotoSlot(template.inner),
  end: ensurePhotoSlot(template.end),
})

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
  const imageAssetIds = input.imageAssetIds?.length
    ? input.imageAssetIds
    : imageIdsFromSlides(input.slides)
  let template = templateById(input.templateId)
  if (input.palette) template = { ...template, palette: input.palette }
  if (imageAssetIds.length) template = withPhotos(template)
  const total = input.sourceSlides.length
  const slides = input.sourceSlides.map((source, index) => {
    const copy = slideCopy(source)
    const role = index === 0 ? 'cover' : index === total - 1 && total > 1 ? 'end' : 'inner'
    const imageAssetId = imageAssetIds.length
      ? (imageAssetIds[index] ?? imageAssetIds[index % imageAssetIds.length] ?? null)
      : null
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
    {
      id: id(),
      blocks: [{ id: id(), kind: 'heading' as const, text: 'Новый слайд', emphasis: false }],
    },
  ]
  return materialize({ ...doc, sourceSlides, sourceRaw: doc.sourceRaw })
}
