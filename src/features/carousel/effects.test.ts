import { describe, expect, it } from 'vitest'
import { buildDocument } from '@/features/carousel/buildDocument'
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
})