import { tr } from '@/i18n/locale'
import type Konva from 'konva'
import { createRoot } from 'react-dom/client'
import JSZip from 'jszip'
import { getAsset } from '@/database/projects'
import { copyPhotoOntoEverySlide } from '@/features/carousel/buildDocument'
import { buildPdf } from '@/features/carousel/pdf'
import { SlideStage } from '@/features/carousel/SlideStage'
import type { CarouselDocument } from '@/types/scene'
import { ensureFonts } from '@/services/fonts'
import { renderMovingSlide, slideIsMotion } from '@/features/carousel/motionExport'
import { asVideoFile, downloadBlob, readSaveTarget, safeFileName } from '@/utils/helpers'

const renderSlideBlob = async (
  doc: CarouselDocument,
  index: number,
  mime: 'image/png' | 'image/jpeg',
  quality: number,
  imageSources?: Record<string, string>,
): Promise<Blob> => {
  const families = doc.slides[index]?.objects.flatMap((object) => (object.type === 'text' ? [object.fontFamily] : [])) ?? []
  await ensureFonts(families)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:-1;'
  document.body.append(host)
  const root = createRoot(host)
  const holder: { stage: Konva.Stage | null } = { stage: null }
  await new Promise<void>((resolve) => {
    root.render(
      <SlideStage
        slide={doc.slides[index]!}
        width={doc.width}
        height={doc.height}
        zoom={1}
        pan={{ x: 0, y: 0 }}
        selectedIds={[]}
        mode="export"
        imageSources={imageSources}
        onStage={(next) => {
          holder.stage = next
        }}
        onReady={resolve}
      />,
    )
  })
  holder.stage?.draw()
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const blob = (await holder.stage?.toBlob({ mimeType: mime, quality, pixelRatio: 1 })) ?? null
  root.unmount()
  host.remove()
  if (!blob) throw new Error(tr('Не удалось отрисовать слайд', 'Could not render the slide'))
  return blob
}

const storedImageSources = async (
  doc: CarouselDocument,
  given?: Record<string, string>,
): Promise<{ sources: Record<string, string>; created: string[] }> => {
  const sources = { ...given }
  const created: string[] = []
  const ids = new Set<string>()
  for (const slide of doc.slides) {
    for (const object of slide.objects) {
      if (object.type === 'image' && object.assetId && !sources[object.assetId]) ids.add(object.assetId)
    }
  }
  await Promise.all(
    [...ids].map(async (assetId) => {
      const asset = await getAsset(assetId)
      if (!asset?.blob) return
      const url = URL.createObjectURL(asset.blob)
      sources[assetId] = url
      created.push(url)
    }),
  )
  return { sources, created }
}

const releaseSources = (urls: string[]) => {
  for (const url of urls) URL.revokeObjectURL(url)
}

export const exportCarousel = async (
  doc: CarouselDocument,
  kind: 'png' | 'jpeg' | 'pdf' | 'zip',
  quality: number,
  onlyIndex?: number,
  imageSources?: Record<string, string>,
): Promise<{ blob: Blob; extension: string; mime: string }> => {
  const ready = copyPhotoOntoEverySlide(doc)
  const indexes = onlyIndex === undefined ? ready.slides.map((_, index) => index) : [onlyIndex]
  const loaded = await storedImageSources(ready, imageSources)
  try {
    if (kind === 'pdf') {
      const pages = []
      for (const index of indexes) {
        const blob = await renderSlideBlob(ready, index, 'image/jpeg', quality, loaded.sources)
        pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: doc.width, height: doc.height })
      }
      return { blob: new Blob([buildPdf(pages) as BlobPart], { type: 'application/pdf' }), extension: 'pdf', mime: 'application/pdf' }
    }
    if (kind === 'zip' || indexes.length > 1) {
      const zip = new JSZip()
      for (const index of indexes) {
        const slide = ready.slides[index]
        if (slide && (await slideIsMotion(slide, loaded.sources))) {
          const motion = await renderMovingSlide(ready, index, loaded.sources)
          zip.file(`${String(index + 1).padStart(2, '0')}.${motion.extension}`, motion.blob)
          continue
        }
        const blob = await renderSlideBlob(ready, index, kind === 'jpeg' ? 'image/jpeg' : 'image/png', quality, loaded.sources)
        zip.file(`${String(index + 1).padStart(2, '0')}.${kind === 'jpeg' ? 'jpg' : 'png'}`, blob)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      return { blob, extension: 'zip', mime: 'application/zip' }
    }
    const mime = kind === 'jpeg' ? 'image/jpeg' : 'image/png'
    const blob = await renderSlideBlob(ready, indexes[0] ?? 0, mime, quality, loaded.sources)
    return { blob, extension: kind === 'jpeg' ? 'jpg' : 'png', mime }
  } finally {
    releaseSources(loaded.created)
  }
}

const onPhone = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024

export const savePdf = async (
  doc: CarouselDocument,
  quality: number,
  name: string,
  imageSources?: Record<string, string>,
): Promise<'shared' | 'files'> => {
  const exported = await exportCarousel(doc, 'pdf', quality, undefined, imageSources)
  const filename = safeFileName(name, 'pdf')
  const file = new File([exported.blob], filename, { type: 'application/pdf' })
  if (onPhone() && typeof navigator.share === 'function') {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
    }
  }
  downloadBlob(file, filename)
  return 'files'
}

export type SavedSlides = { mode: 'shared' | 'files' | 'needs-tap'; files: File[] }

const deliverSlides = async (files: File[], name: string): Promise<SavedSlides> => {
  const moving = files.some((file) => file.type.startsWith('video/'))
  const phone = readSaveTarget() === 'gallery'
  // After a long frame assemble the user-gesture is gone — never auto-share video.
  // The UI shows a second “Save to gallery” tap that owns the share sheet.
  if (moving && phone) return { mode: 'needs-tap', files }
  if (phone && typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: name })
      return { mode: 'shared', files }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
    }
  }
  for (const file of files) {
    downloadBlob(file, file.name)
    await new Promise((resolve) => window.setTimeout(resolve, 350))
  }
  return { mode: 'files', files }
}

export const saveSlidePictures = async (
  doc: CarouselDocument,
  quality: number,
  name: string,
  imageSources?: Record<string, string>,
  onlyIndex?: number,
  onProgress?: (label: string) => void,
): Promise<SavedSlides> => {
  const ready = copyPhotoOntoEverySlide(doc)
  const loaded = await storedImageSources(ready, imageSources)
  const files: File[] = []
  const indexes = onlyIndex === undefined ? ready.slides.map((_, index) => index) : [onlyIndex]
  try {
    for (const index of indexes) {
      const slide = ready.slides[index]
      if (slide && (await slideIsMotion(slide, loaded.sources))) {
        onProgress?.(`Собираем ролик слайда ${index + 1}`)
        const motion = await renderMovingSlide(ready, index, loaded.sources, onProgress)
        files.push(asVideoFile(motion.blob, `${String(index + 1).padStart(2, '0')}.${motion.extension}`))
        continue
      }
      const blob = await renderSlideBlob(ready, index, 'image/png', quality, loaded.sources)
      files.push(new File([blob], `${String(index + 1).padStart(2, '0')}.png`, { type: 'image/png' }))
    }
  } finally {
    releaseSources(loaded.created)
  }
  return deliverSlides(files, name)
}
