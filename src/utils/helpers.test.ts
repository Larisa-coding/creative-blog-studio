import { describe, expect, it } from 'vitest'
import { asVideoFile, saveTarget } from '@/utils/helpers'

describe('phone gallery save', () => {
  it('sends phones to the share sheet and computers to a file', () => {
    expect(saveTarget({ ios: true, android: false, coarse: true, narrow: true, touch: true })).toBe('gallery')
    expect(saveTarget({ ios: false, android: true, coarse: true, narrow: true, touch: true })).toBe('gallery')
    expect(saveTarget({ ios: false, android: false, coarse: true, narrow: false, touch: true })).toBe('gallery')
    expect(saveTarget({ ios: false, android: false, coarse: false, narrow: false, touch: false })).toBe('file')
  })

  it('builds an mp4 file the gallery can accept', () => {
    const file = asVideoFile(new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }), 'Ролик.mp4')
    expect(file.name).toBe('Ролик.mp4')
    expect(file.type).toBe('video/mp4')
  })

  it('keeps webm separate so it is not offered as a gallery mp4', () => {
    const file = asVideoFile(new Blob([new Uint8Array([1])], { type: 'video/webm' }), 'clip.webm')
    expect(file.name).toBe('clip.webm')
    expect(file.type).toBe('video/webm')
  })
})
