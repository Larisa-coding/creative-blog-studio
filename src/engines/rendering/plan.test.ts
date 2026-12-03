import { describe, expect, it } from 'vitest'
import { buildEditSegments, outputDuration } from '@/engines/rendering/plan'
import type { Transcript } from '@/types/reel'

describe('edit plan', () => {
  it('does not split a sentence just because it is long', () => {
    const transcript: Transcript = {
      model: null,
      language: 'ru',
      text: 'Это длинная законченная мысль без точки посередине и её нельзя рвать случайно.',
      timing: 'word',
      segments: [
        {
          id: 's1',
          start: 0.2,
          end: 8.5,
          text: 'Это длинная законченная мысль без точки посередине и её нельзя рвать случайно.',
          timing: 'word',
          words: [
            { text: 'Это', start: 0.2, end: 0.4, timing: 'word' },
            { text: 'мысль.', start: 8.1, end: 8.5, timing: 'word' },
          ],
        },
      ],
    }
    const segments = buildEditSegments({
      sourceId: 'a',
      trimStart: 0,
      trimEnd: 9,
      speech: [{ start: 0.2, end: 8.5 }],
      transcript,
      intensity: 'fast',
      inserts: false,
    })
    expect(segments).toHaveLength(1)
    expect(segments[0]!.end - segments[0]!.start).toBeGreaterThan(5)
    expect(outputDuration(segments)).toBeGreaterThan(5)
  })
})
