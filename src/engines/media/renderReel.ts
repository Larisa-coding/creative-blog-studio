import {
  AudioBufferSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
} from 'mediabunny'
import { denoiseOffThread, stretchOffThread } from '@/engines/audio/workerClient'
import { tr } from '@/i18n/locale'
import { openVideoTrack, readMonoAudio } from '@/engines/media/probe'
import { drawInsert } from '@/engines/rendering/inserts'
import { gradeById } from '@/engines/rendering/grades'
import { keptSegments, outputDuration } from '@/engines/rendering/plan'
import { layoutSubtitle, subtitleById, type SubtitlePosition } from '@/engines/rendering/subtitles'
import type { EditSegment, VoiceSettings } from '@/types/reel'

export type RenderQuality = 'low' | 'medium' | 'high'

export type RenderRequest = {
  sources: { id: string; file: Blob }[]
  segments: EditSegment[]
  width: number
  height: number
  fps: number
  grade: string
  subtitleStyle: string
  subtitlePosition: SubtitlePosition
  maxLines: number
  speed: number
  voice: VoiceSettings
  music: {
    buffer: AudioBuffer
    volume: number
    fadeIn: number
    fadeOut: number
    offset: number
    duck: boolean
  } | null
  watermark: boolean
  hook: string
  endLine: string
  retouch: number
  subtitles?: boolean
  quality: RenderQuality
  signal: AbortSignal
  onProgress: (progress: number, label: string) => void
}

export type RenderOutput = {
  blob: Blob
  mime: string
  extension: 'mp4' | 'webm'
  videoCodec: string
  audioCodec: string | null
  duration: number
}

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Обработка отменена', 'AbortError')
}

const concatPcm = (chunks: Float32Array[], sampleRate: number, fadeSeconds: number): Float32Array => {
  const fade = Math.round(fadeSeconds * sampleRate)
  const length = chunks.reduce((sum, chunk, index) => sum + chunk.length - (index === 0 ? 0 : fade), 0)
  const output = new Float32Array(Math.max(1, length))
  let cursor = 0
  chunks.forEach((chunk, index) => {
    if (index === 0 || fade === 0) {
      output.set(chunk, cursor)
      cursor += chunk.length
      return
    }
    const overlap = Math.min(fade, cursor, chunk.length)
    for (let i = 0; i < overlap; i += 1) {
      const gainOut = Math.cos((i / overlap) * Math.PI * 0.5)
      const gainIn = Math.sin((i / overlap) * Math.PI * 0.5)
      output[cursor - overlap + i] = (output[cursor - overlap + i] ?? 0) * gainOut + (chunk[i] ?? 0) * gainIn
    }
    output.set(chunk.subarray(overlap), cursor)
    cursor += chunk.length - overlap
  })
  return output.subarray(0, cursor)
}

const shapeVoice = async (pcm: Float32Array, sampleRate: number, voice: VoiceSettings): Promise<AudioBuffer> => {
  let data = pcm
  if (voice.denoise) data = await denoiseOffThread(data, Math.min(0.85, voice.intensity / 100))
  const context = new AudioContext()
  const buffer = context.createBuffer(1, data.length, sampleRate)
  buffer.getChannelData(0).set(data)
  const offline = new OfflineAudioContext(2, Math.max(1, data.length), sampleRate)
  const source = offline.createBufferSource()
  source.buffer = buffer
  let node: AudioNode = source
  if (voice.highpass) {
    const filter = offline.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 80
    node.connect(filter)
    node = filter
  }
  if (voice.compress) {
    const compressor = offline.createDynamicsCompressor()
    compressor.threshold.value = -18 - voice.intensity / 10
    compressor.knee.value = 10
    compressor.ratio.value = 2.2
    compressor.attack.value = 0.012
    compressor.release.value = 0.18
    node.connect(compressor)
    node = compressor
  }
  const gain = offline.createGain()
  let energy = 0
  for (let i = 0; i < data.length; i += 8) energy += (data[i] ?? 0) ** 2
  const rms = Math.sqrt(energy / Math.max(1, data.length / 8))
  gain.gain.value = voice.normalize ? Math.min(3.5, 0.09 / (rms + 1e-4)) : 1
  node.connect(gain)
  node = gain
  if (voice.limiter) {
    const limiter = offline.createDynamicsCompressor()
    limiter.threshold.value = -1.5
    limiter.knee.value = 0
    limiter.ratio.value = 18
    limiter.attack.value = 0.003
    limiter.release.value = 0.08
    node.connect(limiter)
    node = limiter
  }
  node.connect(offline.destination)
  source.start()
  const rendered = await offline.startRendering()
  await context.close()
  return rendered
}

const mixMusic = async (voice: AudioBuffer, music: RenderRequest['music']): Promise<AudioBuffer> => {
  if (!music) return voice
  const offline = new OfflineAudioContext(2, voice.length, voice.sampleRate)
  const voiceSource = offline.createBufferSource()
  voiceSource.buffer = voice
  voiceSource.connect(offline.destination)
  const musicSource = offline.createBufferSource()
  musicSource.buffer = music.buffer
  const musicGain = offline.createGain()
  const duration = voice.duration
  const curve = new Float32Array(Math.max(2, Math.floor(duration * 20)))
  const voiceData = voice.getChannelData(0)
  for (let i = 0; i < curve.length; i += 1) {
    const time = (i / curve.length) * duration
    let gainValue = music.volume
    if (time < music.fadeIn) gainValue *= time / Math.max(0.05, music.fadeIn)
    if (duration - time < music.fadeOut) gainValue *= (duration - time) / Math.max(0.05, music.fadeOut)
    if (music.duck) {
      const sample = Math.min(voiceData.length - 1, Math.floor((time / duration) * voiceData.length))
      const loud = Math.abs(voiceData[sample] ?? 0)
      if (loud > 0.05) gainValue *= 0.35
    }
    curve[i] = Math.max(0, gainValue)
  }
  musicGain.gain.setValueCurveAtTime(curve, Math.max(0, music.offset), Math.max(0.1, duration - music.offset))
  musicSource.connect(musicGain)
  musicGain.connect(offline.destination)
  voiceSource.start()
  musicSource.start(Math.max(0, music.offset))
  const mixed = await offline.startRendering()
  return mixed
}

const paintGrade = (context: CanvasRenderingContext2D, width: number, height: number, gradeId: string) => {
  const grade = gradeById(gradeId)
  if (grade.overlay) {
    context.save()
    context.globalAlpha = grade.overlay.alpha
    context.fillStyle = grade.overlay.color
    context.fillRect(0, 0, width, height)
    context.restore()
  }
  if (grade.vignette > 0) {
    const gradient = context.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.2,
      width / 2,
      height / 2,
      width * 0.75,
    )
    gradient.addColorStop(0, 'rgba(0,0,0,0)')
    gradient.addColorStop(1, `rgba(0,0,0,${grade.vignette})`)
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
  }
}

const paintSubtitles = (
  context: CanvasRenderingContext2D,
  request: RenderRequest,
  segment: EditSegment,
  outputStart: number,
  time: number,
) => {
  const style = subtitleById(request.subtitleStyle)
  const speed = request.speed
  const words = segment.words.map((word) => ({
    text: word.text,
    start: outputStart + (word.start - segment.start) / speed,
    end: outputStart + (word.end - segment.start) / speed,
  }))
  const lines = layoutSubtitle({
    words,
    time,
    width: request.width,
    height: request.height,
    style,
    position: request.subtitlePosition,
    maxLines: request.maxLines,
    context,
  })
  for (const line of lines) {
    if (style.background && line.words.length) {
      const left = Math.min(...line.words.map((word) => word.x)) - style.padX
      const top = line.y - line.words[0]!.size - style.padY
      const boxWidth = line.width + style.padX * 2
      const boxHeight = line.words[0]!.size * 1.35 + style.padY * 2
      context.fillStyle = style.background
      context.beginPath()
      context.roundRect(left, top, boxWidth, boxHeight, style.radius)
      context.fill()
    }
    for (const word of line.words) {
      context.save()
      context.globalAlpha = word.opacity
      context.translate(word.x, word.y)
      context.scale(word.scale, word.scale)
      context.font = `${style.weight} ${word.size}px "${style.font}", sans-serif`
      context.textBaseline = 'alphabetic'
      context.lineJoin = 'round'
      if (style.shadow) {
        context.shadowColor = style.activeColor
        context.shadowBlur = 16
      }
      if (style.strokeWidth > 0) {
        context.strokeStyle = style.stroke
        context.lineWidth = style.strokeWidth
        context.strokeText(word.text, 0, 0)
      }
      context.fillStyle = word.active ? style.activeColor : style.color
      context.fillText(word.text, 0, 0)
      context.restore()
    }
  }
}

const wrapCard = (context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines.slice(0, 3)
}

const paintTitleCard = (
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  place: 'top' | 'bottom',
) => {
  const size = Math.max(28, width * 0.062)
  context.save()
  context.font = `700 ${size}px "Unbounded", sans-serif`
  const lines = wrapCard(context, text, width * 0.84)
  const boxHeight = lines.length * size * 1.2 + height * 0.04
  const top = place === 'top' ? height * 0.08 : height * 0.72
  context.fillStyle = 'rgba(20,19,17,0.82)'
  context.fillRect(width * 0.06, top, width * 0.88, boxHeight)
  context.fillStyle = '#f3eee6'
  context.textBaseline = 'top'
  lines.forEach((line, index) => {
    context.fillText(line, width * 0.09, top + height * 0.018 + index * size * 1.2)
  })
  context.restore()
}

const paintWatermark = (context: CanvasRenderingContext2D, width: number, height: number) => {
  context.save()
  context.globalAlpha = 0.82
  context.fillStyle = '#f3eee6'
  context.font = `500 ${Math.max(14, Math.round(width * 0.028))}px "Unbounded", sans-serif`
  context.fillText('CREATIVE STUDIO', width * 0.06, height * 0.9)
  context.fillStyle = '#ff3b1a'
  context.fillRect(width * 0.06, height * 0.912, width * 0.09, Math.max(3, height * 0.004))
  context.restore()
}

export const renderReel = async (request: RenderRequest): Promise<RenderOutput> => {
  const segments = keptSegments(request.segments)
  if (!segments.length) throw new Error(tr('Нет фрагментов для сборки.', 'There are no segments to assemble.'))
  throwIfAborted(request.signal)
  const duration = outputDuration(segments) / request.speed
  const frames = Math.max(1, Math.ceil(duration * request.fps))
  request.onProgress(0.02, 'Проверяем кодеки')

  const mp4 = new Mp4OutputFormat({ fastStart: 'in-memory' })
  let format: Mp4OutputFormat | WebMOutputFormat = mp4
  let extension: 'mp4' | 'webm' = 'mp4'
  let videoCodec = await getFirstEncodableVideoCodec(mp4.getSupportedVideoCodecs(), {
    width: request.width,
    height: request.height,
    frameRate: request.fps,
  })
  if (!videoCodec) {
    format = new WebMOutputFormat()
    extension = 'webm'
    videoCodec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
      width: request.width,
      height: request.height,
      frameRate: request.fps,
    })
  }
  if (!videoCodec) {
    throw new Error(tr('Этот браузер не умеет кодировать MP4 и WebM. Экспорт видео недоступен.', 'This browser cannot encode MP4 or WebM. Video export is unavailable.'))
  }

  const sampleRate = 48000
  request.onProgress(0.05, 'Собираем звук')
  const pieces: Float32Array[] = []
  for (const segment of segments) {
    throwIfAborted(request.signal)
    const source = request.sources.find((item) => item.id === segment.sourceId)
    if (!source) continue
    const pcm = await readMonoAudio(source.file, segment.start, segment.end, sampleRate)
    const stretched = await stretchOffThread(pcm, request.speed)
    if (stretched.length) pieces.push(stretched)
  }
  const voicePcm = pieces.length ? concatPcm(pieces, sampleRate, 0.03) : new Float32Array(sampleRate)
  const shaped = await shapeVoice(voicePcm, sampleRate, request.voice)
  const mixed = await mixMusic(shaped, request.music)

  const target = new BufferTarget()
  const output = new Output({ format, target })
  const canvas = document.createElement('canvas')
  canvas.width = request.width
  canvas.height = request.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error(tr('Canvas 2D недоступен.', 'Canvas 2D is unavailable.'))
  const videoSource = new CanvasSource(canvas, { codec: videoCodec, quality: new Quality(request.quality) })
  output.addVideoTrack(videoSource, { frameRate: request.fps })
  const audioCodec = await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs(), {
    numberOfChannels: mixed.numberOfChannels,
    sampleRate: mixed.sampleRate,
  })
  const audioSource = audioCodec
    ? new AudioBufferSource({ codec: audioCodec, quality: new Quality(request.quality) })
    : null
  if (audioSource) output.addAudioTrack(audioSource)
  await output.start()

  const soft = document.createElement('canvas')
  soft.width = request.width
  soft.height = request.height
  const softContext = soft.getContext('2d')
  const opened = new Map<string, Awaited<ReturnType<typeof openVideoTrack>>>()
  const sinks = new Map<string, CanvasSink>()
  let frameIndex = 0
  let outputCursor = 0
  try {
    for (const segment of segments) {
      const source = request.sources.find((item) => item.id === segment.sourceId)
      if (!source) continue
      if (!opened.has(source.id)) opened.set(source.id, await openVideoTrack(source.file))
      const openedSource = opened.get(source.id)!
      if (!sinks.has(source.id)) {
        sinks.set(
          source.id,
          new CanvasSink(openedSource.video, {
            width: request.width,
            height: request.height,
            fit: 'cover',
            poolSize: 3,
          }),
        )
      }
      const sink = sinks.get(source.id)!
      const segmentFrames = Math.max(1, Math.round(((segment.end - segment.start) / request.speed) * request.fps))
      const stamps: number[] = []
      for (let index = 0; index < segmentFrames; index += 1) {
        stamps.push(segment.start + (index / request.fps) * request.speed)
      }
      let localIndex = 0
      for await (const wrapped of sink.canvasesAtTimestamps(stamps)) {
        throwIfAborted(request.signal)
        context.clearRect(0, 0, request.width, request.height)
        const local = localIndex / request.fps
        const insert = segment.insert
        const showInsert = insert && local >= insert.offset && local <= insert.offset + insert.duration
        if (showInsert && insert) {
          drawInsert(context, insert.theme, request.width, request.height, local)
        } else if (wrapped) {
          context.save()
          context.filter = gradeById(request.grade).filter
          context.drawImage(wrapped.canvas, 0, 0, request.width, request.height)
          context.restore()
          const retouch = Math.min(1, Math.max(0, request.retouch))
          if (retouch > 0 && softContext) {
            softContext.clearRect(0, 0, request.width, request.height)
            softContext.filter = `blur(${(6 + retouch * 10).toFixed(1)}px)`
            softContext.drawImage(wrapped.canvas, 0, 0, request.width, request.height)
            softContext.filter = 'none'
            context.save()
            context.globalAlpha = retouch * 0.38
            context.drawImage(soft, 0, 0)
            context.restore()
          }
          paintGrade(context, request.width, request.height, request.grade)
        } else {
          context.fillStyle = '#141311'
          context.fillRect(0, 0, request.width, request.height)
        }
        if (request.subtitles !== false) paintSubtitles(context, request, segment, outputCursor, outputCursor + local)
        const shownAt = outputCursor + local
        if (request.hook && shownAt < 1.7) paintTitleCard(context, request.hook, request.width, request.height, 'top')
        if (request.endLine && duration - shownAt < 2) paintTitleCard(context, request.endLine, request.width, request.height, 'bottom')
        if (request.watermark) paintWatermark(context, request.width, request.height)
        await videoSource.add(outputCursor + local, 1 / request.fps)
        frameIndex += 1
        localIndex += 1
        if (frameIndex % 4 === 0) {
          request.onProgress(0.1 + (frameIndex / frames) * 0.8, `Кадр ${frameIndex} из ${frames}`)
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
      }
      outputCursor += segmentFrames / request.fps
    }
    videoSource.close()
    if (audioSource) {
      request.onProgress(0.92, 'Кодируем звук')
      await audioSource.add(mixed)
      audioSource.close()
    }
    request.onProgress(0.96, 'Собираем файл')
    await output.finalize()
  } finally {
    for (const item of opened.values()) item.input.dispose()
  }
  const buffer = target.buffer
  if (!buffer) throw new Error(tr('Кодер не вернул файл.', 'The encoder returned no file.'))
  const mime = extension === 'mp4' ? 'video/mp4' : 'video/webm'
  return {
    blob: new Blob([buffer], { type: mime }),
    mime,
    extension,
    videoCodec,
    audioCodec,
    duration,
  }
}
