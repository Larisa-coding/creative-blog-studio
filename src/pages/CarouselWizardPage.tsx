import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { toast } from 'sonner'
import { TEMPLATES, templateById } from '@/features/carousel/catalog'
import { buildDocument } from '@/features/carousel/buildDocument'
import { extractPalette, type Swatch } from '@/features/carousel/colors'
import { FORMATS } from '@/features/carousel/formats'
import { draftCarousels, type DraftSource } from '@/features/carousel/draftText'
import { proposeCarousels, type CarouselProposal } from '@/features/carousel/variants'
import { exportCarousel, savePdf, saveSlidePictures } from '@/features/carousel/exportSlides'
import { SlideStage } from '@/features/carousel/SlideStage'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import { createProject, putAsset } from '@/database/projects'
import { FilePick } from '@/components/FilePick'
import { Button, FieldLabel, TextArea, TextInput } from '@/components/ui'
import { assertCarouselVideo, videoFrame } from '@/features/carousel/videoClip'
import { isImageKind, isVideoKind, sniffBytes } from '@/utils/sniff'
import { downloadBlob, id, safeFileName } from '@/utils/helpers'
import type { CarouselDocument } from '@/types/scene'

type Prepared = { assetId: string; file: File; kind: 'image' | 'video' }

const modes = [
  ['text', 'Из темы'],
  ['image', 'Из фото'],
  ['images', 'Из нескольких'],
  ['blank', 'Пустой'],
  ['template', 'Свой текст'],
] as const

export const CarouselWizardPage = () => {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<(typeof modes)[number][0]>('text')
  const [topic, setTopic] = useState('')
  const [keywords, setKeywords] = useState('')
  const [raw, setRaw] = useState('')
  const [formatId, setFormatId] = useState(FORMATS[0]!.id)
  const [files, setFiles] = useState<File[]>([])
  const [prepared, setPrepared] = useState<Prepared[]>([])
  const [swatches, setSwatches] = useState<Swatch[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<string[] | null>(null)
  const [draftSource, setDraftSource] = useState<DraftSource | null>(null)
  const [packs, setPacks] = useState<Record<string, File[]>>({})
  const shareReady = async (files: File[], title: string) => {
    const moving = files.filter((file) => file.type.startsWith('video/'))
    const pack = moving.length ? moving : files
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: pack })) {
      try {
        await navigator.share({ files: pack, title })
        toast.success('Если в меню было «Сохранить видео», ролик уже в галерее.')
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    toast.error('Меню сохранения не открылось. Нажмите кнопку ещё раз.')
  }
  const entitlements = entitlementsFor('free')
  const dropzone = useDropzone({
    accept: { 'image/*': [], 'video/mp4': [], 'video/webm': [], 'video/quicktime': [] },
    maxFiles: mode === 'image' ? 1 : 12,
    noClick: true,
    noKeyboard: true,
    onDrop: (accepted) => setFiles(mode === 'image' ? accepted.slice(0, 1) : accepted.slice(0, 12)),
  })

  const requestedTemplate = TEMPLATES.some((item) => item.id === params.get('template')) ? params.get('template') ?? '' : ''

  useEffect(() => {
    return () => {
      for (const url of Object.values(urls)) URL.revokeObjectURL(url)
    }
  }, [urls])

  const format = FORMATS.find((item) => item.id === formatId) ?? FORMATS[0]!
  const size = { width: format.width, height: format.height }
  const width = Math.min(2160, Math.max(320, size.width))
  const height = Math.min(2160, Math.max(320, size.height))
  const wantsPhoto = mode === 'image' || mode === 'images'

  const proposals = useMemo(() => {
    if (step !== 2 || mode === 'blank') return []
    return proposeCarousels({
      topic,
      keywords,
      ownText: mode === 'template' ? raw : '',
      formatId,
      width,
      height,
      imageAssetIds: prepared.map((item) => item.assetId),
      swatches,
      allow: (templateId) => canUseTemplate(templateId, entitlements),
      drafts: drafts ?? undefined,
      draftSource,
      templateId: requestedTemplate,
    })
  }, [step, mode, topic, keywords, raw, formatId, width, height, prepared, swatches, entitlements, drafts, draftSource, requestedTemplate])

  const prepare = async () => {
    if (wantsPhoto && !files.length) {
      toast.error('Сначала добавьте фото')
      return
    }
    if (mode !== 'blank' && mode !== 'template' && !topic.trim() && !keywords.trim()) {
      toast.error('Напишите тему или несколько слов')
      return
    }
    if (mode === 'template' && !raw.trim()) {
      toast.error('Вставьте свой текст или вернитесь к режиму «Из темы»')
      return
    }
    setBusy(true)
    try {
      const next: Prepared[] = []
      const nextUrls: Record<string, string> = {}
      let nextSwatches: Swatch[] = []
      for (const [index, file] of files.entries()) {
        const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
        const sniffed = sniffBytes(bytes)
        const video = isVideoKind(sniffed) || file.type.startsWith('video/')
        if (!isImageKind(sniffed) && !video) {
          toast.error(`${file.name} не похож на фото или видео`)
          return
        }
        if (video) {
          try {
            await assertCarouselVideo(file)
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Видео не подошло')
            return
          }
          if (index === 0) {
            const frame = await videoFrame(file)
            if (frame) {
              nextSwatches = extractPalette(frame, frame.width, frame.height)
              frame.close()
            }
          }
        } else {
          const bitmap = await createImageBitmap(file)
          if (index === 0) nextSwatches = extractPalette(bitmap, bitmap.width, bitmap.height)
          bitmap.close()
        }
        const assetId = id()
        next.push({ assetId, file, kind: video ? 'video' : 'image' })
        nextUrls[assetId] = URL.createObjectURL(file)
      }
      setPrepared(next)
      setSwatches(nextSwatches)
      setUrls(nextUrls)
      if (mode === 'template') {
        setDrafts(null)
        setDraftSource(null)
      } else {
        const written = await draftCarousels(topic, keywords)
        setDrafts(written.texts)
        setDraftSource(written.source)
      }
      setStep(2)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось прочитать фото')
    } finally {
      setBusy(false)
    }
  }

  const openBlank = async () => {
    const document = buildDocument({
      formatId,
      width,
      height,
      templateId: TEMPLATES[0]!.id,
      raw: '# Новый слайд\n\nДобавьте текст.',
    })
    const record = await createProject({ name: 'Карусель', kind: 'carousel', document })
    navigate(`/carousel/${record.id}`)
  }

  const openProposal = async (proposal: CarouselProposal) => {
    const record = await createProject({
      name: topic.trim() || 'Карусель',
      kind: 'carousel',
      document: proposal.document,
    })
    for (const item of prepared) {
      await putAsset({
        id: item.assetId,
        projectId: record.id,
        kind: item.kind,
        name: item.file.name,
        mime: item.file.type || (item.kind === 'video' ? 'video/mp4' : 'image/png'),
        blob: item.file,
      })
    }
    navigate(`/carousel/${record.id}`)
  }

  return (
    <div className="px-4 py-8 md:px-8">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">МАСТЕР / 0{step + 1}</p>
      <h1 className="font-display text-4xl">{step === 2 ? 'Готовые варианты' : 'Новая карусель'}</h1>
      {step === 0 && (
        <div className="mt-6 grid gap-3 md:grid-cols-5">
          {modes.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`border px-3 py-6 text-left ${mode === value ? 'border-acid bg-panel' : 'border-line'}`}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {step === 1 && mode !== 'blank' && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            {mode !== 'template' && (
              <>
                <label className="block space-y-1">
                  <FieldLabel>Тема</FieldLabel>
                  <TextInput value={topic} aria-label="Тема" placeholder="Например, утренний кофе" onChange={(event) => setTopic(event.target.value)} />
                </label>
                <label className="block space-y-1">
                  <FieldLabel>Слова</FieldLabel>
                  <TextInput
                    value={keywords}
                    aria-label="Ключевые слова"
                    placeholder="зерно, пауза, чашка"
                    onChange={(event) => setKeywords(event.target.value)}
                  />
                </label>
                <p className="text-xs text-muted">
                  Текст по теме пишет бесплатная модель. На сервер уходят только тема и слова. Фото остаётся на телефоне. Если сеть недоступна, текст соберётся на устройстве.
                </p>
              </>
            )}
            {mode === 'template' && (
              <div>
                <TextArea value={raw} onChange={(event) => setRaw(event.target.value)} rows={14} aria-label="Исходный текст" />
                <p className="mt-2 text-xs text-muted"># заголовок, ## подзаголовок, - список, &gt; цитата, --- разрыв слайда.</p>
              </div>
            )}
          </div>
          {wantsPhoto && (
            <div {...dropzone.getRootProps()} className="border border-dashed border-line p-8">
              <p>Перетащите {mode === 'image' ? 'фото или короткое видео' : 'фото и короткие видео'} или откройте галерею кнопкой. Видео играет в кадре без звука, а скачанный слайд сохраняется роликом, его можно выложить.</p>
              <div className="mt-4">
                <FilePick
                  label={mode === 'image' ? 'Добавить фото или видео' : 'Добавить фото или видео из галереи'}
                  accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
                  multiple={mode === 'images'}
                  onFiles={(picked) => setFiles(mode === 'image' ? picked.slice(0, 1) : picked.slice(0, 12))}
                />
              </div>
              <ul className="mt-3 text-sm text-muted">
                {files.map((file) => (
                  <li key={file.name}>{file.name}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {step === 1 && mode === 'blank' && <p className="mt-6 max-w-lg text-sm text-muted">Пустой холст без текста и фото. Автосборку можно запустить из других режимов.</p>}
      {step === 2 && mode !== 'blank' && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-muted">
            По теме «{topic.trim() || 'ваш материал'}». Четыре карточки — разные шаблоны: меняются макет, цвета и шрифт.
            {requestedTemplate ? ` Первая — «${TEMPLATES.find((item) => item.id === requestedTemplate)?.name}», её вы открыли.` : ''}{' '}
            {mode === 'template' ? 'Ваш текст разложен по этим шаблонам.' : draftSource === 'model' ? 'Текст написала бесплатная модель. Ушли только тема и слова, фото осталось на телефоне.' : 'Сеть модели не ответила, текст собран на устройстве обычными фразами.'}
          </p>
          <div className="flex gap-2 overflow-x-auto">
            {FORMATS.filter((item) => item.id !== 'custom').map((item) => (
              <button
                key={item.id}
                type="button"
                className={`shrink-0 border px-3 py-2 text-left text-sm ${formatId === item.id ? 'border-acid' : 'border-line'}`}
                onClick={() => setFormatId(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {proposals.map((proposal) => (
              <article key={proposal.id} className="border border-line bg-graphite p-3">
                <ProposalPreview document={proposal.document} imageSources={urls} />
                <p className="mt-3 font-display text-lg">{proposal.name}</p>
                <p className="text-xs leading-snug text-paper-dim">{templateById(proposal.templateId).blurb}</p>
                <p className="text-[11px] text-muted">{proposal.note}</p>
                <Button className="mt-3 w-full" onClick={() => void openProposal(proposal).catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Не удалось открыть'))}>
                  Править эту
                </Button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button tone="ghost" onClick={() => void saveProposalPdf(proposal, urls)}>Скачать PDF</Button>
                  <div className="lg:hidden">
                    <Button tone="ghost" className="w-full" onClick={() => void saveProposalPictures(proposal, urls, (ready) => setPacks((current) => ({ ...current, [proposal.id]: ready })))}>
                      Скачать слайды
                    </Button>
                  </div>
                  <div className="hidden lg:block">
                    <Button tone="ghost" className="w-full" onClick={() => void saveProposal(proposal, 'zip', urls)}>
                      Скачать слайды
                    </Button>
                  </div>
                </div>
                {packs[proposal.id] && (
                  <Button className="mt-2 w-full" onClick={() => void shareReady(packs[proposal.id] ?? [], proposal.name)}>Сохранить в галерею</Button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
      <div className="mt-8 flex gap-2">
        {step > 0 && (
          <Button tone="ghost" onClick={() => setStep((value) => value - 1)}>
            Назад
          </Button>
        )}
        {step === 0 && <Button onClick={() => setStep(1)}>Дальше</Button>}
        {step === 1 && mode === 'blank' && (
          <Button onClick={() => void openBlank().catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Не удалось создать'))}>
            Пустой холст
          </Button>
        )}
        {step === 1 && mode !== 'blank' && (
          <Button disabled={busy} onClick={() => void prepare()}>
            {busy ? 'Пишем текст…' : 'Собрать варианты'}
          </Button>
        )}
      </div>
    </div>
  )
}

const saveProposalPdf = async (proposal: CarouselProposal, imageSources: Record<string, string>) => {
  try {
    const mode = await savePdf(proposal.document, 0.9, proposal.name, imageSources)
    if (mode === 'files') toast('PDF сохраняется на телефон')
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    toast.error(error instanceof Error ? error.message : 'Не удалось скачать')
  }
}

const saveProposalPictures = async (
  proposal: CarouselProposal,
  imageSources: Record<string, string>,
  onReady?: (files: File[]) => void,
) => {
  try {
    const saved = await saveSlidePictures(proposal.document, 0.92, proposal.name, imageSources, undefined, (label) => {
      toast.loading(label, { id: 'carousel-motion' })
    })
    toast.dismiss('carousel-motion')
    const moving = saved.files.some((file) => file.type.startsWith('video/'))
    if (saved.mode === 'needs-tap') {
      onReady?.(saved.files)
      toast('Ролик готов. Нажмите «Сохранить в галерею» и выберите «Сохранить видео».')
      return
    }
    if (saved.mode === 'files') toast(moving ? 'Ролик сохраняется на устройство' : 'Слайды сохраняются картинками по очереди')
    if (saved.mode === 'shared' && moving) toast.success('Если в меню было «Сохранить видео», ролик уже в галерее.')
  } catch (error) {
    toast.dismiss('carousel-motion')
    if (error instanceof DOMException && error.name === 'AbortError') return
    toast.error(error instanceof Error ? error.message : 'Не удалось скачать')
  }
}

const saveProposal = async (proposal: CarouselProposal, kind: 'pdf' | 'zip', imageSources: Record<string, string>) => {
  try {
    const file = await exportCarousel(proposal.document, kind, 0.9, undefined, imageSources)
    downloadBlob(file.blob, safeFileName(proposal.name, file.extension))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Не удалось скачать')
  }
}

const ProposalPreview = ({ document, imageSources }: { document: CarouselDocument; imageSources: Record<string, string> }) => {
  const slide = document.slides[0]
  if (!slide) return null
  const title = slide.objects.find((object) => object.type === 'text' && object.role === 'title')
  const body = slide.objects.find((object) => object.type === 'text' && object.role === 'body')
  return (
    <div>
      <div className="slide-preview border border-line" style={{ aspectRatio: `${document.width} / ${document.height}`, ['--slide-w' as string]: `${document.width}px` }}>
        <div className="slide-preview-stage pointer-events-none" style={{ width: document.width, height: document.height }}>
          <SlideStage
            slide={slide}
            width={document.width}
            height={document.height}
            zoom={1}
            pan={{ x: 0, y: 0 }}
            selectedIds={[]}
            mode="export"
            imageSources={imageSources}
          />
        </div>
      </div>
      <div className="mt-3">
        {title && title.type === 'text' && <p className="font-display text-xl leading-tight">{title.text}</p>}
        {body && body.type === 'text' && body.text && <p className="mt-1 text-sm text-paper-dim">{body.text}</p>}
      </div>
    </div>
  )
}
