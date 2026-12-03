import type Konva from 'konva'
import { createRoot } from 'react-dom/client'
import JSZip from 'jszip'
import { copyPhotoOntoEverySlide } from '@/features/carousel/buildDocument'
import { buildPdf } from '@/features/carousel/pdf'
import { SlideStage } from '@/features/carousel/SlideStage'
import type { CarouselDocument } from '@/types/scene'
import { ensureFonts } from '@/services/fonts'
import { downloadBlob, safeFileName } from '@/utils/helpers'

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
  host.style.cssText = 'position:fixed;left:-12000px;top:0;pointer-events:none;'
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
  await new Promise((resolve) => requestAnimationFrame(resolve))
  const blob = (await holder.stage?.toBlob({ mimeType: mime, quality, pixelRatio: 1 })) ?? null
  root.unmount()
  host.remove()
  if (!blob) throw new Error('Не удалось отрисовать слайд')
  return blob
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
  if (kind === 'pdf') {
    const pages = []
    for (const index of indexes) {
      const blob = await renderSlideBlob(ready, index, 'image/jpeg', quality, imageSources)
      pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: doc.width, height: doc.height })
    }
    return { blob: new Blob([buildPdf(pages) as BlobPart], { type: 'application/pdf' }), extension: 'pdf', mime: 'application/pdf' }
  }
  if (kind === 'zip' || indexes.length > 1) {
    const zip = new JSZip()
    for (const index of indexes) {
      const blob = await renderSlideBlob(ready, index, kind === 'jpeg' ? 'image/jpeg' : 'image/png', quality, imageSources)
      zip.file(`${String(index + 1).padStart(2, '0')}.${kind === 'jpeg' ? 'jpg' : 'png'}`, blob)
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    return { blob, extension: 'zip', mime: 'application/zip' }
  }
  const mime = kind === 'jpeg' ? 'image/jpeg' : 'image/png'
  const blob = await renderSlideBlob(ready, indexes[0] ?? 0, mime, quality, imageSources)
  return { blob, extension: kind === 'jpeg' ? 'jpg' : 'png', mime }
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

export const saveSlidePictures = async (
  doc: CarouselDocument,
  quality: number,
  name: string,
  imageSources?: Record<string, string>,
): Promise<'shared' | 'files'> => {
  const ready = copyPhotoOntoEverySlide(doc)
  const files: File[] = []
  for (let index = 0; index < ready.slides.length; index += 1) {
    const blob = await renderSlideBlob(ready, index, 'image/png', quality, imageSources)
    files.push(new File([blob], `${String(index + 1).padStart(2, '0')}.png`, { type: 'image/png' }))
  }
  if (typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
    await navigator.share({ files, title: name })
    return 'shared'
  }
  for (const file of files) {
    downloadBlob(file, safeFileName(`${name}-${file.name.replace(/\.png$/, '')}`, 'png'))
    await new Promise((resolve) => window.setTimeout(resolve, 450))
  }
  return 'files'
}
