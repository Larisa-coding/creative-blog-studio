import { describe, expect, it } from 'vitest'
import { TEMPLATES } from '@/features/carousel/catalog'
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
})
