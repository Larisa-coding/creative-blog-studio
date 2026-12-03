export type SpeechRegion = { start: number; end: number }

export type VadOptions = {
  minSilence: number
  thresholdDb: number
  frameMs?: number
}

const rmsDb = (samples: Float32Array, start: number, end: number): number => {
  let energy = 0
  const length = Math.max(1, end - start)
  for (let i = start; i < end; i += 1) {
    const value = samples[i] ?? 0
    energy += value * value
  }
  const rms = Math.sqrt(energy / length)
  return 20 * Math.log10(rms + 1e-8)
}

export const detectSpeech = (samples: Float32Array, sampleRate: number, options: VadOptions): SpeechRegion[] => {
  const frame = Math.max(1, Math.round(((options.frameMs ?? 20) / 1000) * sampleRate))
  const levels: number[] = []
  for (let offset = 0; offset + frame <= samples.length; offset += frame) {
    levels.push(rmsDb(samples, offset, offset + frame))
  }
  if (!levels.length) return []
  const sorted = [...levels].sort((a, b) => a - b)
  const floor = sorted[Math.floor(sorted.length * 0.15)] ?? -60
  const gate = floor + options.thresholdDb
  const raw: SpeechRegion[] = []
  let open: number | null = null
  levels.forEach((level, index) => {
    const time = (index * frame) / sampleRate
    if (level >= gate && open === null) open = time
    if (level < gate && open !== null) {
      raw.push({ start: open, end: time })
      open = null
    }
  })
  if (open !== null) raw.push({ start: open, end: samples.length / sampleRate })

  const merged: SpeechRegion[] = []
  for (const region of raw) {
    const prev = merged[merged.length - 1]
    if (prev && region.start - prev.end < options.minSilence) {
      prev.end = region.end
    } else if (region.end - region.start >= 0.08) {
      merged.push({ ...region })
    }
  }
  return merged
}

export const intensityVad = (intensity: 'gentle' | 'dynamic' | 'fast'): VadOptions => {
  if (intensity === 'gentle') return { minSilence: 0.48, thresholdDb: 14 }
  if (intensity === 'fast') return { minSilence: 0.18, thresholdDb: 8 }
  return { minSilence: 0.3, thresholdDb: 11 }
}
