import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  Input,
  type InputAudioTrack,
  type InputVideoTrack,
} from 'mediabunny'
import { tr } from '@/i18n/locale'
import { sniffBytes } from '@/utils/sniff'

export type ProbeResult = {
  duration: number
  width: number
  height: number
  videoCodec: string | null
  audioCodec: string | null
  hasAudio: boolean
  canDecodeVideo: boolean
  canDecodeAudio: boolean
  mime: string
}

export class ProbeError extends Error {}

export const probeMedia = async (file: Blob): Promise<ProbeResult> => {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const kind = sniffBytes(head)
  if (kind === 'png' || kind === 'jpeg' || kind === 'gif' || kind === 'webp' || kind === 'ttf' || kind === 'otf') {
    throw new ProbeError(tr('Это не видеофайл. Проверьте формат.', 'This is not a video file. Check the format.'))
  }
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  try {
    const duration = await input.computeDuration()
    const video = await input.getPrimaryVideoTrack()
    const audio = await input.getPrimaryAudioTrack()
    if (!video) throw new ProbeError(tr('В файле нет видеодорожки.', 'The file has no video track.'))
    const [videoCodec, audioCodec, canDecodeVideo, canDecodeAudio] = await Promise.all([
      video.getCodec(),
      audio ? audio.getCodec() : Promise.resolve(null),
      video.canDecode(),
      audio ? audio.canDecode() : Promise.resolve(false),
    ])
    if (!canDecodeVideo) {
      throw new ProbeError(
        tr(
          `Браузер не декодирует видеокодек ${videoCodec ?? 'unknown'}. Нужен MP4 (H.264) или WebM, который открывается в этом браузере.`,
          `This browser cannot decode video codec ${videoCodec ?? 'unknown'}. Use an MP4 (H.264) or WebM that opens here.`,
        ),
      )
    }
    return {
      duration,
      width: video.displayWidth,
      height: video.displayHeight,
      videoCodec,
      audioCodec,
      hasAudio: Boolean(audio),
      canDecodeVideo,
      canDecodeAudio,
      mime: file.type || (kind === 'webm' ? 'video/webm' : 'video/mp4'),
    }
  } catch (error) {
    if (error instanceof ProbeError) throw error
    throw new ProbeError(tr('Файл не читается как видео. Формат не поддерживается этим браузером.', 'The file cannot be read as video. This browser does not support the format.'))
  } finally {
    input.dispose()
  }
}

export const readMonoAudio = async (
  file: Blob,
  start: number,
  end: number,
  targetRate = 16000,
): Promise<Float32Array> => {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  try {
    const audio = await input.getPrimaryAudioTrack()
    if (!audio) return new Float32Array()
    return await collectMono(audio, start, end, targetRate)
  } finally {
    input.dispose()
  }
}

const collectMono = async (
  track: InputAudioTrack,
  start: number,
  end: number,
  targetRate: number,
): Promise<Float32Array> => {
  const sink = new AudioBufferSink(track)
  const pieces: Float32Array[] = []
  for await (const chunk of sink.buffers(start, end)) {
    const { buffer } = chunk
    const mono = new Float32Array(buffer.length)
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const data = buffer.getChannelData(channel)
      for (let i = 0; i < buffer.length; i += 1) mono[i] = (mono[i] ?? 0) + (data[i] ?? 0) / buffer.numberOfChannels
    }
    pieces.push(resample(mono, buffer.sampleRate, targetRate))
  }
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0)
  const merged = new Float32Array(length)
  let offset = 0
  for (const piece of pieces) {
    merged.set(piece, offset)
    offset += piece.length
  }
  return merged
}

export const resample = (input: Float32Array, fromRate: number, toRate: number): Float32Array => {
  if (fromRate === toRate) return input
  const length = Math.max(1, Math.round((input.length * toRate) / fromRate))
  const output = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    const position = (i * fromRate) / toRate
    const index = Math.floor(position)
    const frac = position - index
    const a = input[index] ?? 0
    const b = input[Math.min(input.length - 1, index + 1)] ?? a
    output[i] = a + (b - a) * frac
  }
  return output
}

export const openVideoTrack = async (
  file: Blob,
): Promise<{ input: Input; video: InputVideoTrack; audio: InputAudioTrack | null }> => {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  const video = await input.getPrimaryVideoTrack()
  if (!video) {
    input.dispose()
    throw new ProbeError(tr('В файле нет видеодорожки.', 'The file has no video track.'))
  }
  const audio = await input.getPrimaryAudioTrack()
  return { input, video, audio }
}
