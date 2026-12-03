import { describe, expect, it } from 'vitest'
import { copyPhotoOntoEverySlide, materialize } from '@/features/carousel/buildDocument'
import { TEMPLATES, templateById } from '@/features/carousel/catalog'
import { containBox, coverCrop } from '@/features/carousel/fitImage'
import { packBlocks, parseSource } from '@/features/carousel/splitText'

describe('photo frames', () => {
  it('crops a landscape photo to a portrait frame without changing its aspect', () => {
    const crop = coverCrop(4000, 3000, 800, 1000)
    expect(crop).toEqual({ x: 800, y: 0, width: 2400, height: 3000 })
    expect(crop && crop.width / crop.height).toBeCloseTo(800 / 1000, 5)
  })

  it('crops a portrait photo to a landscape frame from the center', () => {
    const crop = coverCrop(1000, 2000, 800, 400)
    expect(crop).toEqual({ x: 0, y: 750, width: 1000, height: 500 })
    expect(crop && crop.width / crop.height).toBeCloseTo(800 / 400, 5)
  })

  it('keeps the top of a portrait when the focus sits high, and the bottom when it sits low', () => {
    expect(coverCrop(1000, 2000, 800, 400, 0.5, 0)).toEqual({ x: 0, y: 0, width: 1000, height: 500 })
    expect(coverCrop(1000, 2000, 800, 400, 0.5, 1)).toEqual({ x: 0, y: 1500, width: 1000, height: 500 })
  })

  it('slides a landscape crop from the left edge to the right edge', () => {
    expect(coverCrop(4000, 3000, 800, 1000, 0, 0.5)?.x).toBe(0)
    expect(coverCrop(4000, 3000, 800, 1000, 1, 0.5)?.x).toBe(1600)
  })

  it('keeps a dragged box inside the slide', () => {
    expect(containBox(-80, 1400, 200, 200, 1080, 1350)).toEqual({
      x: 0,
      y: 1150,
      width: 200,
      height: 200,
    })
  })

  it('keeps dark type on a light template when an old palette washed the ink out', () => {
    const sourceSlides = packBlocks(parseSource('# Обложка\n\nТекст обложки'), 500)
    const document = materialize({
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      templateId: 'editorial-masthead',
      sourceRaw: '',
      sourceSlides,
      palette: { bg: '#f3eee6', ink: '#f7f1e8', accent: '#f3d7b5', muted: '#e6dfd3', paper: '#fffaf3', alt: '#f3eee6' },
    })
    const title = document.slides[0]?.objects.find((object) => object.type === 'text' && object.role === 'title')
    expect(title && title.type === 'text' ? title.fill.toLowerCase() : '').toBe('#161513')
  })

  it('puts the uploaded photo on every slide', () => {
    const template = templateById('editorial-masthead')
    const sourceSlides = packBlocks(
      parseSource('# Обложка\n\nТекст\n\n---\n# Середина\n\nЕщё\n\n---\n# Конец\n\nФинал'),
      500,
    )
    const document = materialize({
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      templateId: template.id,
      sourceRaw: '',
      sourceSlides,
      imageAssetIds: ['photo-1'],
      coverPhoto: true,
    })
    expect(document.slides.length).toBeGreaterThan(1)
    for (const slide of document.slides) {
      const photo = slide.objects.find((object) => object.type === 'image')
      expect(photo && photo.type === 'image' ? photo.assetId : '').toBe('photo-1')
    }
  })

  it('keeps a template frame that already has a photo slot', () => {
    const template = templateById('fashion-crop')
    const sourceSlides = packBlocks(parseSource('# Кадр\n\nТекст'), 500)
    const document = materialize({
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      templateId: template.id,
      sourceRaw: '',
      sourceSlides,
      imageAssetIds: ['photo-1'],
      coverPhoto: true,
    })
    const photo = document.slides[0]?.objects.find((object) => object.type === 'image')
    expect(photo && photo.type === 'image' ? Math.round(photo.width) : 0).toBe(Math.round(1080 * 0.84))
    expect(photo && photo.type === 'image' ? Math.round(photo.y) : 0).toBe(Math.round(1350 * 0.06))
  })

  it('copies the only photo onto every slide, including a deck that kept it on the penultimate one', () => {
    const sourceSlides = packBlocks(
      parseSource('# Обложка\n\nТекст\n\n---\n# Два\n\nЕщё\n\n---\n# Три\n\nЕщё\n\n---\n# Конец\n\nФинал'),
      800,
    )
    const bare = materialize({
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      templateId: 'editorial-masthead',
      sourceRaw: '',
      sourceSlides,
    })
    const kept = bare.slides.length - 2
    const slides = bare.slides.map((slide, index) =>
      index === kept
        ? {
            ...slide,
            objects: [
              {
                id: 'only-photo',
                name: 'Фото',
                type: 'image' as const,
                assetId: 'photo-1',
                x: 40,
                y: 40,
                width: 400,
                height: 400,
                rotation: 0,
                opacity: 1,
                locked: false,
                visible: true,
                groupId: null,
                cornerRadius: 0,
                mask: 'none' as const,
                frameColor: '#141311',
                frameWidth: 0,
                filters: { blur: 0, brightness: 0, contrast: 0, saturation: 0, noise: 0 },
                shadowColor: '',
                shadowBlur: 0,
              },
              ...slide.objects,
            ],
          }
        : { ...slide, objects: slide.objects.filter((object) => object.type !== 'image') },
    )
    const fixed = copyPhotoOntoEverySlide({ ...bare, slides })
    expect(fixed.slides.length).toBeGreaterThan(2)
    for (const slide of fixed.slides) {
      expect(slide.objects.some((object) => object.type === 'image' && object.assetId === 'photo-1')).toBe(true)
    }
  })

  it('gives every template a photo on every slide', () => {
    const sourceSlides = packBlocks(parseSource('# Обложка\n\nТекст\n\n---\n# Середина\n\nЕщё\n\n---\n# Конец\n\nФинал'), 800)
    for (const template of TEMPLATES) {
      const document = materialize({
        formatId: 'ig-portrait',
        width: 1080,
        height: 1350,
        templateId: template.id,
        sourceRaw: '',
        sourceSlides,
        imageAssetIds: ['photo-1'],
      })
      for (const [index, slide] of document.slides.entries()) {
        const present = slide.objects.some((object) => object.type === 'image' && object.assetId === 'photo-1')
        expect(present, `${template.id} slide ${index}`).toBe(true)
      }
    }
  })
})
