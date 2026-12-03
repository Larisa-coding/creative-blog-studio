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
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import type { CarouselDocument, SceneObject, ShapeObject, StickerName, TextObject } from '@/types/scene'
import { downloadBlob, id, readSaveTarget, safeFileName, shareVideoFile } from '@/utils/helpers'
import { fontHasCyrillic, isFontKind, isImageKind, isVideoKind, sniffBytes } from '@/utils/sniff'
import { FilePick } from '@/components/FilePick'
import { Button } from '@/components/ui'
import { extractPalette } from '@/features/carousel/colors'
import { assertCarouselVideo, videoFrame } from '@/features/carousel/videoClip'

export const CarouselEditorPage = () => {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const [name, setName] = useState('Карусель')
  const [galleryFiles, setGalleryFiles] = useState<File[] | null>(null)
  const [doc, setDoc] = useState<CarouselDocument | null>(null)
  const [past, setPast] = useState<CarouselDocument[]>([])
  const [future, setFuture] = useState<CarouselDocument[]>([])
  const [slideIndex, setSlideIndex] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const galleryPick = useRef<HTMLInputElement>(null)
  const replaceTarget = useRef<string | null>(null)
  const galleryOpened = useRef(0)
  const focusBefore = useRef<CarouselDocument | null>(null)
  const [zoom, setZoom] = useState(0.35)
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const [grid, setGrid] = useState(false)
  const [saved, setSaved] = useState(true)
  const [quality, setQuality] = useState(0.92)
  const [editing, setEditing] = useState<string | null>(null)
  const [picker, setPicker] = useState<'shape' | 'sticker' | null>(null)
  const entitlements = entitlementsFor('free')

  useEffect(() => {
    void getProject(projectId).then((record) => {
      if (!record || record.kind !== 'carousel') return
      setName(record.name)
      const loaded = copyPhotoOntoEverySlide(record.document as CarouselDocument)
      setDoc(loaded)
      if (loaded !== record.document) setSaved(false)
    })
  }, [projectId])

  const commit = useCallback((next: CarouselDocument) => {
    setDoc((current) => {
      if (current) setPast((items) => [...items.slice(-40), current])
      return next
    })
    setFuture([])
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
          const next = future[0]
          if (!next) return
          setPast((items) => [...items, doc])
          setFuture((items) => items.slice(1))
          setDoc(next)
        } else {
          const prev = past[past.length - 1]
          if (!prev) return
          setFuture((items) => [doc, ...items])
          setPast((items) => items.slice(0, -1))
          setDoc(prev)
        }
        setSaved(false)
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
  }, [doc, future, past, selected, slideIndex, commit])

  if (!doc || !slide) return <p className="p-8 text-muted">Загружаем проект…</p>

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
        toast.error('Файл не похож на изображение')
        return
      }
      if (video) {
        try {
          await assertCarouselVideo(file)
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Видео не подошло')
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
      toast(video ? 'Видео в кадре заменено' : 'Фото заменено')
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
        toast.error('Файл не похож на изображение')
        return
      }
      const bitmap = await createImageBitmap(file)
      const assetId = id()
      await putAsset({ id: assetId, projectId, kind: 'image', name: file.name, mime: file.type || 'image/png', blob: file })
      add(createImageObject(doc, assetId))
      const palette = extractPalette(bitmap, bitmap.width, bitmap.height)
      bitmap.close()
      if (palette[0]) toast(`Цвета фото: ${palette.map((swatch) => swatch.hex).join(' ')}`)
    })()
  }

  const addClip = (file: File) => {
    void (async () => {
      const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
      if (!isVideoKind(sniffBytes(bytes)) && !file.type.startsWith('video/')) {
        toast.error('Файл не похож на видео')
        return
      }
      try {
        await assertCarouselVideo(file)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Видео не подошло')
        return
      }
      const assetId = id()
      await putAsset({ id: assetId, projectId, kind: 'video', name: file.name, mime: file.type || 'video/mp4', blob: file })
      add(createImageObject(doc, assetId))
      const frame = await videoFrame(file)
      if (frame) {
        const palette = extractPalette(frame, frame.width, frame.height)
        frame.close()
        if (palette[0]) toast(`Ролик без звука. Цвета кадра: ${palette.map((swatch) => swatch.hex).join(' ')}`)
        else toast('Ролик играет в кадре без звука')
      } else toast('Ролик играет в кадре без звука')
    })()
  }

  const active = new Set(activeEffectIds(slide, selectedObjects))

  const exportAs = (kind: 'png' | 'jpeg' | 'pdf' | 'zip', only?: number) => {
    void exportCarousel(doc, kind, quality, only)
      .then((file) => downloadBlob(file.blob, safeFileName(name, file.extension)))
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Экспорт не удался'))
  }

  const saveDocumentPdf = () => {
    void savePdf(doc, quality, name)
      .then((mode) => {
        if (mode === 'files') toast('PDF сохраняется на телефон')
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        toast.error(error instanceof Error ? error.message : 'Экспорт не удался')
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
          toast('Ролик готов. Нажмите «Сохранить в галерею» и выберите «Сохранить видео».')
          return
        }
        if (saved.mode === 'files') toast(moving ? 'Ролик сохраняется на устройство' : 'Слайды сохраняются картинками по очереди')
        if (saved.mode === 'shared' && moving) toast.success('Если в меню было «Сохранить видео», ролик уже в галерее.')
      })
      .catch((error: unknown) => {
        toast.dismiss('carousel-motion')
        if (error instanceof DOMException && error.name === 'AbortError') return
        toast.error(error instanceof Error ? error.message : 'Экспорт не удался')
      })
  }

  const savePictures = () => savePack()

  const saveToGallery = () => {
    if (!galleryFiles?.length) return
    const moving = galleryFiles.filter((file) => file.type.startsWith('video/'))
    const pack = moving.length ? moving : galleryFiles
    void (async () => {
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: pack })) {
        try {
          await navigator.share({ files: pack, title: name })
          toast.success('Если в меню было «Сохранить видео», ролик уже в галерее.')
          return
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return
        }
      }
      const outcome = await shareVideoFile(pack[0]!, name)
      if (outcome === 'blocked' && readSaveTarget() !== 'gallery') {
        for (const file of pack) downloadBlob(file, file.name)
      }
      if (outcome === 'blocked') toast.error('Меню сохранения не открылось. Нажмите кнопку ещё раз.')
    })()
  }

  const openReel = () => {
    if (!doc) return
    const copies = doc.sourceSlides.map((slide) => slideCopy(slide))
    const hook = copies[0]?.title || name
    const endLine = copies.at(-1)?.title || hook
    const notes = copies.map((copy) => [copy.title, copy.body].filter(Boolean).join('. ')).filter(Boolean).join('\n')
    void createProject({
      name: `${name} · рилс`,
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
    setDoc((current) => (current ? setImageFocus(current, assetId, focusX, focusY) : current))
    setSaved(false)
  }

  const beginFocus = () => {
    focusBefore.current = doc
  }

  const endFocus = () => {
    const origin = focusBefore.current
    focusBefore.current = null
    if (!origin) return
    setPast((items) => [...items.slice(-40), origin])
    setFuture([])
  }

  const placeFocus = (focusX: number, focusY: number) => {
    if (!framed) return
    commit(setImageFocus(doc, framed.assetId, focusX, focusY))
  }

  const roleLabel = (role: TextObject['role']) => {
    if (role === 'title') return 'Заголовок'
    if (role === 'subtitle') return 'Подзаголовок'
    if (role === 'body') return 'Текст'
    if (role === 'kicker') return 'Рубрика'
    if (role === 'page') return 'Номер'
    return 'Надпись'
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
    commit({
      ...patchSlide(doc, slideIndex, (current) => ({
        ...current,
        objects: current.objects.map((object) => (object.id === objectId && object.type === 'text' ? { ...object, text } : object)),
      })),
      sourceSlides,
      sourceRaw: sourceToRaw(sourceSlides),
    })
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
    <div className="grid min-h-[calc(100vh-57px)] lg:grid-cols-[240px_1fr_280px]">
      <aside className="border-r border-line p-3">
        <input
          className="w-full bg-transparent font-display text-lg outline-none"
          value={name}
          aria-label="Название проекта"
          onChange={(event) => {
            setName(event.target.value)
            setSaved(false)
            void renameProject(projectId, event.target.value)
          }}
        />
        <p className="mt-1 font-mono text-[10px] text-muted">{saved ? 'СОХРАНЕНО' : 'СОХРАНЯЕМ'}</p>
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
              const sourceSlides = [...doc.sourceSlides, { id: id(), blocks: [{ id: id(), kind: 'heading' as const, text: 'Новый слайд', emphasis: false }] }]
              commit(materialize({ ...doc, sourceSlides }))
            }}
          >
            Слайд
          </Button>
          <Button
            tone="ghost"
            onClick={() => {
              if (doc.slides.length < 2) return
              const sourceSlides = doc.sourceSlides.filter((_, index) => index !== slideIndex)
              commit(materialize({ ...doc, sourceSlides }))
              setSlideIndex(Math.max(0, slideIndex - 1))
            }}
          >
            Удалить
          </Button>
        </div>
      </aside>
      <section className="relative overflow-auto bg-graphite">
        <div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b border-line bg-ink/90 p-2">
          <Button tone="ghost" onClick={() => add(createText(doc))}>Текст</Button>
          <Button tone="ghost" aria-expanded={picker === 'shape'} onClick={() => setPicker((current) => (current === 'shape' ? null : 'shape'))}>Фигура</Button>
          <Button tone="ghost" aria-expanded={picker === 'sticker'} onClick={() => setPicker((current) => (current === 'sticker' ? null : 'sticker'))}>Стикер</Button>
          <Button tone="ghost" onClick={() => add(createLine(doc))}>Линия</Button>
          <FilePick label="Добавить фото" accept="image/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addPhoto(file) }} />
          {replacePhotoId && (
            <FilePick label="Заменить фото" accept="image/*,video/mp4,video/webm,video/quicktime,video/*" tone="acid" onFiles={(files) => { const file = files[0]; if (file) replacePhoto(file, replacePhotoId) }} />
          )}
          <FilePick label="Добавить видео" accept="video/mp4,video/webm,video/quicktime,video/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addClip(file) }} />
          {picker === 'shape' && (
            <div className="flex w-full flex-wrap gap-1" role="listbox" aria-label="Фигуры">
              <Button tone="paper" onClick={() => addShape('rect')}>Прямоугольник</Button>
              <Button tone="paper" onClick={() => addShape('rect', 48)}>Плашка</Button>
              <Button tone="paper" onClick={() => addShape('ellipse')}>Круг</Button>
              <Button tone="paper" onClick={() => addShape('triangle')}>Треугольник</Button>
              <Button tone="paper" onClick={() => addShape('diamond')}>Ромб</Button>
            </div>
          )}
          {picker === 'sticker' && (
            <div className="flex w-full flex-wrap gap-1" role="listbox" aria-label="Стикеры">
              {STICKER_CHOICES.map((choice) => (
                <Button key={choice.id} tone="paper" onClick={() => addSticker(choice.id)}>{choice.label}</Button>
              ))}
            </div>
          )}
          <Button tone="ghost" onClick={() => setGrid((value) => !value)}>Сетка</Button>
          <Button tone="ghost" onClick={() => setZoom((value) => Math.min(1.5, value + 0.1))}>+</Button>
          <Button tone="ghost" onClick={() => setZoom((value) => Math.max(0.15, value - 0.1))}>−</Button>
        </div>
        <input
          ref={galleryPick}
          className="absolute h-px w-px opacity-0"
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
          aria-label="Заменить фото из галереи"
          tabIndex={-1}
          onChange={handleGallery}
        />
        <div className="p-4" role="application" aria-label="Холст карусели">
          <SlideStage
            slide={slide}
            width={doc.width}
            height={doc.height}
            zoom={zoom}
            pan={pan}
            selectedIds={selected}
            showGrid={grid}
            onSelect={setSelected}
            onReplaceImage={openGallery}
            onZoomPan={(nextZoom, nextPan) => {
              setZoom(nextZoom)
              setPan(nextPan)
            }}
            onChange={(object) => commit(replaceObject(doc, slideIndex, object))}
          />
        </div>
        <div className="mx-auto w-full max-w-sm space-y-3 px-4 pb-4">
          <p className="text-xs text-paper">Текст этого слайда. Меняется сразу на картинке.</p>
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
            <p className="text-muted">Кадр фото. Сдвиньте, чтобы лицо осталось в рамке, а лишнее ушло за край. Так же на всех слайдах с этим фото.</p>
            <label className="block">
              Верх — низ
              <input
                className="mt-1 block w-full"
                type="range"
                min={0}
                max={1}
                step={0.01}
                aria-label="Сдвиг кадра по вертикали"
                value={framed.focusY ?? 0.5}
                onPointerDown={beginFocus}
                onPointerUp={endFocus}
                onChange={(event) => previewFocus(framed.focusX ?? 0.5, Number(event.target.value))}
              />
            </label>
            <label className="block">
              Лево — право
              <input
                className="mt-1 block w-full"
                type="range"
                min={0}
                max={1}
                step={0.01}
                aria-label="Сдвиг кадра по горизонтали"
                value={framed.focusX ?? 0.5}
                onPointerDown={beginFocus}
                onPointerUp={endFocus}
                onChange={(event) => previewFocus(Number(event.target.value), framed.focusY ?? 0.5)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button tone="ghost" onClick={() => placeFocus(framed.focusX ?? 0.5, 0)}>Верх</Button>
              <Button tone="ghost" onClick={() => placeFocus(0.5, 0.5)}>Центр</Button>
              <Button tone="ghost" onClick={() => placeFocus(framed.focusX ?? 0.5, 1)}>Низ</Button>
            </div>
          </div>
        )}
        <div className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 border-t border-line bg-ink p-2 lg:hidden">
          <Button tone="paper" onClick={saveDocumentPdf}>Скачать PDF</Button>
          <Button tone="paper" onClick={savePictures}>Скачать слайды</Button>
          {galleryFiles && <Button className="col-span-2" onClick={saveToGallery}>Сохранить в галерею</Button>}
          <Button tone="ghost" onClick={() => savePack(slideIndex)}>Скачать этот слайд</Button>
          <Button tone="ghost" onClick={() => exportAs('jpeg', slideIndex)}>Этот слайд JPG</Button>
          <Button tone="ghost" className="col-span-2" onClick={openReel}>Сделать рилс</Button>
          <FilePick label="Добавить фото" accept="image/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addPhoto(file) }} />
          {replacePhotoId && (
            <FilePick className="col-span-2" label="Заменить фото" accept="image/*,video/mp4,video/webm,video/quicktime,video/*" tone="acid" onFiles={(files) => { const file = files[0]; if (file) replacePhoto(file, replacePhotoId) }} />
          )}
          <FilePick label="Добавить видео" accept="video/mp4,video/webm,video/quicktime,video/*" tone="ghost" onFiles={(files) => { const file = files[0]; if (file) addClip(file) }} />
        </div>
      </section>
      <aside className="border-l border-line p-3 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <Button tone="paper" onClick={saveDocumentPdf}>Скачать PDF</Button>
          <div className="hidden lg:block">
            <Button tone="paper" className="w-full" onClick={() => exportAs('zip')}>Скачать слайды</Button>
          </div>
          <div className="lg:hidden">
            <Button tone="paper" className="w-full" onClick={savePictures}>Скачать слайды</Button>
          </div>
          <Button tone="ghost" onClick={() => savePack(slideIndex)}>Скачать этот слайд</Button>
          <Button tone="ghost" onClick={() => exportAs('jpeg', slideIndex)}>Этот слайд JPG</Button>
          <Button tone="ghost" className="col-span-2" onClick={openReel}>Сделать рилс</Button>
          {galleryFiles && <Button className="col-span-2" onClick={saveToGallery}>Сохранить в галерею</Button>}
        </div>
        <p className="mt-3 text-xs text-muted">Нажмите на фото на слайде и выберите другое из галереи. Кадр сменится везде, где стоит это фото. Слайд с видео скачивается роликом без звука. JPG остаётся одним кадром.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button tone="ghost" onClick={() => updateSelected({ locked: !selectedObjects[0]?.locked })}>Замок</Button>
          <Button tone="ghost" onClick={() => { const result = duplicateObjects(doc, slideIndex, selected); commit(result.doc); setSelected(result.ids) }}>Дубль</Button>
          <Button tone="ghost" onClick={() => { commit(removeObjects(doc, slideIndex, selected)); setSelected([]) }}>Удалить</Button>
          <Button tone="ghost" onClick={() => commit(groupObjects(doc, slideIndex, selected, id()))}>Группа</Button>
          <Button tone="ghost" onClick={() => commit(alignObjects(doc, slideIndex, selected, 'center'))}>Центр</Button>
          <Button tone="ghost" onClick={() => commit(alignObjects(doc, slideIndex, selected, 'left'))}>Лево</Button>
        </div>
        {activeText && (
          <div className="mt-4 space-y-2">
            <textarea
              className="h-28 w-full border border-line bg-ink p-2"
              aria-label="Текст объекта"
              value={activeText.text}
              onFocus={() => setEditing(activeText.id)}
              onChange={(event) => writeSlideText(activeText.id, activeText.role, event.target.value)}
              onBlur={() => setEditing(null)}
            />
            <select
              className="w-full border border-line bg-ink px-2 py-1"
              aria-label="Шрифт"
              value={activeText.fontFamily}
              onChange={(event) => updateSelected({ fontFamily: event.target.value })}
            >
              {FONT_LIBRARY.map((font) => (
                <option key={font.family} value={font.family}>{font.label}</option>
              ))}
            </select>
            <label className="block text-xs text-muted">
              Размер
              <input className="w-full" type="range" min={12} max={180} value={activeText.fontSize} onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })} />
            </label>
            <input aria-label="Цвет текста" type="color" value={toHex(activeText.fill)} onChange={(event) => updateSelected({ fill: event.target.value })} />
          </div>
        )}
        <label className="mt-4 block text-xs text-muted">
          Фон
          <input
            aria-label="Цвет фона"
            type="color"
            value={toHex(slide.background.fill)}
            onChange={(event) =>
              commit(patchSlide(doc, slideIndex, (current) => ({ ...current, background: { ...current.background, fill: event.target.value } })))
            }
          />
        </label>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {EFFECTS.map((effect) => {
            const chosen = active.has(effect.id)
            return (
              <button
                key={effect.id}
                type="button"
                aria-pressed={chosen}
                className={`border-2 px-2 py-2 text-left text-xs transition-none ${chosen ? 'border-acid bg-acid text-ink' : 'border-line text-paper'}`}
                onClick={() => commit(applyEffect(doc, slide.id, effect.id, selectedObjects))}
              >
                {effect.label}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-acid" role="status">
          {active.size ? `Выбрано: ${EFFECTS.filter((effect) => active.has(effect.id)).map((effect) => effect.label).join(', ')}` : 'Эффект не выбран'}
        </p>
        <label className="mt-4 block text-xs text-muted">
          Шаблон
          <select
            className="mt-1 w-full border border-line bg-ink px-2 py-1"
            value={doc.templateId}
            aria-label="Шаблон"
            onChange={(event) => {
              if (!canUseTemplate(event.target.value, entitlements)) {
                toast.error('Шаблон PRO недоступен без серверной оплаты.')
                return
              }
              commit(materialize({ ...doc, templateId: templateById(event.target.value).id }))
            }}
          >
            {TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
                {template.pro ? ' · PRO' : ''}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs leading-snug text-muted">{templateById(doc.templateId).blurb}</span>
        </label>
        <label className="mt-3 block cursor-pointer text-xs text-muted">
          Свой шрифт
          <input
            className="sr-only"
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file || !activeText) return
              void (async () => {
                if (file.size > 5_000_000) {
                  toast.error('Шрифт больше 5 МБ')
                  return
                }
                const bytes = new Uint8Array(await file.arrayBuffer())
                if (!isFontKind(sniffBytes(bytes))) {
                  toast.error('Нужен TTF, OTF, WOFF или WOFF2')
                  return
                }
                const cyr = fontHasCyrillic(bytes)
                if (cyr === 'no') {
                  toast.error('В шрифте не найдена кириллица')
                  return
                }
                if (cyr === 'unknown' && !window.confirm('Кириллицу не удалось проверить. Подключить шрифт?')) return
                const family = file.name.replace(/\.[^.]+$/, '')
                const face = new FontFace(family, bytes)
                await face.load()
                document.fonts.add(face)
                await putAsset({ id: id(), projectId, kind: 'font', name: family, mime: file.type || 'font/ttf', blob: file })
                updateSelected({ fontFamily: family })
              })().catch(() => toast.error('Шрифт не загрузился'))
            }}
          />
        </label>
        <label className="mt-4 block text-xs text-muted">
          Качество JPG и PDF
          <input type="range" min={0.6} max={0.95} step={0.01} value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
        </label>
        {editing && <p className="mt-2 text-xs text-muted">Текст пишется в объект на холсте.</p>}
      </aside>
    </div>
  )
}

const toHex = (color: string): string => (color.startsWith('#') && color.length === 7 ? color : '#141311')
