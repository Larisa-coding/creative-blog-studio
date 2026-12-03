import { describe, expect, it, afterEach } from 'vitest'
import { TEMPLATES } from '@/features/carousel/catalog'
import { writeCarouselEn } from '@/features/carousel/copywriteEn'
import { TEMPLATE_EN } from '@/i18n/catalogEn'
import { currentLocale, tr, useLocaleStore } from '@/i18n/locale'

describe('locale', () => {
  afterEach(() => {
    useLocaleStore.getState().setLocale('ru')
  })

  it('stays Russian until the toggle is switched', () => {
    useLocaleStore.getState().setLocale('ru')
    expect(currentLocale()).toBe('ru')
    expect(tr('Проекты', 'Projects')).toBe('Проекты')
  })

  it('switches the same phrase to English', () => {
    useLocaleStore.getState().setLocale('en')
    expect(tr('Проекты', 'Projects')).toBe('Projects')
  })

  it('has an English name and blurb for every template', () => {
    for (const template of TEMPLATES) {
      const face = TEMPLATE_EN[template.id]
      expect(face?.name.length).toBeGreaterThan(1)
      expect(face?.blurb.length).toBeGreaterThan(20)
      expect(face?.kicker.length).toBeGreaterThan(0)
    }
  })

  it('writes English carousel fallback without Cyrillic', () => {
    const text = writeCarouselEn('morning coffee', 'bean, pause', 'hook')
    expect(text.startsWith('#')).toBe(true)
    expect(/[А-Яа-яЁё]/.test(text)).toBe(false)
  })
})
