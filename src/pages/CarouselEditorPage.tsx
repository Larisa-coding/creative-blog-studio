import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { createProject, getProject, putAsset, renameProject, saveProject } from '@/database/projects'
import { copyPhotoOntoEverySlide, materialize } from '@/features/carousel/buildDocument'
import { contrastText } from '@/features/carousel/colors'
import { TEMPLATES, templateById } from '@/features/carousel/catalog'
import {
  alignObjects,
  createImageObject,
  createLine,
  createShape,
  createSticker,
  createText,
  duplicateObjects,
  groupObjects,
  orderObjects,
  patchSlide,
  removeObjects,
  replaceImageAsset,
  replaceObject,
  setImageFocus,
} from '@/features/carousel/editorActions'
import { EFFECTS, activeEffectIds, applyEffect } from '@/features/carousel/effects'
import { exportCarousel, savePdf, saveSlidePictures } from '@/features/carousel/exportSlides'
import { STICKER_CHOICES } from '@/features/carousel/stickers'
import { SlideStage } from '@/features/carousel/SlideStage'
import { slideCopy, sourceToRaw } from '@/features/carousel/splitText'
import { emptyReel } from '@/features/reels/document'
import { FONT_LIBRARY } from '@/services/fonts'
import { usePlan } from '@/features/subscription/account'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import type { CarouselDocument, SceneObject, ShapeObject, StickerName, TextObject } from '@/types/scene'
import { haptic } from '@/utils/haptics'
import { downloadBlob, id, safeFileName, shareSlideFiles } from '@/utils/helpers'
import { fontHasCyrillic, isFontKind, isImageKind, isVideoKind, sniffBytes } from '@/utils/sniff'
import { EFFECT_EN, STICKER_EN, TEMPLATE_EN, useTemplateFace } from '@/i18n/catalogEn'
import { tr, useLocale, useTr } from '@/i18n/locale'
import { FilePick } from '@/components/FilePick'
import { Button } from '@/components/ui'
import { extractPalette } from '@/features/carousel/colors'
import { assertCarouselVideo, videoFrame } from '@/features/carousel/videoClip'

export const CarouselEditorPage = () => {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const [name, setName] = useState(() => tr('Карусель', 'Carousel'))
  const [galleryFiles, setGalleryFiles] = useState<File[] | null>(null)
  const [doc, setDoc] = useState<CarouselDocument | null>(null)
  const [past, setPast] = useState<CarouselDocument[]>([])
  const [slideIndex, setSlideIndex] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const galleryPick = useRef<HTMLInputElement>(null)
  const replaceTarget = useRef<string | null>(null)
  const galleryOpened = useRef(0)
  const focusBefore = useRef<CarouselDocument | null>(null)
  const textBurst = useRef<string | null>(null)
  const docRef = useRef<CarouselDocument | null>(null)
  const pastRef = useRef<CarouselDocument[]>([])
  const futureRef = useRef<CarouselDocument[]>([])
  const [zoom, setZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 1024 ? Math.max(0.18, (window.innerWidth - 24) / 1080) : 0.35))
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const [pinned, setPinned] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024)
  const frameRef = useRef<HTMLElement>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const [decorAll, setDecorAll] = useState(false)
  const [saved, setSaved] = useState(true)
  const [quality, setQuality] = useState(0.92)
  const [editing, setEditing] = useState<string | null>(null)
  const [picker, setPicker] = useState<'shape' | 'sticker' | null>(null)
  const entitlements = entitlementsFor(usePlan())
  const t = useTr()
  const locale = useLocale()
  const face = useTemplateFace()

  useEffect(() => {
    void getProject(projectId).then((record) => {
      if (!record || record.kind !== 'carousel') return
      setName(record.name)
      const loaded = copyPhotoOntoEverySlide(record.document as CarouselDocument)
      docRef.current = loaded
      pastRef.current = []
      futureRef.current = []
      setPast([])
      setDoc(loaded)
      if (loaded !== record.document) setSaved(false)
    })
  }, [projectId])

  const commit = useCallback((next: CarouselDocument, mode: 'push' | 'coalesce' = 'push') => {
    if (mode === 'push') textBurst.current = null
    const current = docRef.current
    if (current && mode === 'push') {
      pastRef.current = [...pastRef.current.slice(-40), current]
      setPast(pastRef.current)
    }
    futureRef.current = []
    docRef.current = next
    setDoc(next)
    setSaved(false)
  }, [])

  const undo = useCallback(() => {
    const prev = pastRef.current[pastRef.current.length - 1]
    const current = docRef.current
    if (!prev || !current) return
    textBurst.current = null
    pastRef.current = pastRef.current.slice(0, -1)
    futureRef.current = [current, ...futureRef.current]
    docRef.current = prev
    setPast(pastRef.current)
    setDoc(prev)
    setSaved(false)
  }, [])

  useEffect(() => {
    if (!doc || saved) return
    const timer = window.setTimeout(() => {
      void getProject(projectId).then((record) => {
        if (!record) return
        void saveProject({ ...record, name, document: doc }).then(() => setSaved(true))
      })
    }, 700)
    return () => window.clearTimeout(timer)
  }, [doc, name, projectId, saved])

  useEffect(() => {
    const object = doc?.slides[slideIndex]?.objects.find((item) => item.type === 'text' && selected.includes(item.id))
    if (!object) return
    const field = document.getElementById(`slide-copy-${object.id}`)
    if (!field || document.activeElement === field) return
    field.scrollIntoView({ block: 'nearest' })
  }, [doc, slideIndex, selected])

  const frameWidth = doc?.width
  useEffect(() => {
    const node = frameRef.current
    if (!node || !frameWidth) return
    const fit = () => {
      const layout = document.documentElement.clientWidth
      const narrow = layout < 1024
      setPinned(narrow)
      if (!narrow) return
      const available = Math.min(node.clientWidth || layout, layout)
      const fitted = Math.max(0.12, (available - 8) / frameWidth)
      setZoom((current) => (frameWidth * current > available - 8 ? fitted : current))
      setPan({ x: 0, y: 0 })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [frameWidth])

  const handleSwipeStart = (event: React.PointerEvent) => {
    if (window.innerWidth >= 1024) return
    swipeStart.current = { x: event.clientX, y: event.clientY }
  }

  const handleSwipeEnd = (event: React.PointerEvent) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || !doc || window.innerWidth >= 1024) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return
    setSlideIndex((index) => (dx < 0 ? Math.min(doc.slides.length - 1, index + 1) : Math.max(0, index - 1)))
    setSelected([])
  }

  const slide = doc?.slides[slideIndex]
  const selectedObjects = useMemo(
    () => slide?.objects.filter((object) => selected.includes(object.id)) ?? [],
    [slide, selected],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return
      if (!doc) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          const next = futureRef.current[0]
          const current = docRef.current
          if (!next || !current) return
          textBurst.current = null
          futureRef.current = futureRef.current.slice(1)
          pastRef.current = [...pastRef.current, current]
          docRef.current = next
          setPast(pastRef.current)
          setDoc(next)
          setSaved(false)
        } else undo()
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault()
        const result = duplicateObjects(doc, slideIndex, selected)
        commit(result.doc)
        setSelected(result.ids)
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        commit(removeObjects(doc, slideIndex, selected))
        setSelected([])
      }
      if (event.key === '[') commit(orderObjects(doc, slideIndex, selected, -1))
      if (event.key === ']') commit(orderObjects(doc, slideIndex, selected, 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doc, selected, slideIndex, commit, undo])

  if (!doc || !slide) return <p className="p-8 text-muted">{t('Загружаем проект…', 'Loading the project…')}</p>

  const fittedZoom = () => {
    const layout = document.documentElement.clientWidth
    const room = Math.min(frameRef.current?.clientWidth || layout, layout)
    return Math.max(0.12, (room - 8) / doc.width)
  }

  const handleZoomIn = () => {
    setZoom((value) => Math.min(pinned ? fittedZoom() : 1.5, value + 0.1))
  }

  const handleZoomOut = () => {
    setZoom((value) => Math.max(0.12, value - 0.1))
  }

  const updateSelected = (patch: Partial<SceneObject>) => {
    commit(
      patchSlide(doc, slideIndex, (current) => ({
        ...current,
        objects: current.objects.map((object) => (selected.includes(object.id) ? ({ ...object, ...patch } as SceneObject) : object)),
      })),
    )
  }

  const add = (object: SceneObject) => {
    commit(patchSlide(doc, slideIndex, (current) => ({ ...current, objects: [...current.objects, object] })))
    setSelected([object.id])
  }

  const replacePhoto = (file: File, objectId: string) => {
    if (!doc) return
    void (async () => {
      const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
      const sniffed = sniffBytes(bytes)
      const video = isVideoKind(sniffed) || file.type.startsWith('video/')
      if (!video && !isImageKind(sniffed)) {
        toast.error(t('Файл не похож на изображение', 'The file does not look like an image'))
        return
      }
      if (video) {
        try {
          await assertCarouselVideo(file)
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('Видео не подошло', 'The video did not fit'))
          return
        }
      }
      const assetId = id()
      await putAsset({
        id: assetId,
        projectId,
        kind: video ? 'video' : 'image',
        name: file.name,
        mime: file.type || (video ? 'video/mp4' : 'image/png'),
        blob: file,
      })
      commit(replaceImageAsset(doc, objectId, assetId))
      setSelected([objectId])
      toast(video ? t('Видео в кадре заменено', 'The video in the frame was replaced') : t('Фото заменено', 'The photo was replaced'))
    })()
  }

  const openGallery = (objectId: string) => {
    const now = Date.now()
    if (now - galleryOpened.current < 500) return
    galleryOpened.current = now
    replaceTarget.current = objectId
    galleryPick.current?.click()
  }

  const handleGallery = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    const objectId = replaceTarget.current
    if (!file || !objectId) return
    replacePhoto(file, objectId)
  }

  const addPhoto = (file: File) => {
    void (async () => {
      const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
      if (!isImageKind(sniffBytes(bytes))) {
        toast.error(t('Файл не похож на изображение', 'The file does not look like an image'))
        return
      }
      const bitmap = await createImageBitmap(file)
      const assetId = id()
      await putAsset({ id: assetId, projectId, kind: 'image', name: file.name, mime: file.type || 'image/png', blob: file })
      add(createImageObject(doc, assetId))
      const palette = extractPalette(bitmap, bitmap.width, bitmap.height)
      bitmap.close()
      if (palette[0]) toast(t(`Цвета фото: ${palette.map((swatch) => swatch.hex).join(' ')}`, `Photo colors: ${palette.map((swatch) => swatch.hex).join(' ')}`))
    })()
  }

  const addClip = (file: File) => {
    void (async () => {
      const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
      if (!isVideoKind(sniffBytes(bytes)) && !file.type.startsWith('video/')) {
        toast.error(t('Файл не похож на видео', 'The file does not look like a video'))
        return
      }
      try {
        await assertCarouselVideo(file)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('Видео не подошло', 'The video did not fit'))
        return
      }
      const assetId = id()
      await putAsset({ id: assetId, projectId, kind: 'video', name: file.name, mime: file.type || 'video/mp4', blob: file })
      add(createImageObject(doc, assetId))
      const frame = await videoFrame(file)
      if (frame) {
        const palette = extractPalette(frame, frame.width, frame.height)
        frame.close()
        if (palette[0]) toast(t(`Ролик без звука. Цвета кадра: ${palette.map((swatch) => swatch.hex).join(' ')}`, `Silent clip. Frame colors: ${palette.map((swatch) => swatch.hex).join(' ')}`))
        else toast(t('Ролик играет в кадре без звука', 'The clip plays in the frame without sound'))
      } else toast(t('Ролик играет в кадре без звука', 'The clip plays in the frame without sound'))
    })()
  }

  const active = new Set(activeEffectIds(slide, selectedObjects))

  const exportAs = (kind: 'png' | 'jpeg' | 'pdf' | 'zip', only?: number) => {
    void exportCarousel(doc, kind, quality, only)
      .then((file) => downloadBlob(file.blob, safeFileName(name, file.extension)))
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Экспорт не удался', 'Export failed')))
  }

  const saveDocumentPdf = () => {
    void savePdf(doc, quality, name)
      .then((mode) => {
        if (mode === 'files') toast(t('PDF сохраняется на телефон', 'The PDF is saving to the phone'))
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        toast.error(error instanceof Error ? error.message : t('Экспорт не удался', 'Export failed'))
      })
  }

  const savePack = (onlyIndex?: number) => {
    setGalleryFiles(null)
    void saveSlidePictures(doc, quality, name, undefined, onlyIndex, (label) => {
      toast.loading(label, { id: 'carousel-motion' })
    })
      .then((saved) => {
        toast.dismiss('carousel-motion')
        const moving = saved.files.some((file) => file.type.startsWith('video/'))
        if (saved.mode === 'needs-tap') {
          setGalleryFiles(saved.files)
          haptic('success')
          toast(t('Ролик собран из кадров. Нажмите «Сохранить в галерею» и выберите «Сохранить видео».', 'The clip is assembled from frames. Tap “Save to gallery” and choose “Save Video”.'))
          return
        }
        if (saved.mode === 'files') {
          haptic('success')
          toast(moving ? t('Ролик сохраняется на устройство', 'The clip is saving to the device') : t('Слайды сохраняются картинками по очереди', 'Slides are saving as pictures, one by one'))
        }
        if (saved.mode === 'shared' && moving) {
          haptic('success')
          toast.success(t('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.'))
        }
      })
      .catch((error: unknown) => {
        toast.dismiss('carousel-motion')
        if (error instanceof DOMException && error.name === 'AbortError') return
        haptic('error')
        toast.error(error instanceof Error ? error.message : t('Экспорт не удался', 'Export failed'))
      })
  }

  const savePictures = () => savePack()

  const saveToGallery = () => {
    if (!galleryFiles?.length) return
    const files = galleryFiles
    const moving = files.some((file) => file.type.startsWith('video/'))
    const still = files.some((file) => !file.type.startsWith('video/'))
    void shareSlideFiles(files, name).then((outcome) => {
      if (outcome === 'cancelled') return
      if (outcome === 'shared') {
        haptic('success')
        toast.success(
          moving && still
            ? t('Фото и ролики в меню. Для видео выберите «Сохранить видео».', 'Photos and clips are in the menu. For a video, choose “Save Video”.')
            : moving
              ? t('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.')
              : t('Слайды в меню сохранения.', 'The slides are in the save menu.'),
        )
        return
      }
      if (outcome === 'split') {
        haptic('success')
        toast.success(t('Фото сохраняются на устройство. В меню для роликов выберите «Сохранить видео».', 'The photos are saving to the device. In the menu, choose “Save Video” for the clips.'))
        return
      }
      if (outcome === 'downloaded') {
        haptic('success')
        toast(still && moving ? t('Фото и ролики сохраняются на устройство', 'Photos and clips are saving to the device') : t('Слайды сохраняются на устройство', 'The slides are saving to the device'))
        return
      }
      haptic('error')
      toast.error(t('Меню сохранения не открылось. Нажмите кнопку ещё раз.', 'The save menu did not open. Tap the button again.'))
    })
  }

  const openReel = () => {
    if (!doc) return
    const copies = doc.sourceSlides.map((slide) => slideCopy(slide))
    const hook = copies[0]?.title || name
    const endLine = copies.at(-1)?.title || hook
    const notes = copies.map((copy) => [copy.title, copy.body].filter(Boolean).join('. ')).filter(Boolean).join('\n')
    void createProject({
      name: `${name} · ${t('рилс', 'reel')}`,
      kind: 'reel',
      document: { ...emptyReel(), hook, endLine, notes },
    }).then((record) => navigate(`/reels/${record.id}`))
  }

  const addShape = (shape: ShapeObject['shape'], cornerRadius = 0) => {
    add(createShape(doc, shape, cornerRadius))
    setPicker(null)
  }

  const addSticker = (sticker: StickerName) => {
    add(createSticker(doc, sticker))
    setPicker(null)
  }

  const activeText = selectedObjects.find((object): object is TextObject => object.type === 'text')
  const photoOnSlide = slide?.objects.find((object) => object.type === 'image' && object.assetId)
  const selectedPhoto = selectedObjects.find((object) => object.type === 'image')
  const replacePhotoId = selectedPhoto?.id ?? photoOnSlide?.id
  const framed = selectedPhoto?.type === 'image' ? selectedPhoto : photoOnSlide?.type === 'image' ? photoOnSlide : null

  const previewFocus = (focusX: number, focusY: number) => {
    if (!framed) return
    const assetId = framed.assetId
    setDoc((current) => {
      const next = current ? setImageFocus(current, assetId, focusX, focusY) : current
      docRef.current = next
      return next
    })
    setSaved(false)
  }

  const beginFocus = () => {
    focusBefore.current = doc
  }

  const endFocus = () => {
    const origin = focusBefore.current
    focusBefore.current = null
    if (!origin) return
    pastRef.current = [...pastRef.current.slice(-40), origin]
    futureRef.current = []
    setPast(pastRef.current)
  }

  const placeFocus = (focusX: number, focusY: number) => {
    if (!framed) return
    commit(setImageFocus(doc, framed.assetId, focusX, focusY))
  }

  const roleLabel = (role: TextObject['role']) => {
    if (role === 'title') return t('Заголовок', 'Headline')
    if (role === 'subtitle') return t('Подзаголовок', 'Subhead')
    if (role === 'body') return t('Текст', 'Text')
    if (role === 'kicker') return t('Рубрика', 'Kicker')
    if (role === 'page') return t('Номер', 'Number')
    return t('Надпись', 'Label')
  }

  const writeSlideText = (objectId: string, role: TextObject['role'], text: string) => {
    const kind = role === 'title' ? 'heading' : role === 'subtitle' ? 'subheading' : role === 'body' ? 'paragraph' : null
    const sameRoleIndex = slide.objects.filter((object) => object.type === 'text' && object.role === role).findIndex((object) => object.id === objectId)
    let seen = 0
    const sourceSlides = doc.sourceSlides.map((source, index) => {
      if (index !== slideIndex || !kind) return source
      return {
        ...source,
        blocks: source.blocks.map((block) => {
          if (block.kind !== kind) return block
          const match = seen === sameRoleIndex
          seen += 1
          return match ? { ...block, text } : block
        }),
      }
    })
    const mode = textBurst.current === objectId ? 'coalesce' : 'push'
    commit(
      {
        ...patchSlide(doc, slideIndex, (current) => ({
          ...current,
          objects: current.objects.map((object) => (object.id === objectId && object.type === 'text' ? { ...object, text } : object)),
        })),
        sourceSlides,
        sourceRaw: sourceToRaw(sourceSlides),
      },
      mode,
    )
    textBurst.current = objectId
  }

  const textRank = (role: TextObject['role']) => {
    if (role === 'title') return 0
    if (role === 'body') return 1
    if (role === 'subtitle') return 2
    if (role === 'kicker') return 3
    return 4
  }
  const slideTexts = slide.objects
    .filter((object): object is TextObject => object.type === 'text' && object.visible)
    .sort((left, right) => textRank(left.role) - textRank(right.role))

  return (
    <div className="grid min-h-[calc(100vh-57px)] min-w-0 max-w-full overflow-x-clip lg:grid-cols-[240px_minmax(0,1fr)_280px]">
      <aside className="min-w-0 border-r border-line p-3">
        <input
          className="w-full bg-transparent font-display text-lg outline-none"
          value={name}
          aria-label={t('Название проекта', 'Project name')}
          onChange={(event) => {
            setName(event.target.value)
            setSaved(false)
            void renameProject(projectId, event.target.value)
          }}
        />
        <p className="mt-1 font-mono text-[10px] text-muted">{saved ? t('СОХРАНЕНО', 'SAVED') : t('СОХРАНЯЕМ', 'SAVING')}</p>
        <div className="mt-4 space-y-2">
          {doc.slides.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`block w-full border p-2 text-left text-sm ${index === slideIndex ? 'border-acid' : 'border-line'}`}
              style={{ background: item.background.fill, color: contrastText(item.background.fill) }}
              onClick={() => {
                setSlideIndex(index)
                setSelected([])
              }}
            >
              {String(index + 1).padStart(2, '0')} {item.name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            tone="ghost"
            onClick={() => {
              const sourceSlides = [...doc.sourceSlides, { id: id(), blocks: [{ id: id(), kind: 'heading' as const, text: t('Новый слайд', 'New slide'), emphasis: false }] }]
              commit(materialize({ ...doc, sourceSlides, ...(locale === 'en' ? { kicker: TEMPLATE_EN[doc.templateId]?.kicker } : {}) }))
            }}
          >
            {t('Слайд', 'Slide')}
          </Button>
          <Button
            tone="ghost"
            onClick={() => {
              if (doc.slides.length < 2) return
              const sourceSlides = doc.sourceSlides.filter((_, index) => index !== slideIndex)
              commit(materialize({ ...doc, sourceSlides, ...(locale === 'en' ? { kicker: TEMPLATE_EN[doc.templateId]?.kicker } : {}) }))
              setSlideIndex(Math.max(0, slideIndex - 1))
            }}
          >
            {t('Удалить', 'Delete')}
          </Button>
        </div>
      </aside>
      <section ref={frameRef} className="relative min-w-0 max-w-full overflow-x-clip overflow-y-auto overscroll-x-none bg-graphite">
        <div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b border-line bg-ink/90 p-2">
          <Button tone="paper" disabled={past.length === 0} aria-label={t('Отменить последнее действие', 'Undo the last action')} onClick={undo}>
            {t('Отменить', 'Undo')}
          </Button>
          <Button tone="ghost" onClick={() => add(createText(doc))}>{t('Текст', 'Text')}</Button>
          <Button tone="ghost" aria-expanded={picker === 'shape'} onClick={() => setPicker((current) => (current === 'shape' ? null : 'shape'))}>{t('Фигура', 'Shape')}</Button>
          <Button tone="ghost" aria-expanded={picker === 'sticker'} onClick={() => setPicker((current) => (current === 'sticker' ? null : 'sticker'))}>{t('Стикер', 'Sticker')}</Button>
          <Button tone="ghost" onClick={() => add(createLine(doc))}>{t('Линия', 'Line')}</Button>
          <FilePick label={t('Добавить фото', 'Add a photo')} accept="image/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addPhoto(file) }} />
          {replacePhotoId && (
            <FilePick label={t('Заменить фото', 'Replace photo')} accept="image/*,video/mp4,video/webm,video/quicktime,video/*" tone="acid" onFiles={(files) => { const file = files[0]; if (file) replacePhoto(file, replacePhotoId) }} />
          )}
          <FilePick label={t('Добавить видео', 'Add a video')} accept="video/mp4,video/webm,video/quicktime,video/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addClip(file) }} />
          {picker === 'shape' && (
            <div className="flex w-full flex-wrap gap-1" role="listbox" aria-label={t('Фигуры', 'Shapes')}>
              <Button tone="paper" onClick={() => addShape('rect')}>{t('Прямоугольник', 'Rectangle')}</Button>
              <Button tone="paper" onClick={() => addShape('rect', 48)}>{t('Плашка', 'Plate')}</Button>
              <Button tone="paper" onClick={() => addShape('ellipse')}>{t('Круг', 'Circle')}</Button>
              <Button tone="paper" onClick={() => addShape('triangle')}>{t('Треугольник', 'Triangle')}</Button>
              <Button tone="paper" onClick={() => addShape('diamond')}>{t('Ромб', 'Diamond')}</Button>
            </div>
          )}
          {picker === 'sticker' && (
            <div className="flex w-full flex-wrap gap-1" role="listbox" aria-label={t('Стикеры', 'Stickers')}>
              {STICKER_CHOICES.map((choice) => (
                <Button key={choice.id} tone="paper" onClick={() => addSticker(choice.id)}>{t(choice.label, STICKER_EN[choice.id] ?? choice.label)}</Button>
              ))}
            </div>
          )}
          <Button tone={decorAll ? 'ghost' : 'paper'} aria-pressed={!decorAll} onClick={() => setDecorAll(false)}>{t('Этот слайд', 'This slide')}</Button>
          <Button tone={decorAll ? 'paper' : 'ghost'} aria-pressed={decorAll} onClick={() => setDecorAll(true)}>{t('Все слайды', 'All slides')}</Button>
          <Button tone={activeEffectIds(slide, selectedObjects).includes('grid') ? 'signal' : 'ghost'} aria-pressed={activeEffectIds(slide, selectedObjects).includes('grid')} onClick={() => commit(applyEffect(doc, decorAll ? doc.slides.map((item) => item.id) : [slide.id], 'grid', selectedObjects))}>{t('Сетка', 'Grid')}</Button>
          <Button tone="ghost" aria-label={t('Приблизить', 'Zoom in')} onClick={handleZoomIn}>+</Button>
          <Button tone="ghost" aria-label={t('Отдалить', 'Zoom out')} onClick={handleZoomOut}>−</Button>
        </div>
        <input
          ref={galleryPick}
          className="absolute h-px w-px opacity-0"
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
          aria-label={t('Заменить фото из галереи', 'Replace the photo from the gallery')}
          tabIndex={-1}
          onChange={handleGallery}
        />
        <div
          className="mx-auto w-full min-w-0 max-w-full touch-manipulation overflow-hidden p-1 lg:p-4"
          role="application"
          aria-label={t('Холст карусели', 'Carousel canvas')}
          onPointerDown={handleSwipeStart}
          onPointerUp={handleSwipeEnd}
          onPointerCancel={() => {
            swipeStart.current = null
          }}
        >
          <SlideStage
            slide={slide}
            width={doc.width}
            height={doc.height}
            zoom={zoom}
            pan={pinned ? { x: 0, y: 0 } : pan}
            bleed={pinned ? 0 : 80}
            allowDrag={!pinned}
            selectedIds={selected}
            showGrid={false}
            onSelect={setSelected}
            onReplaceImage={openGallery}
            onZoomPan={(nextZoom, nextPan) => {
              if (window.innerWidth < 1024) return
              setZoom(nextZoom)
              setPan(nextPan)
            }}
            onChange={(object) => commit(replaceObject(doc, slideIndex, object))}
          />
        </div>
        {pinned ? <p className="px-4 pb-2 text-center text-xs text-muted">{t('Смахните влево или вправо, чтобы сменить слайд', 'Swipe left or right to change the slide')}</p> : null}
        <div className="mx-auto w-full max-w-sm space-y-3 px-4 pb-4">
          <p className="text-xs text-paper">{t('Текст этого слайда. Меняется сразу на картинке.', 'Text on this slide. It changes on the picture as you type.')}</p>
          {slideTexts.map((object, index) => (
            <label key={object.id} className="block text-xs text-paper">
              {roleLabel(object.role)}
              <textarea
                id={`slide-copy-${object.id}`}
                className={`mt-1 h-24 w-full border bg-ink p-2 text-base text-paper ${selected.includes(object.id) ? 'border-acid' : 'border-line'}`}
                aria-label={`${roleLabel(object.role)} ${index + 1}`}
                value={object.text}
                onFocus={() => setSelected([object.id])}
                onChange={(event) => writeSlideText(object.id, object.role, event.target.value)}
              />
            </label>
          ))}
        </div>
        {framed && (
          <div className="mx-auto mt-3 w-full max-w-sm space-y-2 text-xs">
            <p className="text-muted">{t('Кадр фото. Сдвиньте, чтобы лицо осталось в рамке, а лишнее ушло за край. Так же на всех слайдах с этим фото.', 'Photo frame. Slide it so the face stays inside and the rest goes past the edge. The same shift applies on every slide with this photo.')}</p>
            <label className="block">
              {t('Верх — низ', 'Top — bottom')}
              <input
                className="mt-1 block w-full"
                type="range"
                min={0}
                max={1}
                step={0.01}
                aria-label={t('Сдвиг кадра по вертикали', 'Shift the frame vertically')}
                value={framed.focusY ?? 0.5}
                onPointerDown={beginFocus}
                onPointerUp={endFocus}
                onChange={(event) => previewFocus(framed.focusX ?? 0.5, Number(event.target.value))}
              />
            </label>
            <label className="block">
              {t('Лево — право', 'Left — right')}
              <input
                className="mt-1 block w-full"
                type="range"
                min={0}
                max={1}
                step={0.01}
                aria-label={t('Сдвиг кадра по горизонтали', 'Shift the frame horizontally')}
                value={framed.focusX ?? 0.5}
                onPointerDown={beginFocus}
                onPointerUp={endFocus}
                onChange={(event) => previewFocus(Number(event.target.value), framed.focusY ?? 0.5)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button tone="ghost" onClick={() => placeFocus(framed.focusX ?? 0.5, 0)}>{t('Верх', 'Top')}</Button>
              <Button tone="ghost" onClick={() => placeFocus(0.5, 0.5)}>{t('Центр', 'Center')}</Button>
              <Button tone="ghost" onClick={() => placeFocus(framed.focusX ?? 0.5, 1)}>{t('Низ', 'Bottom')}</Button>
            </div>
          </div>
        )}
        <div className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 border-t border-line bg-ink p-2 lg:hidden">
          <Button tone="paper" onClick={saveDocumentPdf}>{t('Скачать PDF', 'Download PDF')}</Button>
          <Button tone="paper" onClick={savePictures}>{t('Скачать слайды', 'Download slides')}</Button>
          {galleryFiles && <Button className="col-span-2" feel="success" onClick={saveToGallery}>{t('Сохранить в галерею', 'Save to gallery')}</Button>}
          <Button tone="ghost" onClick={() => savePack(slideIndex)}>{t('Скачать этот слайд', 'Download this slide')}</Button>
          <Button tone="ghost" onClick={() => exportAs('jpeg', slideIndex)}>{t('Этот слайд JPG', 'This slide JPG')}</Button>
          <Button tone="ghost" className="col-span-2" onClick={openReel}>{t('Сделать рилс', 'Make a Reel')}</Button>
        </div>
      </section>
      <aside className="min-w-0 border-l border-line p-3 text-sm">
        <div className="hidden grid-cols-2 gap-2 lg:grid">
          <Button tone="paper" onClick={saveDocumentPdf}>{t('Скачать PDF', 'Download PDF')}</Button>
          <Button tone="paper" onClick={() => exportAs('zip')}>{t('Скачать слайды', 'Download slides')}</Button>
          <Button tone="ghost" onClick={() => savePack(slideIndex)}>{t('Скачать этот слайд', 'Download this slide')}</Button>
          <Button tone="ghost" onClick={() => exportAs('jpeg', slideIndex)}>{t('Этот слайд JPG', 'This slide JPG')}</Button>
          <Button tone="ghost" className="col-span-2" onClick={openReel}>{t('Сделать рилс', 'Make a Reel')}</Button>
          {galleryFiles && <Button className="col-span-2" feel="success" onClick={saveToGallery}>{t('Сохранить в галерею', 'Save to gallery')}</Button>}
        </div>
        <p className="mt-3 text-xs text-muted">{t('Нажмите на фото на слайде и выберите другое из галереи. Кадр сменится везде, где стоит это фото. Слайд с видео скачивается роликом без звука. JPG остаётся одним кадром.', 'Tap a photo on the slide and pick another from the gallery. The frame changes everywhere that photo is used. A slide with video downloads as a silent clip. JPG stays one frame.')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button tone="ghost" onClick={() => updateSelected({ locked: !selectedObjects[0]?.locked })}>{t('Замок', 'Lock')}</Button>
          <Button tone="ghost" onClick={() => { const result = duplicateObjects(doc, slideIndex, selected); commit(result.doc); setSelected(result.ids) }}>{t('Дубль', 'Duplicate')}</Button>
          <Button tone="ghost" onClick={() => { commit(removeObjects(doc, slideIndex, selected)); setSelected([]) }}>{t('Удалить', 'Delete')}</Button>
          <Button tone="ghost" onClick={() => commit(groupObjects(doc, slideIndex, selected, id()))}>{t('Группа', 'Group')}</Button>
          <Button tone="ghost" onClick={() => commit(alignObjects(doc, slideIndex, selected, 'center'))}>{t('Центр', 'Center')}</Button>
          <Button tone="ghost" onClick={() => commit(alignObjects(doc, slideIndex, selected, 'left'))}>{t('Лево', 'Left')}</Button>
        </div>
        {activeText && (
          <div className="mt-4 space-y-2">
            <textarea
              className="h-28 w-full border border-line bg-ink p-2"
              aria-label={t('Текст объекта', 'Object text')}
              value={activeText.text}
              onFocus={() => setEditing(activeText.id)}
              onChange={(event) => writeSlideText(activeText.id, activeText.role, event.target.value)}
              onBlur={() => setEditing(null)}
            />
            <select
              className="w-full border border-line bg-ink px-2 py-1"
              aria-label={t('Шрифт', 'Font')}
              value={activeText.fontFamily}
              onChange={(event) => updateSelected({ fontFamily: event.target.value })}
            >
              {FONT_LIBRARY.map((font) => (
                <option key={font.family} value={font.family}>{font.label}</option>
              ))}
            </select>
            <label className="block text-xs text-muted">
              {t('Размер', 'Size')}
              <input className="w-full" type="range" min={12} max={180} value={activeText.fontSize} onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })} />
            </label>
            <input aria-label={t('Цвет текста', 'Text color')} type="color" value={toHex(activeText.fill)} onChange={(event) => updateSelected({ fill: event.target.value })} />
          </div>
        )}
        <label className="mt-4 block text-xs text-muted">
          {t('Фон', 'Background')}
          <input
            aria-label={t('Цвет фона', 'Background color')}
            type="color"
            value={toHex(slide.background.fill)}
            onChange={(event) =>
              commit(patchSlide(doc, slideIndex, (current) => ({ ...current, background: { ...current.background, fill: event.target.value } })))
            }
          />
        </label>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button tone={decorAll ? 'ghost' : 'paper'} aria-pressed={!decorAll} onClick={() => setDecorAll(false)}>{t('Этот слайд', 'This slide')}</Button>
          <Button tone={decorAll ? 'paper' : 'ghost'} aria-pressed={decorAll} onClick={() => setDecorAll(true)}>{t('Все слайды', 'All slides')}</Button>
          {EFFECTS.map((effect) => {
            const chosen = active.has(effect.id)
            return (
              <button
                key={effect.id}
                type="button"
                aria-pressed={chosen}
                className={`border-2 px-2 py-2 text-left text-xs transition-none ${chosen ? 'border-acid bg-acid text-ink' : 'border-line text-paper'}`}
                onClick={() => commit(applyEffect(doc, decorAll ? doc.slides.map((item) => item.id) : [slide.id], effect.id, selectedObjects))}
              >
                {t(effect.label, EFFECT_EN[effect.id] ?? effect.label)}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-muted">{t('Декор ложится на выбранные слайды и остаётся в скачанном файле. Повторное нажатие снимает его.', 'Decor lands on the chosen slides and stays in the download. Tap again to remove it.')}</p>
        <p className="mt-2 text-xs text-acid" role="status">
          {active.size ? `${t('Выбрано:', 'Selected:')} ${EFFECTS.filter((effect) => active.has(effect.id)).map((effect) => t(effect.label, EFFECT_EN[effect.id] ?? effect.label)).join(', ')}` : t('Эффект не выбран', 'No effect selected')}
        </p>
        <label className="mt-4 block text-xs text-muted">
          {t('Шаблон', 'Template')}
          <select
            className="mt-1 w-full border border-line bg-ink px-2 py-1"
            value={doc.templateId}
            aria-label={t('Шаблон', 'Template')}
            onChange={(event) => {
              if (!canUseTemplate(event.target.value, entitlements)) {
                toast.error(t('Шаблон PRO недоступен без серверной оплаты.', 'This PRO template needs a server payment check.'))
                return
              }
              commit(materialize({ ...doc, templateId: templateById(event.target.value).id, ...(locale === 'en' ? { kicker: TEMPLATE_EN[event.target.value]?.kicker } : {}) }))
            }}
          >
            {TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.side ? '↑ ' : ''}
                {face(template).name}
                {template.pro ? ' · PRO' : ''}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs leading-snug text-muted">{face(templateById(doc.templateId)).blurb}</span>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(['left', 'right'] as const).map((side) => {
            const active = templateById(doc.templateId).side === side
            const handleSide = () => {
              const current = templateById(doc.templateId)
              const family = current.id.replace(/-(left|right)$/, '')
              const next =
                TEMPLATES.find((item) => item.side === side && item.id === `${family}-${side}`) ??
                TEMPLATES.find((item) => item.side === side && !item.pro)
              if (!next || !canUseTemplate(next.id, entitlements)) {
                toast.error(t('Шаблон PRO недоступен без серверной оплаты.', 'This PRO template needs a server payment check.'))
                return
              }
              commit(materialize({ ...doc, templateId: next.id, ...(locale === 'en' ? { kicker: TEMPLATE_EN[next.id]?.kicker } : {}) }))
            }
            return (
              <Button key={side} tone={active ? 'signal' : 'ghost'} aria-pressed={active} onClick={handleSide}>
                ↑ {side === 'left' ? t('Видео слева', 'Video on the left') : t('Видео справа', 'Video on the right')}
              </Button>
            )
          })}
        </div>
        <p className="mt-1 text-xs text-muted">{t('Вертикальный ролик встаёт у края, текст остаётся с другой стороны.', 'A vertical clip sits on the edge. The text stays on the other side.')}</p>
        <label className="mt-3 block cursor-pointer text-xs text-muted">
          {t('Свой шрифт', 'Your font')}
          <input
            className="sr-only"
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file || !activeText) return
              void (async () => {
                if (file.size > 5_000_000) {
                  toast.error(t('Шрифт больше 5 МБ', 'The font is over 5 MB'))
                  return
                }
                const bytes = new Uint8Array(await file.arrayBuffer())
                if (!isFontKind(sniffBytes(bytes))) {
                  toast.error(t('Нужен TTF, OTF, WOFF или WOFF2', 'Use TTF, OTF, WOFF, or WOFF2'))
                  return
                }
                const cyr = fontHasCyrillic(bytes)
                if (locale === 'ru' && cyr === 'no') {
                  toast.error(t('В шрифте не найдена кириллица', 'Cyrillic was not found in the font'))
                  return
                }
                if (locale === 'ru' && cyr === 'unknown' && !window.confirm(t('Кириллицу не удалось проверить. Подключить шрифт?', 'Cyrillic could not be checked. Use this font?'))) return
                const family = file.name.replace(/\.[^.]+$/, '')
                const face = new FontFace(family, bytes)
                await face.load()
                document.fonts.add(face)
                await putAsset({ id: id(), projectId, kind: 'font', name: family, mime: file.type || 'font/ttf', blob: file })
                updateSelected({ fontFamily: family })
              })().catch(() => toast.error(t('Шрифт не загрузился', 'The font did not load')))
            }}
          />
        </label>
        <label className="mt-4 block text-xs text-muted">
          {t('Качество JPG и PDF', 'JPG and PDF quality')}
          <input type="range" min={0.6} max={0.95} step={0.01} value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
        </label>
        {editing && <p className="mt-2 text-xs text-muted">{t('Текст пишется в объект на холсте.', 'The text is written onto the object on the canvas.')}</p>}
      </aside>
    </div>
  )
}

const toHex = (color: string): string => (color.startsWith('#') && color.length === 7 ? color : '#141311')
