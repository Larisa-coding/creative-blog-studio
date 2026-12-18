import { describe, expect, it } from 'vitest'
import { proposeCarousels } from '@/features/carousel/variants'
import { COPY_ANGLES, writeCarousel } from '@/features/carousel/copywrite'
import { splitDrafts } from '@/features/carousel/draftText'
import { parseSource } from '@/features/carousel/splitText'

describe('local carousel copy', () => {
  it('writes the topic and keywords into several slides', () => {
    const raw = writeCarousel('утренний кофе', 'зерно, пауза, чашка', 'hook')
    expect(raw.toLocaleLowerCase('ru-RU')).toContain('кофе')
    expect(raw).toContain('зерно')
    expect(raw).toContain('пауза')
    expect(raw.split('---').length).toBeGreaterThanOrEqual(4)
    const blocks = parseSource(raw)
    expect(blocks.some((block) => block.kind === 'heading')).toBe(true)
  })

  it('keeps a local draft when the model answer is incomplete', () => {
    const fallback = ['# Свой\n\nтекст', '# Второй']
    const mixed = splitDrafts('# Готовый заголовок\n\nПро кофе.\n\n===', fallback)
    expect(mixed[0]).toContain('Готовый')
    expect(mixed[1]).toBe('# Второй')
  })

  it('keeps human sentences when the model skips hash marks', () => {
    const fallback = ['# local one', '# local two']
    const raw = [
      'Слайд 1',
      'Кофе помогает замедлиться утром.',
      '---',
      'Слайд 2',
      'Первый глоток собирает мысли.',
      '===',
      'Слайд 1',
      'Начните с воды, потом кофе.',
      '---',
      'Слайд 2',
      'Не пейте на бегу.',
    ].join('\n')
    const parts = splitDrafts(raw, fallback)
    expect(parts[0]).toContain('замедлиться')
    expect(parts[1]).toContain('воды')
  })

  it('changes the opening when the angle changes', () => {
    const openings = COPY_ANGLES.map((angle) => writeCarousel('витрина', 'свет, цена', angle).split('\n')[0])
    expect(new Set(openings).size).toBe(COPY_ANGLES.length)
  })

  it('builds the chosen style and puts the photo on the cover', () => {
    const proposals = proposeCarousels({
      topic: 'витрина',
      keywords: 'свет, цена, полка',
      ownText: '',
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      imageAssetIds: ['photo-1'],
      swatches: [
        { hex: '#1c1916', share: 0.5 },
        { hex: '#e4c89a', share: 0.3 },
      ],
      allow: () => true,
      templateId: 'neon-grid',
    })
    expect(proposals).toHaveLength(3)
    expect(proposals.every((proposal) => proposal.templateId === 'neon-grid')).toBe(true)
    const cover = proposals[0]?.document.slides[0]
    expect(cover?.objects.some((object) => object.type === 'image' && object.assetId === 'photo-1')).toBe(true)
    expect(proposals[0]?.document.slides.length).toBeGreaterThan(1)
  })

  it('does not replace a chosen template with the first catalog styles', () => {
    const proposals = proposeCarousels({
      topic: 'витрина',
      keywords: 'свет',
      ownText: '',
      formatId: 'ig-portrait',
      width: 1080,
      height: 1350,
      imageAssetIds: [],
      swatches: [],
      allow: () => true,
      templateId: 'brutal-stamp',
    })
    expect(proposals.map((proposal) => proposal.templateId)).toEqual(['brutal-stamp', 'brutal-stamp', 'brutal-stamp'])
    expect(proposals.every((proposal) => proposal.name !== 'Мастхед')).toBe(true)
  })
})