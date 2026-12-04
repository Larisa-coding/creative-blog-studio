import { contrastText } from '@/features/carousel/colors'
import type { CarouselDocument, LineObject, SceneObject, ShapeObject, Slide, StickerObject, TextureId } from '@/types/scene'
import { id } from '@/utils/helpers'

const textureOf = (texture: TextureId, amount = 0.4) => ({
  texture,
  textureAmount: amount,
})

const named = (slide: Slide, name: string) => slide.objects.some((object) => object.name === name)

const without = (slide: Slide, name: string): Slide => ({
  ...slide,
  objects: slide.objects.filter((object) => object.name !== name),
})

const lineOf = (name: string, points: number[], stroke: string): LineObject => ({
  id: id(),
  name,
  type: 'line',
  x: 0,
  y: 0,
  width: 8,
  height: 8,
  rotation: 0,
  opacity: 0.22,
  locked: true,
  visible: true,
  groupId: 'decor',
  points,
  stroke,
  strokeWidth: 1,
})

const dotOf = (x: number, y: number, size: number, fill: string): ShapeObject => ({
  id: id(),
  name: 'Точки',
  type: 'shape',
  shape: 'ellipse',
  x,
  y,
  width: size,
  height: size,
  rotation: 0,
  opacity: 0.28,
  locked: true,
  visible: true,
  groupId: 'decor',
  fill,
  stroke: '',
  strokeWidth: 0,
  cornerRadius: 0,
})

const tapeOf = (x: number, y: number, width: number, rotation: number): StickerObject => ({
  id: id(),
  name: 'Скотч',
  type: 'sticker',
  sticker: 'tape',
  fill: '#e8c25a',
  x,
  y,
  width,
  height: width * 0.28,
  rotation,
  opacity: 0.92,
  locked: true,
  visible: true,
  groupId: 'decor',
})

const squareStep = (width: number) => width / 12

const gridObjects = (doc: CarouselDocument, slide: Slide): SceneObject[] => {
  const stroke = contrastText(slide.background.fill)
  const step = squareStep(doc.width)
  const objects: SceneObject[] = []
  for (let x = step; x < doc.width - 1; x += step) {
    objects.push(lineOf('Сетка', [x, 0, x, doc.height], stroke))
  }
  for (let y = step; y < doc.height - 1; y += step) {
    objects.push(lineOf('Сетка', [0, y, doc.width, y], stroke))
  }
  return objects
}

const dotObjects = (doc: CarouselDocument, slide: Slide): SceneObject[] => {
  const fill = contrastText(slide.background.fill)
  const step = squareStep(doc.width) * 2
  const size = Math.max(4, doc.width * 0.005)
  const objects: SceneObject[] = []
  for (let x = step; x < doc.width - 1; x += step) {
    for (let y = step; y < doc.height - 1; y += step) {
      objects.push(dotOf(x - size / 2, y - size / 2, size, fill))
    }
  }
  return objects
}

const tapeObjects = (doc: CarouselDocument): SceneObject[] => [
  tapeOf(doc.width * 0.06, doc.height * 0.05, doc.width * 0.28, -12),
  tapeOf(doc.width * 0.62, doc.height * 0.08, doc.width * 0.26, 8),
]

const clearShadow = (object: SceneObject): SceneObject => {
  if (object.type === 'text') return { ...object, shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0 }
  if (object.type === 'image') return { ...object, shadowColor: '', shadowBlur: 0 }
  return object
}

const effectIsOn = (slide: Slide, effect: string): boolean => activeEffectIds(slide, []).includes(effect)

const turnOff = (slide: Slide, effect: string): Slide => {
  if (effect === 'grid') return without(slide, 'Сетка')
  if (effect === 'dots') return without(slide, 'Точки')
  if (effect === 'tape') return without(slide, 'Скотч')
  if (effect === 'grain' || effect === 'noise' || effect === 'paper' || effect === 'halftone' || effect === 'film') {
    return { ...slide, background: { ...slide.background, texture: 'none', textureAmount: 0 } }
  }
  if (effect === 'vintage') {
    return { ...slide, background: { ...slide.background, texture: 'none', textureAmount: 0, tint: null, tintOpacity: 0 } }
  }
  if (effect === 'gradient' || effect === 'chrome') return { ...slide, background: { ...slide.background, gradient: null } }
  if (effect === 'blur') {
    return {
      ...slide,
      objects: slide.objects.map((object) => (object.type === 'image' ? { ...object, filters: { ...object.filters, blur: 0 } } : object)),
    }
  }
  if (effect === 'glow' || effect === 'shadow') return { ...slide, objects: slide.objects.map(clearShadow) }
  if (effect === 'glass') return without(slide, 'Стекло')
  if (effect === 'border') return without(slide, 'Рамка')
  if (effect === 'collage') return without(slide, 'Сдвиг')
  return slide
}

const paint = (doc: CarouselDocument, slide: Slide, effect: string, selected: SceneObject[]): Slide => {
  const base = turnOff(slide, effect)
  if (effect === 'grid') return { ...base, objects: [...base.objects, ...gridObjects(doc, slide)] }
  if (effect === 'dots') return { ...base, objects: [...base.objects, ...dotObjects(doc, slide)] }
  if (effect === 'tape') return { ...base, objects: [...base.objects, ...tapeObjects(doc)] }
  if (effect === 'grain') return { ...base, background: { ...base.background, ...textureOf('grain', 0.72) } }
  if (effect === 'noise') return { ...base, background: { ...base.background, ...textureOf('noise', 0.7) } }
  if (effect === 'paper') return { ...base, background: { ...base.background, ...textureOf('paper', 0.5) } }
  if (effect === 'halftone') return { ...base, background: { ...base.background, ...textureOf('halftone', 0.8) } }
  if (effect === 'film' || effect === 'vintage') {
    return {
      ...base,
      background: {
        ...base.background,
        ...textureOf('film', 0.62),
        tint: effect === 'vintage' ? '#c6a27a' : base.background.tint,
        tintOpacity: effect === 'vintage' ? 0.28 : base.background.tintOpacity,
      },
    }
  }
  if (effect === 'gradient' || effect === 'chrome') {
    return {
      ...base,
      background: {
        ...base.background,
        gradient: {
          from: effect === 'chrome' ? '#f2f2f2' : slide.background.fill,
          to: effect === 'chrome' ? '#5c5c5c' : '#ff3b1a',
          angle: effect === 'chrome' ? 120 : 160,
        },
      },
    }
  }
  if (effect === 'blur' || effect === 'glow' || effect === 'shadow') {
    const chosen = selected.length ? selected : base.objects
    const ids = new Set(chosen.map((object) => object.id))
    return {
      ...base,
      objects: base.objects.map((object) => {
        if (!ids.has(object.id)) return object
        if (effect === 'blur' && object.type === 'image') return { ...object, filters: { ...object.filters, blur: 8 } }
        if (effect === 'glow' && object.type === 'text') return { ...object, shadowColor: '#d6ff3c', shadowBlur: 28, shadowOffsetX: 0, shadowOffsetY: 0 }
        if (effect === 'glow' && object.type === 'image') return { ...object, shadowColor: '#d6ff3c', shadowBlur: 28 }
        if (effect === 'shadow' && object.type === 'text') return { ...object, shadowColor: '#000000', shadowBlur: 18, shadowOffsetX: 0, shadowOffsetY: 8 }
        if (effect === 'shadow' && object.type === 'image') return { ...object, shadowColor: '#000000', shadowBlur: 18 }
        return object
      }),
    }
  }
  if (effect === 'glass') {
    const glass: ShapeObject = {
      id: id(),
      name: 'Стекло',
      type: 'shape',
      shape: 'rect',
      x: doc.width * 0.1,
      y: doc.height * 0.16,
      width: doc.width * 0.8,
      height: doc.height * 0.32,
      rotation: -2,
      opacity: 0.42,
      locked: true,
      visible: true,
      groupId: 'decor',
      fill: '#ffffff',
      stroke: '#ffffff',
      strokeWidth: 2,
      cornerRadius: 18,
    }
    return { ...base, objects: [...base.objects, glass] }
  }
  if (effect === 'border') {
    const frame: ShapeObject = {
      id: id(),
      name: 'Рамка',
      type: 'shape',
      shape: 'rect',
      x: doc.width * 0.04,
      y: doc.height * 0.03,
      width: doc.width * 0.92,
      height: doc.height * 0.94,
      rotation: 0,
      opacity: 1,
      locked: true,
      visible: true,
      groupId: 'decor',
      fill: 'rgba(0,0,0,0)',
      stroke: contrastText(slide.background.fill),
      strokeWidth: 8,
      cornerRadius: 0,
    }
    return { ...base, objects: [...base.objects, frame] }
  }
  if (effect === 'collage') {
    const image = selected.find((object) => object.type === 'image')
    if (image && image.type === 'image') {
      return { ...base, objects: [...base.objects, { ...image, id: id(), name: 'Сдвиг', x: image.x + 28, y: image.y + 36, rotation: image.rotation - 4 }] }
    }
    const scrap: ShapeObject = {
      id: id(),
      name: 'Сдвиг',
      type: 'shape',
      shape: 'rect',
      x: doc.width * 0.58,
      y: doc.height * 0.62,
      width: doc.width * 0.28,
      height: doc.height * 0.18,
      rotation: -6,
      opacity: 0.9,
      locked: true,
      visible: true,
      groupId: 'decor',
      fill: '#f4efe4',
      stroke: contrastText(slide.background.fill),
      strokeWidth: 4,
      cornerRadius: 2,
    }
    return { ...base, objects: [...base.objects, scrap] }
  }
  return slide
}

export const applyEffect = (
  doc: CarouselDocument,
  slideId: string | string[],
  effect: string,
  selected: SceneObject[],
): CarouselDocument => {
  const ids = new Set(Array.isArray(slideId) ? slideId : [slideId])
  const targets = doc.slides.filter((slide) => ids.has(slide.id))
  const remove = targets.length > 0 && targets.every((slide) => effectIsOn(slide, effect))
  return {
    ...doc,
    slides: doc.slides.map((slide) => {
      if (!ids.has(slide.id)) return slide
      return remove ? turnOff(slide, effect) : paint(doc, slide, effect, selected)
    }),
  }
}

export const activeEffectIds = (slide: Slide, selected: SceneObject[]): string[] => {
  const ids: string[] = []
  const { texture, tint, tintOpacity, gradient } = slide.background
  if (texture === 'grain') ids.push('grain')
  if (texture === 'noise') ids.push('noise')
  if (texture === 'paper') ids.push('paper')
  if (texture === 'halftone') ids.push('halftone')
  if (texture === 'film') ids.push(tint && tintOpacity > 0.05 ? 'vintage' : 'film')
  if (gradient) ids.push(gradient.to === '#5c5c5c' ? 'chrome' : 'gradient')
  if (named(slide, 'Сетка')) ids.push('grid')
  if (named(slide, 'Точки')) ids.push('dots')
  if (named(slide, 'Скотч')) ids.push('tape')
  const targets = selected.length ? selected : slide.objects
  if (targets.some((object) => object.type === 'image' && object.filters.blur > 0)) ids.push('blur')
  if (targets.some((object) => (object.type === 'text' || object.type === 'image') && object.shadowColor === '#d6ff3c' && object.shadowBlur > 0)) ids.push('glow')
  if (targets.some((object) => (object.type === 'text' || object.type === 'image') && object.shadowColor === '#000000' && object.shadowBlur > 0)) ids.push('shadow')
  if (slide.objects.some((object) => object.name === 'Стекло')) ids.push('glass')
  if (slide.objects.some((object) => object.name === 'Рамка')) ids.push('border')
  if (slide.objects.some((object) => object.name === 'Сдвиг')) ids.push('collage')
  return ids
}

export const EFFECTS: { id: string; label: string }[] = [
  { id: 'grid', label: 'Сетка' },
  { id: 'dots', label: 'Точки' },
  { id: 'tape', label: 'Скотч' },
  { id: 'grain', label: 'Зерно' },
  { id: 'noise', label: 'Шум' },
  { id: 'paper', label: 'Бумага' },
  { id: 'vintage', label: 'Винтаж' },
  { id: 'film', label: 'Плёнка' },
  { id: 'blur', label: 'Размытие' },
  { id: 'gradient', label: 'Градиент' },
  { id: 'glow', label: 'Свечение' },
  { id: 'shadow', label: 'Тень' },
  { id: 'halftone', label: 'Полутон' },
  { id: 'chrome', label: 'Хром' },
  { id: 'glass', label: 'Стекло' },
  { id: 'border', label: 'Рамка' },
  { id: 'collage', label: 'Коллаж' },
]
