import { describe, expect, it } from 'vitest'
import { materialize } from '@/features/carousel/buildDocument'
import { containBox, coverCrop } from '@/features/carousel/fitImage'
import { templateById } from '@/features/carousel/catalog'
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

  it('keeps a dragged box inside the slide', () => {
    expect(containBox(-80, 1400, 200, 200, 1080, 1350)).toEqual({
      x: 0,
      y: 1150,
      width: 200,
      height: 200,
    })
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
})
