import { describe, expect, it } from 'vitest'
import { addEmptySlide, buildDocument } from '@/features/carousel/buildDocument'
import { activeEffectIds, applyEffect } from '@/features/carousel/effects'

describe('effect selection', () => {
  it('marks the applied texture and replaces the previous one', () => {
    const doc = buildDocument({
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      templateId: 'editorial-masthead',
      raw: '# Тема\n\nТекст слайда.',
    })
    const slideId = doc.slides[0]!.id
    const grain = applyEffect(doc, slideId, 'grain', [])
    expect(activeEffectIds(grain.slides[0]!, [])).toContain('grain')
    const noise = applyEffect(grain, slideId, 'noise', [])
    const active = activeEffectIds(noise.slides[0]!, [])
    expect(active).toContain('noise')
    expect(active).not.toContain('grain')
  })

  it('puts a grid on one slide, then on every slide, and a second tap removes it', () => {
    const doc = addEmptySlide(
      buildDocument({
        formatId: 'ig-portrait',
        width: 1080,
        height: 1350,
        templateId: 'editorial-masthead',
        raw: '# Тема\n\nТекст слайда.',
      }),
    )
    const first = doc.slides[0]!.id
    const second = doc.slides[1]!.id
    const one = applyEffect(doc, [first], 'grid', [])
    expect(one.slides[0]!.objects.some((object) => object.name === 'Сетка' && object.type === 'line')).toBe(true)
    expect(one.slides[1]!.objects.some((object) => object.name === 'Сетка')).toBe(false)
    const horizontal = one.slides[0]!.objects.find((object) => object.type === 'line' && object.name === 'Сетка' && object.points[1] === object.points[3])
    expect(horizontal).toBeTruthy()
    const all = applyEffect(one, [first, second], 'dots', [])
    expect(all.slides[0]!.objects.some((object) => object.name === 'Точки')).toBe(true)
    expect(all.slides[1]!.objects.some((object) => object.name === 'Точки')).toBe(true)
    const cleared = applyEffect(all, [first], 'grid', [])
    expect(cleared.slides[0]!.objects.some((object) => object.name === 'Сетка')).toBe(false)
    expect(cleared.slides[1]!.objects.some((object) => object.name === 'Точки')).toBe(true)
    const taped = applyEffect(doc, [second], 'tape', [])
    expect(taped.slides[1]!.objects.filter((object) => object.name === 'Скотч')).toHaveLength(2)
    expect(taped.slides[0]!.objects.some((object) => object.name === 'Скотч')).toBe(false)
  })
})