import { expose } from 'comlink'

type Progress = { status: string; loaded?: number; total?: number; file?: string }

type PipelineResult = { text?: string; chunks?: { text: string; timestamp: [number, number | null] }[] }

let current: { id: string; device: string; run: (audio: Float32Array, options: Record<string, unknown>) => Promise<PipelineResult> } | null =
  null

const load = async (modelId: string, device: 'webgpu' | 'wasm', onProgress: (progress: Progress) => void) => {
  if (current && current.id === modelId && current.device === device) return current
  const { pipeline, env } = await import('@huggingface/transformers')
  env.allowLocalModels = false
  env.useBrowserCache = true
  const transcriber = await pipeline('automatic-speech-recognition', modelId, {
    device: device === 'webgpu' ? 'webgpu' : 'wasm',
    dtype: 'q8',
    progress_callback: (progress: Progress) => onProgress(progress),
  })
  current = {
    id: modelId,
    device,
    run: (audio, options) => transcriber(audio, options) as Promise<PipelineResult>,
  }
  return current
}

expose({
  async transcribe(
    pcm: Float32Array,
    modelId: string,
    device: 'webgpu' | 'wasm',
    language: string,
    onProgress: (progress: Progress) => void,
  ) {
    const model = await load(modelId, device, onProgress)
    try {
      return await model.run(pcm, {
        return_timestamps: 'word',
        language: language || null,
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      })
    } catch {
      return model.run(pcm, {
        return_timestamps: true,
        language: language || null,
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      })
    }
  },
})
