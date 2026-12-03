import type { TimedWord, Transcript, TranscriptSegment } from '@/types/reel'
import { id } from '@/utils/helpers'

export type AsrSize = 'tiny' | 'base'

export const ASR_MODELS: Record<AsrSize, { id: string; label: string; approxMb: number }> = {
  tiny: { id: 'Xenova/whisper-tiny', label: 'Tiny', approxMb: 75 },
  base: { id: 'Xenova/whisper-base', label: 'Base', approxMb: 150 },
}

export type AsrProgress = { status: string; loaded?: number; total?: number; file?: string }

type WorkerApi = {
  transcribe: (
    pcm: Float32Array,
    modelId: string,
    device: 'webgpu' | 'wasm',
    language: string,
    onProgress: (progress: AsrProgress) => void,
  ) => Promise<{ text?: string; chunks?: { text: string; timestamp: [number, number | null] }[] }>
}

let worker: Worker | null = null

export const transcribePcm = async (input: {
  pcm: Float32Array
  model: AsrSize
  device: 'webgpu' | 'wasm'
  language: string
  onProgress?: (progress: AsrProgress) => void
}): Promise<Transcript> => {
  if (!worker) {
    worker = new Worker(new URL('../../workers/whisper.worker.ts', import.meta.url), { type: 'module' })
  }
  const { wrap, proxy } = await import('comlink')
  const api = wrap<WorkerApi>(worker)
  const model = ASR_MODELS[input.model]
  let raw: Awaited<ReturnType<WorkerApi['transcribe']>>
  try {
    raw = await api.transcribe(
      input.pcm.slice(),
      model.id,
      input.device,
      input.language,
      proxy((progress) => input.onProgress?.(progress)),
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось распознать речь'
    throw new Error(message, { cause: error })
  }
  return normalizeTranscript(raw, model.id, input.language)
}

const normalizeTranscript = (
  raw: { text?: string; chunks?: { text: string; timestamp: [number, number | null] }[] },
  modelId: string,
  language: string,
): Transcript => {
  const chunks = raw.chunks ?? []
  const wordLike = chunks.length > 1 && chunks.every((chunk) => chunk.text.trim().split(/\s+/).length <= 2)
  const timing: Transcript['timing'] = wordLike ? 'word' : chunks.length ? 'estimated' : 'none'
  const segments: TranscriptSegment[] = []
  if (wordLike) {
    let buffer: TimedWord[] = []
    const flush = () => {
      if (!buffer.length) return
      segments.push({
        id: id(),
        start: buffer[0]!.start,
        end: buffer[buffer.length - 1]!.end,
        text: buffer.map((word) => word.text).join(' ').trim(),
        words: buffer,
        timing: 'word',
      })
      buffer = []
    }
    for (const chunk of chunks) {
      const [start, end] = chunk.timestamp
      const text = chunk.text.trim()
      if (!text || start === undefined || end === null) continue
      buffer.push({ text, start, end, timing: 'word' })
      if (/[.!?…]$/.test(text) || buffer.length >= 14) flush()
    }
    flush()
  } else {
    for (const chunk of chunks) {
      const [start, end] = chunk.timestamp
      const text = chunk.text.trim()
      if (!text || start === undefined || end === null) continue
      const words = text.split(/\s+/).filter(Boolean)
      const slice = (end - start) / Math.max(1, words.length)
      const timed: TimedWord[] = words.map((word, index) => ({
        text: word,
        start: start + slice * index,
        end: index === words.length - 1 ? end : start + slice * (index + 1),
        timing: 'estimated' as const,
      }))
      segments.push({ id: id(), start, end, text, words: timed, timing: 'estimated' })
    }
  }
  return {
    model: modelId,
    language,
    text: (raw.text ?? segments.map((segment) => segment.text).join(' ')).trim(),
    timing: segments.length ? timing : 'none',
    segments,
  }
}

export const releaseTranscriber = (): void => {
  worker?.terminate()
  worker = null
}
