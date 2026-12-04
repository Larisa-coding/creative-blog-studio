import { describe, expect, it } from 'vitest'
import { parseReelCopy } from '@/features/reels/draftReel'
import { applyLook, REEL_LOOKS } from '@/features/reels/looks'
import { emptyReel, normalizeReel } from '@/features/reels/document'
import { estimateWords, outputDuration, stitchSources } from '@/engines/rendering/plan'
import { previewFilter } from '@/engines/rendering/grades'

describe('reel copy and looks', () => {
  it('reads a hook, captions and a last line', () => {
    const copy = parseReelCopy(
      ['КРЮЧОК: Кофе не обязан будить', 'СТРОКА: Сначала выпейте воды.', 'СТРОКА: Потом дайте чашке минуту.', 'ФИНАЛ: Утро можно начать тише.'].join('\n'),
      { hook: 'запас', lines: ['один', 'два'], endLine: 'конец', source: 'device' },
    )
    expect(copy.source).toBe('model')
    expect(copy.hook).toContain('Кофе')
    expect(copy.lines).toHaveLength(2)
    expect(copy.endLine).toContain('тише')
  })

  it('keeps four different looks', () => {
    const styles = REEL_LOOKS.map((look) => applyLook(emptyReel(), look.id).subtitleStyle)
    expect(new Set(styles).size).toBe(4)
    expect(applyLook(emptyReel(), 'poster').inserts).toBe(true)
    expect(applyLook(emptyReel(), 'classic').inserts).toBe(false)
  })

  it('fills an older reel that has no hook', () => {
    const legacy = emptyReel()
    delete (legacy as { hook?: string }).hook
    const reel = normalizeReel(legacy)
    expect(reel.hook).toBe('')
    expect(reel.look).toBe('karaoke')
  })

  it('stitches clips in the listed order and keeps trims', () => {
    const segments = stitchSources([
      { id: 'second', trimStart: 1, trimEnd: 4 },
      { id: 'first', trimStart: 0, trimEnd: 2 },
    ])
    expect(segments.map((segment) => segment.sourceId)).toEqual(['second', 'first'])
    expect(segments[0]).toMatchObject({ start: 1, end: 4, status: 'keep' })
    expect(outputDuration(segments)).toBe(5)
  })

  it('softens the preview when retouch is on', () => {
    expect(previewFilter('natural', 0)).not.toContain('blur')
    expect(previewFilter('natural', 0.3)).toContain('blur')
    expect(normalizeReel({ ...emptyReel(), retouch: 4 }).retouch).toBe(1)
    expect(normalizeReel(emptyReel()).subtitles).toBe(true)
    expect(normalizeReel({ ...emptyReel(), subtitles: false }).subtitles).toBe(false)
  })

  it('spreads caption words across the clip', () => {
    const words = estimateWords('сначала вода потом кофе', 2, 5)
    expect(words[0]?.start).toBe(2)
    expect(words[words.length - 1]?.end).toBe(5)
    expect(words.map((word) => word.text).join(' ')).toBe('сначала вода потом кофе')
  })
})
