import { describe, expect, it } from 'vitest'
import { TEMPLATES } from '@/features/carousel/catalog'
import { boxCapacity, fitTextToBox, wrapsWithin } from '@/features/carousel/fitText'
import { composeTemplate } from '@/features/carousel/recipe'
import { packBlocks, parseSource } from '@/features/carousel/splitText'

const longBody = 'Первая мысль про кофе уже закончена. Вторая мысль специально длинная и не должна обрываться на полуслове, если на слайде для неё нет места.'

describe('fitText', () => {
  it('drops a sentence that does not fit and keeps the finished one', () => {
    const fitted = fitTextToBox({
      text: longBody,
      box: { width: 420, height: 72 },
      fontSize: 28,
      lineHeight: 1.35,
      em: 0.6,
      mode: 'sentence',
    })
    expect(fitted.text).toBe('Первая мысль про кофе уже закончена.')
    const { lines, chars } = boxCapacity({ width: 420, height: 72 }, fitted.fontSize, 1.35, 0.6)
    expect(wrapsWithin(fitted.text, chars, lines)).toBe(true)
  })

  it('keeps a whole sentence by using a slightly smaller size', () => {
    const text = 'Короткое предложение помещается целиком.'
    const fitted = fitTextToBox({
      text,
      box: { width: 340, height: 110 },
      fontSize: 34,
      lineHeight: 1.2,
      em: 0.6,
      mode: 'sentence',
    })
    expect(fitted.text).toBe(text)
    expect(fitted.fontSize).toBeLessThan(34)
  })

  it('does not cut a sentence across slides', () => {
    const sentence = 'Очень длинное предложение без внутренней точки остаётся на одном слайде и не рвётся по словам.'
    const slides = packBlocks(parseSource(`# Заголовок\n\n${sentence} Дальше короткая фраза.`), 40)
    const texts = slides.flatMap((slide) => slide.blocks.map((block) => block.text))
    expect(texts.some((text) => text.includes('не рвётся по словам.'))).toBe(true)
    expect(texts.some((text) => text.endsWith('по'))).toBe(false)
  })

  it('fits every template without a clipped sentence', () => {
    for (const template of TEMPLATES) {
      for (const role of ['cover', 'inner', 'end'] as const) {
        const slide = composeTemplate(template, {
          role,
          kicker: 'Серия',
          title: 'Кофе с утра и длинный заголовок который нельзя оборвать',
          subtitle: 'Подзаголовок тоже должен закончиться мыслью, а не запятой на краю блока.',
          body: longBody,
          page: 1,
          total: 3,
          width: 1080,
          height: 1350,
        })
        for (const object of slide.objects) {
          if (object.type !== 'text' || object.role === 'page') continue
          const widthFactor = object.role === 'title' ? 0.82 : 0.6
          const { lines, chars } = boxCapacity(object, object.fontSize, object.lineHeight, widthFactor, object.letterSpacing)
          expect(wrapsWithin(object.text, chars, lines), `${template.id} ${role} ${object.role}`).toBe(true)
          if (object.role === 'body' || object.role === 'subtitle') {
            const rows = object.text.split('\n').filter(Boolean)
            for (const row of rows) expect(row).toMatch(/[.!?…]$/u)
          }
          expect(object.text.endsWith(',')).toBe(false)
        }
      }
    }
  })
})
