import type { CarouselDocument, SceneObject, ShapeObject, Slide, StickerName, TextObject } from '@/types/scene'
import { tr } from '@/i18n/locale'
import { clamp, id } from '@/utils/helpers'

export const patchSlide = (
  doc: CarouselDocument,
  index: number,
  recipe: (slide: Slide) => Slide,
): CarouselDocument => ({
  ...doc,
  slides: doc.slides.map((slide, slideIndex) => (slideIndex === index ? recipe(slide) : slide)),
})

export const replaceObject = (doc: CarouselDocument, index: number, object: SceneObject): CarouselDocument =>
  patchSlide(doc, index, (slide) => ({
    ...slide,
    objects: slide.objects.map((item) => (item.id === object.id ? object : item)),
  }))

export const replaceImageAsset = (doc: CarouselDocument, objectId: string, nextAssetId: string): CarouselDocument => {
  const current = doc.slides.flatMap((slide) => slide.objects).find((object) => object.id === objectId)
  if (!current || current.type !== 'image' || !nextAssetId) return doc
  const previous = current.assetId
  return {
    ...doc,
    slides: doc.slides.map((slide) => ({
      ...slide,
      objects: slide.objects.map((object) => {
        if (object.type !== 'image') return object
        const sameFrame = object.id === objectId
        const samePhoto = Boolean(previous) && object.assetId === previous
        if (!sameFrame && !samePhoto) return object
        return { ...object, assetId: nextAssetId, focusX: 0.5, focusY: 0.5 }
      }),
    })),
  }
}

export const setImageFocus = (doc: CarouselDocument, assetId: string, focusX: number, focusY: number): CarouselDocument => ({
  ...doc,
  slides: doc.slides.map((slide) => ({
    ...slide,
    objects: slide.objects.map((object) =>
      object.type === 'image' && object.assetId === assetId
        ? { ...object, focusX: clamp(focusX, 0, 1), focusY: clamp(focusY, 0, 1) }
        : object,
    ),
  })),
})

export const removeObjects = (doc: CarouselDocument, index: number, ids: string[]): CarouselDocument =>
  patchSlide(doc, index, (slide) => ({
    ...slide,
    objects: slide.objects.filter((object) => !ids.includes(object.id) || object.locked),
  }))

export const duplicateObjects = (doc: CarouselDocument, index: number, ids: string[]): { doc: CarouselDocument; ids: string[] } => {
  const created: string[] = []
  const next = patchSlide(doc, index, (slide) => ({
    ...slide,
    objects: [
      ...slide.objects,
      ...slide.objects
        .filter((object) => ids.includes(object.id))
        .map((object) => {
          const copyId = id()
          created.push(copyId)
          return { ...object, id: copyId, name: `${object.name} ${tr('копия', 'copy')}`, x: object.x + 24, y: object.y + 24 }
        }),
    ],
  }))
  return { doc: next, ids: created }
}

export const orderObjects = (doc: CarouselDocument, index: number, ids: string[], direction: -1 | 1): CarouselDocument =>
  patchSlide(doc, index, (slide) => {
    const objects = slide.objects.slice()
    const indexes = objects
      .map((object, objectIndex) => (ids.includes(object.id) ? objectIndex : -1))
      .filter((objectIndex) => objectIndex >= 0)
    const ordered = direction > 0 ? indexes.sort((a, b) => b - a) : indexes.sort((a, b) => a - b)
    for (const objectIndex of ordered) {
      const target = objectIndex + direction
      if (target < 0 || target >= objects.length) continue
      const [item] = objects.splice(objectIndex, 1)
      objects.splice(target, 0, item!)
    }
    return { ...slide, objects }
  })

export const alignObjects = (
  doc: CarouselDocument,
  index: number,
  ids: string[],
  edge: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom',
): CarouselDocument =>
  patchSlide(doc, index, (slide) => ({
    ...slide,
    objects: slide.objects.map((object) => {
      if (!ids.includes(object.id) || object.locked) return object
      if (edge === 'left') return { ...object, x: 48 }
      if (edge === 'right') return { ...object, x: doc.width - object.width - 48 }
      if (edge === 'center') return { ...object, x: (doc.width - object.width) / 2 }
      if (edge === 'top') return { ...object, y: 48 }
      if (edge === 'bottom') return { ...object, y: doc.height - object.height - 48 }
      return { ...object, y: (doc.height - object.height) / 2 }
    }),
  }))

export const groupObjects = (doc: CarouselDocument, index: number, ids: string[], groupId: string | null): CarouselDocument =>
  patchSlide(doc, index, (slide) => ({
    ...slide,
    objects: slide.objects.map((object) => (ids.includes(object.id) ? { ...object, groupId } : object)),
  }))

const base = (partial: SceneObject): SceneObject => partial

export const createText = (doc: CarouselDocument): TextObject => ({
  id: id(),
  name: tr('Текст', 'Text'),
  type: 'text',
  role: 'free',
  text: tr('Новый текст', 'New text'),
  x: doc.width * 0.12,
  y: doc.height * 0.4,
  width: doc.width * 0.76,
  height: doc.height * 0.16,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  groupId: null,
  fontFamily: 'Manrope',
  fontSize: doc.width * 0.05,
  fontStyle: 'normal',
  fill: '#141311',
  align: 'left',
  lineHeight: 1.15,
  letterSpacing: 0,
  stroke: '',
  strokeWidth: 0,
  shadowColor: '',
  shadowBlur: 0,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
})

const shapeName = (shape: ShapeObject['shape']): string => {
  if (shape === 'ellipse') return tr('Круг', 'Circle')
  if (shape === 'triangle') return tr('Треугольник', 'Triangle')
  if (shape === 'diamond') return tr('Ромб', 'Diamond')
  return tr('Прямоугольник', 'Rectangle')
}

export const createShape = (doc: CarouselDocument, shape: ShapeObject['shape'], cornerRadius = 0): SceneObject =>
  base({
    id: id(),
    name: shapeName(shape),
    type: 'shape',
    shape,
    x: doc.width * 0.2,
    y: doc.height * 0.2,
    width: doc.width * 0.28,
    height: doc.height * 0.16,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    groupId: null,
    fill: '#ff3b1a',
    stroke: '',
    strokeWidth: 0,
    cornerRadius,
  })

export const createLine = (doc: CarouselDocument): SceneObject => ({
  id: id(),
  name: tr('Линия', 'Line'),
  type: 'line',
  x: 0,
  y: 0,
  width: doc.width,
  height: doc.height,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  groupId: null,
  points: [doc.width * 0.12, doc.height * 0.5, doc.width * 0.88, doc.height * 0.5],
  stroke: '#141311',
  strokeWidth: 4,
})

export const createSticker = (doc: CarouselDocument, sticker: StickerName = 'star'): SceneObject => ({
  id: id(),
  name: sticker,
  type: 'sticker',
  sticker,
  fill: '#d6ff3c',
  x: doc.width * 0.7,
  y: doc.height * 0.12,
  width: doc.width * 0.16,
  height: doc.width * 0.16,
  rotation: 8,
  opacity: 1,
  locked: false,
  visible: true,
  groupId: null,
})

export const createImageObject = (doc: CarouselDocument, assetId: string): SceneObject => ({
  id: id(),
  name: tr('Фото', 'Photo'),
  type: 'image',
  assetId,
  x: doc.width * 0.15,
  y: doc.height * 0.15,
  width: doc.width * 0.7,
  height: doc.height * 0.45,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  groupId: null,
  cornerRadius: 0,
  mask: 'none',
  frameColor: '#141311',
  frameWidth: 0,
  filters: { blur: 0, brightness: 0, contrast: 0, saturation: 0, noise: 0 },
  shadowColor: '',
  shadowBlur: 0,
})
