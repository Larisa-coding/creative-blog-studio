import { tr } from '@/i18n/locale'
import type Konva from 'konva'
import { createRoot } from 'react-dom/client'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  getFirstEncodableVideoCodec,
} from 'mediabunny'
import { getAsset } from '@/database/projects'
import { blobIsVideo } from '@/features/carousel/videoClip'
import { SlideStage } from '@/features/carousel/SlideStage'
import type { CarouselDocument, Slide } from '@/types/scene'
import { ensureFonts } from '@/services/fonts'

const FPS = 12

const seekTo = async (video: HTMLVideoElement, time: number) => {
  if (video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.03) return
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 500)
    const done = () => {
      window.clearTimeout(timer)
      video.removeEventListener('seeked', done)
      resolve()
    }
    video.addEventListener('seeked', done)
    try {
      video.currentTime = Math.max(0, time)
    } catch {
      done()
    }
  })
}

export const assetIsMotion = async (assetId: string, source?: string): Promise<boolean> => {
  const blob = source ? await fetch(source).then((response) => response.blob()) : (await getAsset(assetId))?.blob
  if (!blob) return false
  const head = new Uint8Array(await blob.slice(0, 32).arrayBuffer())
  return blobIsVideo(blob, head)
}

export const slideIsMotion = async (slide: Slide, sources?: Record<string, string>): Promise<boolean> => {
  for (const object of slide.objects) {
    if (object.type !== 'image' || !object.assetId) continue
    if (await assetIsMotion(object.assetId, sources?.[object.assetId])) return true
  }
  return false
}

export const renderMovingSlide = async (
  doc: CarouselDocument,
  index: number,
  imageSources: Record<string, string> | undefined,
  onProgress?: (label: string) => void,
): Promise<{ blob: Blob; mime: string; extension: 'mp4' | 'webm' }> => {
  const slide = doc.slides[index]
  if (!slide) throw new Error(tr('Слайд не найден', 'Slide not found'))
  const families = slide.objects.flatMap((object) => (object.type === 'text' ? [object.fontFamily] : []))
  await ensureFonts(families)
  const mediaKey = `motion-${index}-${crypto.randomUUID()}`
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:-1;'
  document.body.append(host)
  const root = createRoot(host)
  const holder: { stage: Konva.Stage | null } = { stage: null }
  try {
    await new Promise<void>((resolve) => {
      root.render(
        <SlideStage
          slide={slide}
          width={doc.width}
          height={doc.height}
          zoom={1}
          pan={{ x: 0, y: 0 }}
          selectedIds={[]}
          mode="export"
          imageSources={imageSources}
          mediaKey={mediaKey}
          onStage={(next) => {
            holder.stage = next
          }}
          onReady={resolve}
        />,
      )
    })
    const stage = holder.stage
    if (!stage) throw new Error(tr('Слайд не собрался', 'The slide did not render'))
    const clips = [...document.querySelectorAll<HTMLVideoElement>(`video[data-carousel-key="${CSS.escape(mediaKey)}"]`)]
    if (!clips.length) throw new Error(tr('Видео слайда не открылось', 'The slide video did not open'))
    for (const clip of clips) clip.pause()
    const rawDuration = Math.max(...clips.map((clip) => (Number.isFinite(clip.duration) ? clip.duration : 0)))
    const duration = Math.min(30, Math.max(0.8, rawDuration || 2))
    const frames = Math.max(1, Math.round(duration * FPS))
    onProgress?.(`Собираем ролик, кадр 1 из ${frames}`)

    const mp4 = new Mp4OutputFormat({ fastStart: 'in-memory' })
    let format: Mp4OutputFormat | WebMOutputFormat = mp4
    let extension: 'mp4' | 'webm' = 'mp4'
    let codec = await getFirstEncodableVideoCodec(mp4.getSupportedVideoCodecs(), {
      width: doc.width,
      height: doc.height,
      frameRate: FPS,
    })
    if (!codec) {
      format = new WebMOutputFormat()
      extension = 'webm'
      codec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
        width: doc.width,
        height: doc.height,
        frameRate: FPS,
      })
    }
    if (!codec) throw new Error(tr('Этот браузер не умеет собирать MP4 и WebM.', 'This browser cannot build MP4 or WebM.'))
    const canvas = document.createElement('canvas')
    canvas.width = doc.width
    canvas.height = doc.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error(tr('Canvas 2D недоступен.', 'Canvas 2D is unavailable.'))
    const target = new BufferTarget()
    const output = new Output({ format, target })
    const track = new CanvasSource(canvas, { codec, quality: new Quality('medium') })
    output.addVideoTrack(track, { frameRate: FPS })
    await output.start()
    for (let frame = 0; frame < frames; frame += 1) {
      const time = Math.min(duration - 0.04, frame / FPS)
      await Promise.all(clips.map((clip) => seekTo(clip, time)))
      stage.batchDraw()
      const shot = stage.toCanvas({ pixelRatio: 1 })
      context.clearRect(0, 0, doc.width, doc.height)
      context.drawImage(shot, 0, 0)
      await track.add(frame / FPS, 1 / FPS)
      if (frame % 4 === 0) onProgress?.(`Собираем ролик, кадр ${frame + 1} из ${frames}`)
    }
    track.close()
    await output.finalize()
    const buffer = target.buffer
    if (!buffer) throw new Error(tr('Ролик не собрался', 'The clip did not encode'))
    const mime = extension === 'mp4' ? 'video/mp4' : 'video/webm'
    return { blob: new Blob([buffer], { type: mime }), mime, extension }
  } finally {
    root.unmount()
    host.remove()
  }
}
