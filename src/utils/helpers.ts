export const id = (): string => crypto.randomUUID()

export const cx = (...parts: Array<string | false | null | undefined>): string =>
  parts.filter(Boolean).join(' ')

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export type SaveTarget = 'gallery' | 'file'

export const saveTarget = (signals: {
  ios: boolean
  android: boolean
  coarse: boolean
  narrow: boolean
  touch: boolean
}): SaveTarget => {
  if (signals.ios || signals.android) return 'gallery'
  if (signals.coarse || (signals.touch && signals.narrow)) return 'gallery'
  return 'file'
}

export const readSaveTarget = (): SaveTarget => {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/i.test(ua)
  return saveTarget({
    ios,
    android,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    narrow: window.innerWidth < 1024,
    touch: navigator.maxTouchPoints > 0,
  })
}

export const asVideoFile = (blob: Blob, filename: string): File => {
  const webm = blob.type === 'video/webm' || /\.webm$/i.test(filename)
  const type = webm ? 'video/webm' : 'video/mp4'
  const base = filename.replace(/\.(mp4|webm)$/i, '') || 'creative-studio'
  return new File([blob], `${base}.${webm ? 'webm' : 'mp4'}`, { type })
}

export type ShareOutcome = 'shared' | 'cancelled' | 'blocked'

const isVideoFile = (file: File): boolean => file.type.startsWith('video/')

export type SlideSharePlan =
  | { kind: 'together'; files: File[] }
  | { kind: 'share-and-download'; share: File[]; download: File[] }
  | { kind: 'download'; files: File[] }

export const planSlideShare = (files: File[], canShare: (files: File[]) => boolean): SlideSharePlan => {
  const photos = files.filter((file) => !isVideoFile(file))
  const videos = files.filter((file) => isVideoFile(file))
  if (files.length && canShare(files)) return { kind: 'together', files }
  if (photos.length && videos.length && canShare(videos)) return { kind: 'share-and-download', share: videos, download: photos }
  if (photos.length && videos.length && canShare(photos)) return { kind: 'share-and-download', share: photos, download: videos }
  return { kind: 'download', files }
}

export type SlideShareOutcome = 'shared' | 'split' | 'downloaded' | 'cancelled' | 'blocked'

export const shareSlideFiles = async (files: File[], title: string): Promise<SlideShareOutcome> => {
  const canShare = (pack: File[]): boolean => {
    if (!pack.length || typeof navigator.share !== 'function') return false
    if (typeof navigator.canShare !== 'function') return true
    try {
      return navigator.canShare({ files: pack })
    } catch {
      return false
    }
  }
  const plan = planSlideShare(files, canShare)
  const saveCopies = (pack: File[]) => {
    for (const file of pack) downloadBlob(file, file.name)
  }
  if (plan.kind === 'download') {
    saveCopies(plan.files)
    return plan.files.length ? 'downloaded' : 'blocked'
  }
  if (plan.kind === 'share-and-download') saveCopies(plan.download)
  const pack = plan.kind === 'together' ? plan.files : plan.share
  try {
    await navigator.share({ files: pack, title })
    return plan.kind === 'together' ? 'shared' : 'split'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    return 'blocked'
  }
}

export const shareVideoFile = async (file: File, title: string): Promise<ShareOutcome> => {
  if (typeof navigator.share !== 'function') return 'blocked'
  const data: ShareData = { files: [file], title }
  if (typeof navigator.canShare === 'function' && !navigator.canShare(data)) return 'blocked'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    return 'blocked'
  }
}

export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export const safeFileName = (name: string, extension: string): string => {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return `${base || 'creative-studio'}.${extension}`
}

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б'
  const units = ['Б', 'КБ', 'МБ', 'ГБ']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`
}

export const formatClock = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export const localDay = (date = new Date()): string => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
