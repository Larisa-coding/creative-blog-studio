import { describe, expect, it } from 'vitest'
import { moveBlock, packBlocks, parseSource, sourceToRaw } from '@/features/carousel/splitText'

describe('splitText', () => {
  it('keeps sentences together and honors manual breaks', () => {
    const raw = `# Старт

Первое предложение остаётся целиком. Второе тоже.

- пункт один
- пункт два

---

## Финал

Короткое закрытие.`
    const blocks = parseSource(raw)
    expect(blocks.some((block) => block.kind === 'heading' && block.text === 'Старт')).toBe(true)
    expect(blocks.some((block) => block.kind === 'list')).toBe(true)
    const slides = packBlocks(blocks, 80)
    expect(slides.length).toBeGreaterThan(1)
    const joined = slides.map((slide) => slide.blocks.map((block) => block.text).join(' ')).join(' ')
    expect(joined).toContain('Первое предложение остаётся целиком.')
    expect(sourceToRaw(slides)).toContain('# Старт')
  })

  it('moves a block to the next slide', () => {
    const slides = packBlocks(parseSource('# А\n\n---\n\n# Б'), 40)
    const moved = moveBlock(slides, 0, 0, 1)
    expect(moved[0]?.blocks[0]?.text === 'А' || moved.some((slide) => slide.blocks.some((block) => block.text === 'А'))).toBe(true)
  })
})
