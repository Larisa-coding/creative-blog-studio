import { describe, expect, it } from 'vitest'
import { buildPdf } from '@/features/carousel/pdf'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import { chooseMode } from '@/engines/media/capabilities'
import { reduceStationaryNoise } from '@/engines/audio/process'
import { sniffBytes } from '@/utils/sniff'

const jpeg = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xd9,
])

describe('support modules', () => {
  it('writes a pdf header around a jpeg', () => {
    const pdf = buildPdf([{ jpeg, width: 2, height: 2 }])
    expect(new TextDecoder().decode(pdf.slice(0, 8))).toBe('%PDF-1.4')
  })

  it('keeps pro templates locked on the free plan', () => {
    const free = entitlementsFor('free')
    expect(canUseTemplate('editorial-masthead', free)).toBe(true)
    expect(canUseTemplate('editorial-quote', free)).toBe(false)
    expect(entitlementsFor('pro').watermarkVideo).toBe(false)
  })

  it('picks a performance mode from real capabilities', () => {
    expect(chooseMode({ webcodecs: false, webgpu: true })).toBe('compatibility')
    expect(chooseMode({ webcodecs: true, webgpu: true })).toBe('performance')
    expect(chooseMode({ webcodecs: true, webgpu: false })).toBe('balanced')
  })

  it('sniffs file headers instead of names', () => {
    expect(sniffBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe('png')
    expect(sniffBytes(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe('jpeg')
    expect(sniffBytes(Uint8Array.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]))).toBe('mp4')
    expect(sniffBytes(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe('webm')
  })

  it('reduces a quiet noise floor without deleting the signal', () => {
    const samples = new Float32Array(4096)
    for (let i = 0; i < samples.length; i += 1) {
      const noise = (Math.random() - 0.5) * 0.02
      const tone = i > 2048 ? Math.sin(i / 8) * 0.4 : 0
      samples[i] = noise + tone
    }
    const cleaned = reduceStationaryNoise(samples, 0.8)
    let noiseEnergy = 0
    let toneEnergy = 0
    for (let i = 0; i < 1024; i += 1) noiseEnergy += (cleaned[i] ?? 0) ** 2
    for (let i = 2500; i < 3500; i += 1) toneEnergy += (cleaned[i] ?? 0) ** 2
    expect(toneEnergy).toBeGreaterThan(noiseEnergy)
  })
})
