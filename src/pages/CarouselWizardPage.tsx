import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { toast } from 'sonner'
import { TEMPLATES, templateById } from '@/features/carousel/catalog'
import { extractPalette, type Swatch } from '@/features/carousel/colors'
import { FORMATS } from '@/features/carousel/formats'
import { FORMAT_EN, useTemplateFace } from '@/i18n/catalogEn'
import { currentLocale, tr, useLocale, useTr } from '@/i18n/locale'
import { draftCarousels, type DraftSource } from '@/features/carousel/draftText'
import { proposeCarousels, type CarouselProposal } from '@/features/carousel/variants'
import { exportCarousel, savePdf, saveSlidePictures } from '@/features/carousel/exportSlides'
import { SlideStage } from '@/features/carousel/SlideStage'
import { usePlan } from '@/features/subscription/account'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import { createProject, putAsset } from '@/database/projects'
import { FilePick } from '@/components/FilePick'
import { Button, FieldLabel, TextArea, TextInput } from '@/components/ui'
import { assertCarouselVideo, videoFrame } from '@/features/carousel/videoClip'
import { isImageKind, isVideoKind, sniffBytes } from '@/utils/sniff'
import { haptic } from '@/utils/haptics'
import { downloadBlob, id, safeFileName, shareSlideFiles } from '@/utils/helpers'
import type { CarouselDocument } from '@/types/scene'

type Prepared = { assetId: string; file: File; kind: 'image' | 'video' }

const modes = ['text', 'image', 'images', 'template'] as const

const firstAllowedStyle = (plan: ReturnType<typeof entitlementsFor>['plan']) =>
  TEMPLATES.find((item) => canUseTemplate(item.id, entitlementsFor(plan)))?.id || TEMPLATES[0]!.id

const readStyleFromParams = (raw: string | null, plan: ReturnType<typeof entitlementsFor>['plan']): string => {
  const entitlements = entitlementsFor(plan)
  if (!raw) return firstAllowedStyle(plan)
  if (!TEMPLATES.some((item) => item.id === raw)) return firstAllowedStyle(plan)
  if (!canUseTemplate(raw, entitlements)) return firstAllowedStyle(plan)
  return raw
}

export const CarouselWizardPage = () => {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const templateParam = params.get('template')
  const [step, setStep] = useState(() => (templateParam ? 1 : 0))
  const [mode, setMode] = useState<(typeof modes)[number]>('text')
  const t = useTr()
  const locale = useLocale()
  const face = useTemplateFace()
  const modeLabel = (value: (typeof modes)[number]) => {
    if (value === 'text') return t('Из темы', 'From a topic')
    if (value === 'image') return t('Из фото', 'From a photo')
    if (value === 'images') return t('Из нескольких', 'From several')
    return t('Свой текст', 'Your text')
  }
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
    const moving = files.some((file) => file.type.startsWith('video/'))
    const still = files.some((file) => !file.type.startsWith('video/'))
    const outcome = await shareSlideFiles(files, title)
    if (outcome === 'cancelled') return
    if (outcome === 'shared') {
      toast.success(
        moving && still
          ? tr('Фото и ролики в меню. Для видео выберите «Сохранить видео».', 'Photos and clips are in the menu. For a video, choose “Save Video”.')
          : moving
            ? tr('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.')
            : tr('Слайды в меню сохранения.', 'The slides are in the save menu.'),
      )
      return
    }
    if (outcome === 'split') {
      toast.success(tr('Фото сохраняются на устройство. В меню для роликов выберите «Сохранить видео».', 'The photos are saving to the device. In the menu, choose “Save Video” for the clips.'))
      return
    }
    if (outcome === 'downloaded') {
      toast(tr('Слайды сохраняются на устройство', 'The slides are saving to the device'))
      return
    }
    toast.error(tr('Меню сохранения не открылось. Нажмите кнопку ещё раз.', 'The save menu did not open. Tap the button again.'))
  }
  const plan = usePlan()
  const entitlements = entitlementsFor(plan)
  const dropzone = useDropzone({
    accept: { 'image/*': [], 'video/mp4': [], 'video/webm': [], 'video/quicktime': [] },
    maxFiles: mode === 'image' ? 1 : 12,
    noClick: true,
    noKeyboard: true,
    onDrop: (accepted) => setFiles(mode === 'image' ? accepted.slice(0, 1) : accepted.slice(0, 12)),
  })

  const requestedId = templateParam ?? ''
  const lockedTemplate = TEMPLATES.find((item) => item.id === requestedId && !canUseTemplate(item.id, entitlements)) ?? null
  const [styleId, setStyleId] = useState(() => readStyleFromParams(templateParam, plan))
  const styleRow = useRef<HTMLDivElement>(null)
  const styleChoices = [
    ...TEMPLATES.filter((item) => item.id === styleId && canUseTemplate(item.id, entitlements)),
    ...TEMPLATES.filter((item) => item.id !== styleId && canUseTemplate(item.id, entitlements)),
  ]

  const appliedTemplate = useRef<string | null>(null)
  useEffect(() => {
    setStyleId((current) => {
      if (templateParam && appliedTemplate.current !== templateParam) return readStyleFromParams(templateParam, plan)
      if (canUseTemplate(current, entitlementsFor(plan))) return current
      return firstAllowedStyle(plan)
    })
    if (!templateParam || appliedTemplate.current === templateParam) return
    appliedTemplate.current = templateParam
    setStep((current) => (current === 0 ? 1 : current))
    const locked = TEMPLATES.find((item) => item.id === templateParam && !canUseTemplate(item.id, entitlementsFor(plan)))
    if (locked) {
      toast.error(tr(`«${face(locked).name}» — шаблон PRO. Войдите в настройках с почтой владельца, иначе мастер ставит первый доступный стиль.`, `“${face(locked).name}” is a PRO template. Sign in from Settings with the owner email, otherwise the wizard uses the first available style.`))
    }
  }, [templateParam, plan, face])

  useEffect(() => {
    if (step !== 1 && step !== 2) return
    const row = styleRow.current
    if (!row) return
    const chosen = row.querySelector<HTMLElement>('[aria-selected="true"]')
    chosen?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [styleId, step])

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
  const styleName = face(templateById(styleId)).name

  const proposals = useMemo(() => {
    if (step !== 2) return []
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
      templateId: styleId,
      locale,
    })
  }, [step, mode, topic, keywords, raw, formatId, width, height, prepared, swatches, entitlements, drafts, draftSource, styleId, locale])

  const prepare = async () => {
    if (wantsPhoto && !files.length) {
      toast.error(t('Сначала добавьте фото', 'Add a photo first'))
      return
    }
    if (mode !== 'template' && !topic.trim() && !keywords.trim()) {
      toast.error(t('Напишите тему или несколько слов', 'Write a topic or a few words'))
      return
    }
    if (mode === 'template' && !raw.trim()) {
      toast.error(t('Вставьте свой текст или вернитесь к режиму «Из темы»', 'Paste your text, or go back to “From a topic”'))
      return
    }
    if (!canUseTemplate(styleId, entitlements)) {
      toast.error(t('Выберите бесплатный стиль выше', 'Pick a free style above'))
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
          toast.error(t(`${file.name} не похож на фото или видео`, `${file.name} does not look like a photo or a video`))
          return
        }
        if (video) {
          try {
            await assertCarouselVideo(file)
          } catch (error) {
            toast.error(error instanceof Error ? error.message : t('Видео не подошло', 'The video did not fit'))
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
        const written = await draftCarousels(topic, keywords, currentLocale())
        setDrafts(written.texts)
        setDraftSource(written.source)
      }
      haptic('success')
      setStep(2)
    } catch (error) {
      haptic('error')
      toast.error(error instanceof Error ? error.message : t('Не удалось прочитать фото', 'Could not read the photo'))
    } finally {
      setBusy(false)
    }
  }

  const openProposal = async (proposal: CarouselProposal) => {
    const record = await createProject({
      name: topic.trim() || t('Карусель', 'Carousel'),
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
    haptic('success')
    navigate(`/carousel/${record.id}`)
  }

  return (
    <div className="px-4 py-8 md:px-8">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">{t('МАСТЕР', 'WIZARD')} / 0{step + 1}</p>
      <h1 className="font-display text-4xl">{step === 2 ? t('Готовые варианты', 'Finished options') : t('Новая карусель', 'New carousel')}</h1>
      {step === 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {modes.map((value) => (
            <button
              key={value}
              type="button"
              className={`border px-3 py-6 text-left ${mode === value ? 'border-acid bg-panel' : 'border-line'}`}
              onClick={() => {
                haptic('selection')
                setMode(value)
              }}
            >
              {modeLabel(value)}
            </button>
          ))}
        </div>
      )}
      {(step === 1 || step === 2) && (
        <div className="mt-6">
          <p className="text-xs text-muted">
            {t('Стиль: ', 'Style: ')}
            <span className="text-acid">{styleName}</span>
            {t('. Все варианты будут в нём.', '. Every option will use it.')}
          </p>
          {lockedTemplate && (
            <p className="mt-2 text-xs text-signal" role="status">
              {t(`«${face(lockedTemplate).name}» — шаблон PRO. Войдите в настройках с почтой владельца, иначе мастер ставит первый доступный стиль.`, `“${face(lockedTemplate).name}” is a PRO template. Sign in from Settings with the owner email, otherwise the wizard uses the first available style.`)}
            </p>
          )}
          <div ref={styleRow} className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1" role="listbox" aria-label={t('Стиль карусели', 'Carousel style')}>
            {styleChoices.map((template) => {
              const chosen = styleId === template.id
              return (
                <button
                  key={template.id}
                  type="button"
                  role="option"
                  aria-selected={chosen}
                  className={`min-w-32 shrink-0 border p-2 text-left ${chosen ? 'border-acid ring-1 ring-acid' : 'border-line'}`}
                  style={{ background: template.palette.bg, color: template.palette.ink }}
                  onClick={() => {
                    haptic('selection')
                    setStyleId(template.id)
                  }}
                >
                  <span className="block font-display text-sm leading-tight">{template.side ? '↑ ' : ''}{face(template).name}</span>
                  <span className="mt-1 block text-[11px] leading-snug line-clamp-2 opacity-80">{face(template).blurb}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      {step === 1 && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            {mode !== 'template' && (
              <>
                <label className="block space-y-1">
                  <FieldLabel>{t('Тема', 'Topic')}</FieldLabel>
                  <TextInput value={topic} aria-label={t('Тема', 'Topic')} placeholder={t('Например, утренний кофе', 'For example, morning coffee')} onChange={(event) => setTopic(event.target.value)} />
                </label>
                <label className="block space-y-1">
                  <FieldLabel>{t('Слова', 'Words')}</FieldLabel>
                  <TextInput
                    value={keywords}
                    aria-label={t('Ключевые слова', 'Keywords')}
                    placeholder={t('зерно, пауза, чашка', 'bean, pause, cup')}
                    onChange={(event) => setKeywords(event.target.value)}
                  />
                </label>
                <p className="text-xs text-muted">
                  {t('Текст по теме пишет бесплатная модель. На сервер уходят только тема и слова. Фото остаётся на телефоне. Если сеть недоступна, текст соберётся на устройстве.', 'A free model writes the copy from the topic. Only the topic and the words leave the phone. The photo stays on the device. If the network is down, the text is written on the device.')}
                </p>
              </>
            )}
            {mode === 'template' && (
              <div>
                <TextArea value={raw} onChange={(event) => setRaw(event.target.value)} rows={14} aria-label={t('Исходный текст', 'Source text')} />
                <p className="mt-2 text-xs text-muted">{t('# заголовок, ## подзаголовок, - список, > цитата, --- разрыв слайда.', '# headline, ## subhead, - list, > quote, --- slide break.')}</p>
              </div>
            )}
          </div>
          {wantsPhoto && (
            <div {...dropzone.getRootProps()} className="border border-dashed border-line p-8">
              <p>{t('Перетащите', 'Drop')} {mode === 'image' ? t('фото или короткое видео', 'a photo or a short video') : t('фото и короткие видео', 'photos and short videos')} {t('или откройте галерею кнопкой. Видео играет в кадре без звука, а скачанный слайд сохраняется роликом, его можно выложить.', 'or open the gallery with the button. Video plays in the frame without sound, and a downloaded slide is saved as a clip you can post.')}</p>
              <div className="mt-4">
                <FilePick
                  label={mode === 'image' ? t('Добавить фото или видео', 'Add a photo or video') : t('Добавить фото или видео из галереи', 'Add photos or videos from the gallery')}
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
      {step === 2 && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-muted">
            {t('По теме', 'On the topic')} «{topic.trim() || t('ваш материал', 'your material')}». {t('Стиль', 'Style')} «{styleName}». {mode === 'template' ? t('Ваш текст разложен в этом стиле.', 'Your text is laid out in this style.') : t('Меняется только подача: крючок, шаги или список — макет один и тот же.', 'Only the angle changes: hook, steps, or list — the layout stays the same.')}{' '}
            {draftSource === 'model' ? t('Текст написала бесплатная модель. Ушли только тема и слова, фото осталось на телефоне.', 'A free model wrote the text. Only the topic and the words left the phone. The photo stayed.') : mode === 'template' ? '' : t('Сеть модели не ответила, текст собран на устройстве обычными фразами.', 'The model network did not answer, so the text was written on the device in plain sentences.')}
          </p>
          <div className="flex gap-2 overflow-x-auto">
            {FORMATS.filter((item) => item.id !== 'custom').map((item) => (
              <button
                key={item.id}
                type="button"
                className={`shrink-0 border px-3 py-2 text-left text-sm ${formatId === item.id ? 'border-acid' : 'border-line'}`}
                onClick={() => setFormatId(item.id)}
              >
                {t(item.label, FORMAT_EN[item.id] ?? item.label)}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {proposals.map((proposal) => (
              <article key={proposal.id} className="border border-line bg-graphite p-3">
                <ProposalPreview document={proposal.document} imageSources={urls} />
                <p className="mt-3 font-display text-lg">{proposal.note}</p>
                <p className="text-xs leading-snug text-paper-dim">
                  {templateById(proposal.templateId).side ? '↑ ' : ''}
                  {face(templateById(proposal.templateId)).name}
                  {' · '}
                  {face(templateById(proposal.templateId)).blurb}
                </p>
                <Button className="mt-3 w-full" onClick={() => void openProposal(proposal).catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Не удалось открыть', 'Could not open')))}>
                  {t('Править эту', 'Edit this one')}
                </Button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button tone="ghost" onClick={() => void saveProposalPdf(proposal, urls)}>{t('Скачать PDF', 'Download PDF')}</Button>
                  <div className="lg:hidden">
                    <Button tone="ghost" className="w-full" onClick={() => void saveProposalPictures(proposal, urls, (ready) => setPacks((current) => ({ ...current, [proposal.id]: ready })))}>
                      {t('Скачать слайды', 'Download slides')}
                    </Button>
                  </div>
                  <div className="hidden lg:block">
                    <Button tone="ghost" className="w-full" onClick={() => void saveProposal(proposal, 'zip', urls)}>
                      {t('Скачать слайды', 'Download slides')}
                    </Button>
                  </div>
                </div>
                {packs[proposal.id] && (
                  <Button className="mt-2 w-full" onClick={() => void shareReady(packs[proposal.id] ?? [], proposal.name)}>{t('Сохранить в галерею', 'Save to gallery')}</Button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
      <div className="mt-8 flex gap-2">
        {step > 0 && (
          <Button tone="ghost" onClick={() => setStep((value) => value - 1)}>
            {t('Назад', 'Back')}
          </Button>
        )}
        {step === 0 && <Button onClick={() => setStep(1)}>{t('Дальше', 'Next')}</Button>}
        {step === 1 && (
          <Button disabled={busy} onClick={() => void prepare()}>
            {busy ? t('Пишем текст…', 'Writing the text…') : t('Собрать варианты', 'Build options')}
          </Button>
        )}
      </div>
    </div>
  )
}

const saveProposalPdf = async (proposal: CarouselProposal, imageSources: Record<string, string>) => {
  try {
    const mode = await savePdf(proposal.document, 0.9, proposal.name, imageSources)
    if (mode === 'files') toast(tr('PDF сохраняется на телефон', 'The PDF is saving to the phone'))
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    toast.error(error instanceof Error ? error.message : tr('Не удалось скачать', 'Could not download'))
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
      toast(tr('Ролик собран из кадров. Нажмите «Сохранить в галерею» и выберите «Сохранить видео».', 'The clip is assembled from frames. Tap “Save to gallery” and choose “Save Video”.'))
      return
    }
    if (saved.mode === 'files') toast(moving ? tr('Ролик сохраняется на устройство', 'The clip is saving to the device') : tr('Слайды сохраняются картинками по очереди', 'Slides are saving as pictures, one by one'))
    if (saved.mode === 'shared' && moving) toast.success(tr('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.'))
  } catch (error) {
    toast.dismiss('carousel-motion')
    if (error instanceof DOMException && error.name === 'AbortError') return
    toast.error(error instanceof Error ? error.message : tr('Не удалось скачать', 'Could not download'))
  }
}

const saveProposal = async (proposal: CarouselProposal, kind: 'pdf' | 'zip', imageSources: Record<string, string>) => {
  try {
    const file = await exportCarousel(proposal.document, kind, 0.9, undefined, imageSources)
    downloadBlob(file.blob, safeFileName(proposal.name, file.extension))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : tr('Не удалось скачать', 'Could not download'))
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
