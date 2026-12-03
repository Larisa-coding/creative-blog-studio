import { tr } from '@/i18n/locale'
import { isVideoKind, sniffBytes } from '@/utils/sniff'

export const MAX_CAROUSEL_VIDEO_SECONDS = 30
export const MAX_CAROUSEL_VIDEO_BYTES = 50 * 1024 * 1024

export const blobIsVideo = (blob: Blob, head?: Uint8Array): boolean => {
  if (blob.type.startsWith('video/')) return true
  const bytes = head ?? new Uint8Array()
  return bytes.length > 0 && isVideoKind(sniffBytes(bytes))
}

export const readVideoDuration = (file: Blob): Promise<number> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.playsInline = true
    const finish = (result: number | Error) => {
      URL.revokeObjectURL(url)
      video.removeAttribute('src')
      video.load()
      if (result instanceof Error) reject(result)
      else resolve(result)
    }
    video.onloadedmetadata = () => finish(video.duration)
    video.onerror = () => finish(new Error('Видео не читается'))
    video.src = url
  })

export const assertCarouselVideo = async (file: File): Promise<void> => {
  if (file.size > MAX_CAROUSEL_VIDEO_BYTES) {
    throw new Error(tr('Видео больше 50 МБ. Для карусели нужен короткий ролик.', 'Video is over 50 MB. A carousel needs a short clip.'))
  }
  const duration = await readVideoDuration(file)
  if (Number.isFinite(duration) && duration > MAX_CAROUSEL_VIDEO_SECONDS) {
    throw new Error(tr('В карусель берём ролик до 30 секунд.', 'Carousel clips can be up to 30 seconds.'))
  }
}

export const videoFrame = async (file: Blob): Promise<ImageBitmap | null> => {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.defaultMuted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error('кадр'))
    })
    const target = Number.isFinite(video.duration) ? Math.min(0.12, video.duration / 3) : 0
    if (target > 0) {
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve()
        video.currentTime = target
      })
    }
    return await createImageBitmap(video)
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
    video.removeAttribute('src')
    video.load()
  }
}
