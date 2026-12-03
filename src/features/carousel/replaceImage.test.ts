import { describe, expect, it } from 'vitest'
import { materialize } from '@/features/carousel/buildDocument'
import { replaceImageAsset, setImageFocus } from '@/features/carousel/editorActions'
const deck = () =>
  materialize({
    formatId: 'ig-portrait',
    width: 1080,
    height: 1350,
    templateId: 'editorial-masthead',
    sourceRaw: '',
    sourceSlides: [
      { id: 'a', blocks: [{ id: 'a1', kind: 'heading', text: 'Один', emphasis: false }] },
      { id: 'b', blocks: [{ id: 'b1', kind: 'heading', text: 'Два', emphasis: false }] },
    ],
    imageAssetIds: ['photo-1'],
  })

const imageIds = (document: ReturnType<typeof deck>) =>
  document.slides.flatMap((slide) => slide.objects.filter((object) => object.type === 'image').map((object) => object.assetId))

describe('replace image asset', () => {
  it('swaps the tapped photo on every slide that uses it and keeps the frame', () => {
    const document = deck()
    const frame = document.slides[0]?.objects.find((object) => object.type === 'image')
    expect(frame?.type).toBe('image')
    if (!frame || frame.type !== 'image') return
    const next = replaceImageAsset(document, frame.id, 'photo-9')
    expect(imageIds(next).every((assetId) => assetId === 'photo-9')).toBe(true)
    const moved = next.slides[0]?.objects.find((object) => object.id === frame.id)
    expect(moved && moved.type === 'image' ? { x: moved.x, y: moved.y, width: moved.width, height: moved.height } : null).toEqual({
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
    })
  })

  it('leaves a different photo on another slide alone', () => {
    const document = deck()
    const mixed = {
      ...document,
      slides: document.slides.map((slide, index) =>
        index === 0
          ? slide
          : {
              ...slide,
              objects: slide.objects.map((object) => (object.type === 'image' ? { ...object, assetId: 'photo-2' } : object)),
            },
      ),
    }
    const frame = mixed.slides[0]?.objects.find((object) => object.type === 'image')
    if (!frame) throw new Error('missing photo')
    const next = replaceImageAsset(mixed, frame.id, 'photo-3')
    expect(next.slides[0]?.objects.find((object) => object.type === 'image' && object.assetId === 'photo-3')).toBeTruthy()
    expect(next.slides[1]?.objects.some((object) => object.type === 'image' && object.assetId === 'photo-2')).toBe(true)
  })

  it('moves the same photo inside every frame', () => {
    const document = deck()
    const frame = document.slides[0]?.objects.find((object) => object.type === 'image')
    if (!frame || frame.type !== 'image') throw new Error('missing photo')
    const next = setImageFocus(document, frame.assetId, 0.2, 0)
    for (const slide of next.slides) {
      const photo = slide.objects.find((object) => object.type === 'image')
      expect(photo && photo.type === 'image' ? [photo.focusX, photo.focusY] : []).toEqual([0.2, 0])
    }
  })
})
