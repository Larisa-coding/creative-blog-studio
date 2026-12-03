import type { CarouselDocument, SceneObject, Slide, TextureId } from '@/types/scene'
import { id } from '@/utils/helpers'

const patchSlide = (doc: CarouselDocument, slideId: string, patch: (slide: Slide) => Slide): CarouselDocument => ({
  ...doc,
  slides: doc.slides.map((slide) => (slide.id === slideId ? patch(slide) : slide)),
})

const textureOf = (texture: TextureId, amount = 0.4) => ({
  texture,
  textureAmount: amount,
})

export const applyEffect = (
  doc: CarouselDocument,
  slideId: string,
  effect: string,
  selected: SceneObject[],
): CarouselDocument => {
  if (effect === 'grain') return patchSlide(doc, slideId, (slide) => ({ ...slide, background: { ...slide.background, ...textureOf('grain', 0.45) } }))
  if (effect === 'noise') return patchSlide(doc, slideId, (slide) => ({ ...slide, background: { ...slide.background, ...textureOf('noise', 0.35) } }))
  if (effect === 'paper') return patchSlide(doc, slideId, (slide) => ({ ...slide, background: { ...slide.background, ...textureOf('paper', 0.55) } }))
  if (effect === 'halftone') return patchSlide(doc, slideId, (slide) => ({ ...slide, background: { ...slide.background, ...textureOf('halftone', 0.4) } }))
  if (effect === 'film' || effect === 'vintage') {
    return patchSlide(doc, slideId, (slide) => ({
      ...slide,
      background: {
        ...slide.background,
        ...textureOf('film', 0.4),
        tint: effect === 'vintage' ? '#c6a27a' : slide.background.tint,
        tintOpacity: effect === 'vintage' ? 0.18 : slide.background.tintOpacity,
      },
    }))
  }
  if (effect === 'gradient' || effect === 'chrome') {
    return patchSlide(doc, slideId, (slide) => ({
      ...slide,
      background: {
        ...slide.background,
        gradient: {
          from: effect === 'chrome' ? '#d7d7d7' : slide.background.fill,
          to: effect === 'chrome' ? '#6d6d6d' : '#ff3b1a',
          angle: effect === 'chrome' ? 120 : 160,
        },
      },
    }))
  }
  if (effect === 'blur' || effect === 'glow' || effect === 'shadow') {
    const ids = new Set(selected.map((object) => object.id))
    return patchSlide(doc, slideId, (slide) => ({
      ...slide,
      objects: slide.objects.map((object) => {
        if (!ids.has(object.id)) return object
        if (effect === 'blur' && object.type === 'image') {
          return { ...object, filters: { ...object.filters, blur: Math.min(24, object.filters.blur + 6) } }
        }
        if ((effect === 'glow' || effect === 'shadow') && (object.type === 'text' || object.type === 'image')) {
          return {
            ...object,
            shadowColor: effect === 'glow' ? '#d6ff3c' : '#000000',
            shadowBlur: effect === 'glow' ? 22 : 16,
            shadowOffsetX: effect === 'shadow' && object.type === 'text' ? 4 : 0,
            shadowOffsetY: effect === 'shadow' && object.type === 'text' ? 6 : 0,
          }
        }
        return object
      }),
    }))
  }
  if (effect === 'glass' || effect === 'border' || effect === 'collage') {
    return patchSlide(doc, slideId, (slide) => {
      const extra: SceneObject[] = []
      if (effect === 'glass') {
        extra.push({
          id: id(),
          name: 'Стекло',
          type: 'shape',
          shape: 'rect',
          x: doc.width * 0.12,
          y: doc.height * 0.18,
          width: doc.width * 0.76,
          height: doc.height * 0.28,
          rotation: 0,
          opacity: 0.28,
          locked: false,
          visible: true,
          groupId: null,
          fill: '#ffffff',
          stroke: '#ffffff',
          strokeWidth: 1,
          cornerRadius: 8,
        })
      }
      if (effect === 'border') {
        extra.push({
          id: id(),
          name: 'Рамка',
          type: 'shape',
          shape: 'rect',
          x: doc.width * 0.05,
          y: doc.height * 0.04,
          width: doc.width * 0.9,
          height: doc.height * 0.92,
          rotation: 0,
          opacity: 1,
          locked: true,
          visible: true,
          groupId: 'decor',
          fill: 'rgba(0,0,0,0)',
          stroke: '#141311',
          strokeWidth: 3,
          cornerRadius: 0,
        })
      }
      if (effect === 'collage') {
        const image = selected.find((object) => object.type === 'image')
        if (image && image.type === 'image') {
          extra.push({
            ...image,
            id: id(),
            name: 'Сдвиг',
            x: image.x + 28,
            y: image.y + 36,
            rotation: image.rotation - 4,
            opacity: 0.92,
          })
        }
      }
      return { ...slide, objects: [...slide.objects, ...extra] }
    })
  }
  return doc
}

export const activeEffectIds = (slide: Slide, selected: SceneObject[]): string[] => {
  const ids: string[] = []
  const { texture, tint, tintOpacity, gradient } = slide.background
  if (texture === 'grain') ids.push('grain')
  if (texture === 'noise') ids.push('noise')
  if (texture === 'paper') ids.push('paper')
  if (texture === 'halftone') ids.push('halftone')
  if (texture === 'film') ids.push(tint && tintOpacity > 0.05 ? 'vintage' : 'film')
  if (gradient) ids.push(gradient.from === '#d7d7d7' && gradient.to === '#6d6d6d' ? 'chrome' : 'gradient')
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
