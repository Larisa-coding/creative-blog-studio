import { describe, expect, it } from 'vitest'
import { TEMPLATES } from '@/features/carousel/catalog'
import { materialize } from '@/features/carousel/buildDocument'
import { composeTemplate } from '@/features/carousel/recipe'
import { CATEGORIES } from '@/features/carousel/catalog'

describe('templates', () => {
  it('ships at least 30 distinct compositions', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(40)
    expect(TEMPLATES.filter((template) => !template.pro).length).toBeGreaterThanOrEqual(25)
    expect(new Set(TEMPLATES.map((template) => template.id)).size).toBe(TEMPLATES.length)
    for (const template of TEMPLATES) {
      expect(template.blurb.length).toBeGreaterThan(20)
      expect(template.blurb.length).toBeLessThan(110)
    }
    for (const category of CATEGORIES) {
      expect(TEMPLATES.filter((template) => template.category === category.id).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('builds editable text objects, not a flat picture', () => {
    const slide = composeTemplate(TEMPLATES[0]!, {
      role: 'cover',
      kicker: '',
      title: 'Проверка кириллицы',
      subtitle: 'подзаголовок',
      body: 'Основной текст остаётся объектом.',
      page: 1,
      total: 3,
      width: 1080,
      height: 1350,
    })
    const title = slide.objects.find((object) => object.type === 'text' && object.role === 'title')
    expect(title && title.type === 'text' ? title.text : '').toBe('Проверка кириллицы')
    expect(title && title.type === 'text' ? title.fontFamily : '').not.toBe('Arial')
  })

  it('keeps a vertical video on the edge and the title on the other side', () => {
    const marked = TEMPLATES.filter((template) => template.side)
    expect(marked.map((template) => template.side).sort()).toEqual(['left', 'left', 'right', 'right'])
    for (const template of marked) {
      const document = materialize({
        formatId: 'portrait',
        width: 1080,
        height: 1350,
        templateId: template.id,
        sourceRaw: '# Край\n\nТекст остаётся рядом с роликом.',
        sourceSlides: [
          {
            id: 'a',
            blocks: [
              { id: 'a1', kind: 'heading', text: 'Край', emphasis: false },
              { id: 'a2', kind: 'paragraph', text: 'Текст остаётся рядом с роликом.', emphasis: false },
            ],
          },
        ],
        imageAssetIds: ['clip-1'],
      })
      for (const slide of document.slides) {
        const photo = slide.objects.find((object) => object.type === 'image')
        const title = slide.objects.find((object) => object.type === 'text' && object.role === 'title')
        expect(photo && photo.type === 'image' ? photo.height > photo.width : false).toBe(true)
        if (!photo || photo.type !== 'image' || !title || title.type !== 'text') continue
        const ratio = photo.width / photo.height
        expect(ratio).toBeGreaterThan(0.5)
        expect(ratio).toBeLessThan(0.59)
        if (template.side === 'left') {
          expect(photo.x).toBe(0)
          expect(title.x).toBeGreaterThan(photo.x + photo.width - 8)
        } else {
          expect(photo.x + photo.width).toBeCloseTo(1080)
          expect(title.x + title.width).toBeLessThan(photo.x + 8)
        }
      }
    }
  })

  it('keeps the index number above the title', () => {
    const template = TEMPLATES.find((item) => item.id === 'swiss-index')
    expect(template).toBeTruthy()
    if (!template) return
    for (const role of ['cover', 'inner', 'end'] as const) {
      const slide = composeTemplate(template, {
        role,
        kicker: '',
        title: 'Индекс не должен прятаться',
        subtitle: '',
        body: 'Текст остаётся под номером.',
        page: 1,
        total: 8,
        width: 1080,
        height: 1350,
      })
      const page = slide.objects.find((object) => object.type === 'text' && object.role === 'page')
      const title = slide.objects.find((object) => object.type === 'text' && object.role === 'title')
      expect(page && page.type === 'text' ? page.fontSize : 999).toBeLessThan(160)
      expect(page && title ? page.y + page.height : 1).toBeLessThanOrEqual(title && title.type === 'text' ? title.y + 1 : 0)
    }
  })
})
