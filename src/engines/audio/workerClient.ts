import { wrap, type Remote } from 'comlink'
import { detectSpeech, type SpeechRegion, type VadOptions } from '@/engines/audio/vad'

type AudioApi = {
  detectSpeech: (samples: Float32Array, sampleRate: number, options: VadOptions) => Promise<SpeechRegion[]>
  reduceStationaryNoise: (input: Float32Array, amount: number) => Promise<Float32Array>
  timeStretch: (input: Float32Array, speed: number) => Promise<Float32Array>
}

let remote: Remote<AudioApi> | null = null
let worker: Worker | null = null

const getRemote = (): Remote<AudioApi> | null => {
  if (typeof Worker === 'undefined') return null
  if (!remote) {
    worker = new Worker(new URL('../../workers/audio.worker.ts', import.meta.url), { type: 'module' })
    remote = wrap<AudioApi>(worker)
  }
  return remote
}

export const analyzeSpeech = async (
  samples: Float32Array,
  sampleRate: number,
  options: VadOptions,
): Promise<SpeechRegion[]> => {
  const api = getRemote()
  if (!api) return detectSpeech(samples, sampleRate, options)
  const copy = samples.slice()
  return api.detectSpeech(copy, sampleRate, options)
}

export const denoiseOffThread = async (samples: Float32Array, amount: number): Promise<Float32Array> => {
  const api = getRemote()
  if (!api) {
    const { reduceStationaryNoise } = await import('@/engines/audio/process')
    return reduceStationaryNoise(samples, amount)
  }
  return api.reduceStationaryNoise(samples.slice(), amount)
}

export const stretchOffThread = async (samples: Float32Array, speed: number): Promise<Float32Array> => {
  const api = getRemote()
  if (!api) {
    const { timeStretch } = await import('@/engines/audio/process')
    return timeStretch(samples, speed)
  }
  return api.timeStretch(samples.slice(), speed)
}

export const stopAudioWorker = (): void => {
  worker?.terminate()
  worker = null
  remote = null
}
