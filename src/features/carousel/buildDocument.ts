import { templateById } from '@/features/carousel/catalog'
import { readableFill } from '@/features/carousel/colors'
import { composeTemplate, type Palette, type Recipe, type RecipeNode, type Template } from '@/features/carousel/recipe'
import { charBudget, packBlocks, parseSource, slideCopy } from '@/features/carousel/splitText'
import type { CarouselDocument, ImageObject, SceneObject, Slide, SourceSlide } from '@/types/scene'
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
    nodes: [{ k: 'image', box: [0.06, 0.05, 0.88, 0.42], frame: '$ink' }, ...recipe.nodes.map(shiftNode)],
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
  kicker?: string
}): CarouselDocument => {
  const imageAssetIds = input.imageAssetIds?.length ? input.imageAssetIds : imageIdsFromSlides(input.slides)
  let template = templateById(input.templateId)
  if (input.palette) {
    const accent =
      readableFill(input.palette.accent, template.palette.bg) === input.palette.accent &&
      readableFill(input.palette.accent, template.palette.paper) === input.palette.accent
        ? input.palette.accent
        : template.palette.accent
    template = { ...template, palette: { ...template.palette, accent } }
  }
  if (input.kicker) template = { ...template, kicker: input.kicker }
  if (imageAssetIds.length) template = withPhotos(template)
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
    slides: slides.map(repairSlideContrast),
    coverPhoto: Boolean(input.coverPhoto && imageAssetIds.length),
    palette: input.palette ?? null,
  }
}

const coversPoint = (object: SceneObject, x: number, y: number): boolean =>
  x >= object.x && y >= object.y && x <= object.x + object.width && y <= object.y + object.height

export const repairSlideContrast = (slide: Slide): Slide => ({
  ...slide,
  objects: slide.objects.map((object) => {
    if (object.type !== 'text' || !object.fill) return object
    const x = object.x + object.width / 2
    const y = object.y + object.height / 2
    let surface = slide.background.fill
    for (let index = slide.objects.length - 1; index >= 0; index -= 1) {
      const other = slide.objects[index]
      if (!other || other.id === object.id || !other.visible || other.opacity < 0.5) continue
      if (!coversPoint(other, x, y)) continue
      if (other.type === 'image') return object
      if (other.type === 'shape' && other.fill) {
        surface = other.fill
        break
      }
    }
    const fill = readableFill(object.fill, surface)
    return fill === object.fill ? object : { ...object, fill }
  }),
})

const photoObject = (
  assetId: string,
  box: { x: number; y: number; width: number; height: number },
): ImageObject => ({
  id: id(),
  name: 'Фото',
  type: 'image',
  assetId,
  ...box,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  groupId: null,
  cornerRadius: 0,
  mask: 'none',
  frameColor: '#141311',
  frameWidth: Math.max(3, box.width * 0.01),
  filters: { blur: 0, brightness: 0, contrast: 0, saturation: 0, noise: 0 },
  shadowColor: '',
  shadowBlur: 0,
})

const lowerPoint = (value: number, canvas: number): number => canvas * (0.5 + (value / canvas) * 0.46)

const shiftObject = (object: SceneObject, canvas: number): SceneObject => {
  if (object.type === 'line') {
    return {
      ...object,
      points: object.points.map((value, index) => (index % 2 === 1 ? lowerPoint(value, canvas) : value)),
    }
  }
  const y = lowerPoint(object.y, canvas)
  const height = Math.min(object.height * 0.46, Math.max(12, canvas * 0.97 - y))
  return { ...object, y, height }
}

const assetIdsIn = (doc: CarouselDocument): string[] => {
  const ids: string[] = []
  for (const slide of doc.slides) {
    for (const object of slide.objects) {
      if (object.type === 'image' && object.assetId && !ids.includes(object.assetId)) ids.push(object.assetId)
    }
  }
  return ids
}

export const copyPhotoOntoEverySlide = (doc: CarouselDocument): CarouselDocument => {
  const ids = assetIdsIn(doc)
  if (!ids.length) return { ...doc, slides: doc.slides.map(repairSlideContrast) }
  let changed = false
  const slides = doc.slides.map((slide, index) => {
    const assetId = ids[index % ids.length] ?? ids[0]
    if (!assetId) return slide
    if (slide.objects.some((object) => object.type === 'image' && object.assetId)) return slide
    const empty = slide.objects.find((object) => object.type === 'image' && !object.assetId)
    if (empty) {
      changed = true
      return {
        ...slide,
        objects: slide.objects.map((object) => (object.id === empty.id && object.type === 'image' ? { ...object, assetId } : object)),
      }
    }
    const frame = slide.objects.find((object) => object.type === 'shape' && object.groupId === 'frame')
    if (frame) {
      changed = true
      return {
        ...slide,
        objects: slide.objects.map((object) =>
          object.id === frame.id
            ? photoObject(assetId, { x: object.x, y: object.y, width: object.width, height: object.height })
            : object,
        ),
      }
    }
    changed = true
    const box = {
      x: doc.width * 0.06,
      y: doc.height * 0.05,
      width: doc.width * 0.88,
      height: doc.height * 0.42,
    }
    return {
      ...slide,
      objects: [photoObject(assetId, box), ...slide.objects.map((object) => shiftObject(object, doc.height))],
    }
  })
  return {
    ...doc,
    slides: (changed ? slides : doc.slides).map(repairSlideContrast),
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
