import { describe, expect, it } from 'vitest'
import { detectSpeech } from '@/engines/audio/vad'

const tone = (seconds: number, rate: number, frequency: number, amplitude: number) => {
  const samples = new Float32Array(Math.floor(seconds * rate))
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * frequency * i) / rate) * amplitude
  }
  return samples
}

describe('vad', () => {
  it('finds speech between silence and keeps a short breath', () => {
    const rate = 16000
    const silence = new Float32Array(rate)
    const speech = tone(0.6, rate, 180, 0.4)
    const gap = new Float32Array(Math.floor(rate * 0.7))
    const speech2 = tone(0.5, rate, 220, 0.4)
    const samples = new Float32Array(silence.length + speech.length + gap.length + speech2.length)
    samples.set(silence, 0)
    samples.set(speech, silence.length)
    samples.set(gap, silence.length + speech.length)
    samples.set(speech2, silence.length + speech.length + gap.length)
    const regions = detectSpeech(samples, rate, { minSilence: 0.3, thresholdDb: 10 })
    expect(regions.length).toBe(2)
    expect(regions[0]!.start).toBeGreaterThan(0.8)
    expect(regions[0]!.end - regions[0]!.start).toBeGreaterThan(0.4)
  })
})
