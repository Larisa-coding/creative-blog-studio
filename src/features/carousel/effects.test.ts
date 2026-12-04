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
    const lines = one.slides[0]!.objects.filter((object) => object.type === 'line' && object.name === 'Сетка')
    const horizontal = lines.find((object) => object.type === 'line' && object.points[1] === object.points[3])
    const vertical = lines.find((object) => object.type === 'line' && object.points[0] === object.points[2])
    expect(horizontal && horizontal.type === 'line' ? horizontal.strokeWidth : 0).toBe(1)
    expect(horizontal && horizontal.type === 'line' ? horizontal.opacity : 1).toBeLessThan(0.35)
    expect(vertical).toBeTruthy()
    if (horizontal?.type === 'line' && vertical?.type === 'line') {
      expect(horizontal.points[1]).toBe(vertical.points[0])
    }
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