import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { useParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { FilePick } from '@/components/FilePick'
import { toast } from 'sonner'
import { deleteAsset, getAsset, getProject, listAssets, markExported, putAsset, renameProject, saveProject } from '@/database/projects'
import { detectCapabilities, exportSizeFor, type DeviceCapabilities } from '@/engines/media/capabilities'
import { probeMedia, ProbeError } from '@/engines/media/probe'
import { renderReel } from '@/engines/media/renderReel'
import { drawInsert, INSERT_LABELS, insertLabel } from '@/engines/rendering/inserts'
import { GRADE_EN, LOOK_EN, SUBTITLE_EN } from '@/i18n/catalogEn'
import { tr, useLocale, useTr } from '@/i18n/locale'
import { analyzeSpeech } from '@/engines/audio/workerClient'
import { intensityVad } from '@/engines/audio/vad'
import { readMonoAudio } from '@/engines/media/probe'
import { GRADES, previewFilter } from '@/engines/rendering/grades'
import { alignPlainText, buildEditSegments, estimateWords, keptSegments, mapOutputTime, moveSegment, outputDuration, stitchSources } from '@/engines/rendering/plan'
import { SUBTITLE_STYLES, layoutSubtitle } from '@/engines/rendering/subtitles'
import { ASR_MODELS, transcribePcm, type AsrSize } from '@/engines/transcription/transcribe'
import { draftReelCopy } from '@/features/reels/draftReel'
import { normalizeReel } from '@/features/reels/document'
import { applyLook, REEL_LOOKS } from '@/features/reels/looks'
import { ensureFonts } from '@/services/fonts'
import { BASIC_GRADES, canUseGrade, canUseSubtitle, entitlementsFor } from '@/features/subscription/entitlements'
import type { EditSegment, ReelDocument, ReelSource, ThemeId } from '@/types/reel'
import { useJobStore } from '@/stores/jobStore'
import { asVideoFile, downloadBlob, formatBytes, formatClock, id, readSaveTarget, safeFileName, shareVideoFile } from '@/utils/helpers'
import { Button } from '@/components/ui'

const MAX_SOURCE_SECONDS = 6 * 60

const RetouchSlider = ({
  value,
  label,
  onLive,
  onCommit,
}: {
  value: number
  label: string
  onLive: (value: number) => void
  onCommit: (value: number) => void
}) => {
  const [live, setLive] = useState(value)
  const dragging = useRef(false)
  const liveRef = useRef(value)
  liveRef.current = live

  useEffect(() => {
    if (dragging.current) return
    setLive(value)
  }, [value])

  useEffect(() => {
    const commit = () => {
      if (!dragging.current) return
      dragging.current = false
      onCommit(liveRef.current)
    }
    window.addEventListener('pointerup', commit)
    window.addEventListener('pointercancel', commit)
    return () => {
      window.removeEventListener('pointerup', commit)
      window.removeEventListener('pointercancel', commit)
    }
  }, [onCommit])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Number(event.target.value)
    setLive(next)
    onLive(next)
  }

  const handleCommit = (event: PointerEvent<HTMLInputElement> | FocusEvent<HTMLInputElement> | KeyboardEvent<HTMLInputElement>) => {
    dragging.current = false
    onCommit(Number(event.currentTarget.value))
  }

  const handlePointerDown = () => {
    dragging.current = true
  }

  return (
    <label className="block">
      {label} {Math.round(live * 100)}
      <input
        aria-label={label}
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={live}
        onChange={handleChange}
        onPointerDown={handlePointerDown}
        onPointerUp={handleCommit}
        onPointerCancel={handleCommit}
        onBlur={handleCommit}
        onKeyUp={handleCommit}
      />
    </label>
  )
}

export const ReelsEditorPage = () => {
  const { projectId = '' } = useParams()
  const [name, setName] = useState(() => tr('Ролик', 'Reel'))
  const [doc, setDoc] = useState<ReelDocument | null>(null)
  const [caps, setCaps] = useState<DeviceCapabilities | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [outputUrl, setOutputUrl] = useState<string | null>(null)
  const [galleryFile, setGalleryFile] = useState<File | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [paste, setPaste] = useState('')
  const [topic, setTopic] = useState('')
  const [keywords, setKeywords] = useState('')
  const [model, setModel] = useState<AsrSize>('tiny')
  const videoRef = useRef<HTMLVideoElement>(null)
  const previewFrame = useRef<HTMLDivElement>(null)
  const retouchPaint = useRef(0)
  const retouchLive = useRef(0)
  const retouchDragging = useRef(false)
  const job = useJobStore()
  const entitlements = entitlementsFor('free')
  const t = useTr()
  const locale = useLocale()

  const insertCanvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    void ensureFonts(['Unbounded'])
    void detectCapabilities().then(setCaps)
    void getProject(projectId).then(async (record) => {
      if (!record || record.kind !== 'reel') return
      setName(record.name)
      const document = normalizeReel(record.document as ReelDocument)
      setDoc(document)
      setTopic(document.hook)
      setPaste(document.notes)
      const assets = await listAssets(projectId)
      const next: Record<string, string> = {}
      for (const source of document.sources) {
        const asset = assets.find((item) => item.id === source.id)
        if (asset) next[source.id] = URL.createObjectURL(asset.blob)
      }
      setUrls(next)
    })
    return () => {
      setUrls((current) => {
        Object.values(current).forEach((url) => URL.revokeObjectURL(url))
        return {}
      })
    }
  }, [projectId])

  useEffect(() => {
    if (!doc) return
    const timer = window.setTimeout(() => {
      void getProject(projectId).then((record) => {
        if (!record) return
        void saveProject({ ...record, name, document: doc })
      })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [doc, name, projectId])

  const duration = doc ? outputDuration(doc.segments) / doc.speed : 0
  const hit = doc ? mapOutputTime(doc.segments, time) : null

  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const loop = (now: number) => {
      const delta = (now - last) / 1000
      last = now
      setTime((current) => {
        const next = current + delta
        if (next >= duration) {
          setPlaying(false)
          return 0
        }
        return next
      })
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [playing, duration])

  const sourceId = hit?.segment.sourceId ?? ''
  const segmentId = hit?.segment.id ?? ''
  const sourceTime = hit?.sourceTime ?? 0

  useEffect(() => {
    const video = videoRef.current
    if (!video || !sourceId) return
    const url = urls[sourceId]
    if (url && video.dataset.sourceId !== sourceId) {
      video.src = url
      video.dataset.sourceId = sourceId
    }
    video.playbackRate = doc?.speed ?? 1
    const segmentChanged = video.dataset.segmentId !== segmentId
    const drift = Math.abs(video.currentTime - sourceTime)
    if (!playing || segmentChanged || drift > 0.45) {
      if (drift > 0.05) video.currentTime = sourceTime
    }
    video.dataset.segmentId = segmentId
    if (playing) {
      if (video.paused) void video.play().catch(() => setPlaying(false))
      return
    }
    video.pause()
  }, [doc?.speed, playing, segmentId, sourceId, sourceTime, urls])

  const dropzone = useDropzone({
    accept: { 'video/*': ['.mp4', '.mov', '.webm'] },
    maxFiles: 6,
    noClick: true,
    noKeyboard: true,
    onDrop: (files) => {
      void addFiles(files)
    },
  })

  const addFiles = async (files: File[]) => {
    if (!doc) return
    if (doc.sources.length + files.length > 6) {
      toast.error(t('Не больше 6 исходников за раз', 'No more than 6 sources at once'))
      return
    }
    const sources: ReelSource[] = []
    for (const file of files) {
      if (file.size > 1.5 * 1024 * 1024 * 1024) {
        toast.error(t(`${file.name} больше 1.5 ГБ`, `${file.name} is over 1.5 GB`))
        continue
      }
      try {
        const probe = await probeMedia(file)
        if (probe.duration > MAX_SOURCE_SECONDS) {
          toast.error(t(`${file.name} длиннее 6 минут. Обрежьте файл перед загрузкой.`, `${file.name} is longer than 6 minutes. Trim it before upload.`))
          continue
        }
        const sourceId = id()
        await putAsset({ id: sourceId, projectId, kind: 'video', name: file.name, mime: probe.mime, blob: file })
        sources.push({
          id: sourceId,
          name: file.name,
          mime: probe.mime,
          duration: probe.duration,
          width: probe.width,
          height: probe.height,
          videoCodec: probe.videoCodec,
          audioCodec: probe.audioCodec,
          hasAudio: probe.hasAudio,
          canDecodeVideo: probe.canDecodeVideo,
          canDecodeAudio: probe.canDecodeAudio,
          size: file.size,
          trimStart: 0,
          trimEnd: probe.duration,
        })
        setUrls((current) => ({ ...current, [sourceId]: URL.createObjectURL(file) }))
      } catch (error) {
        toast.error(error instanceof ProbeError ? error.message : t('Файл не прочитан', 'The file could not be read'))
      }
    }
    if (sources.length) {
      setGalleryFile(null)
      setDoc({ ...doc, sources: [...doc.sources, ...sources] })
    }
  }

  const update = (recipe: (current: ReelDocument) => ReelDocument) => {
    setGalleryFile(null)
    setDoc((current) => (current ? recipe(current) : current))
  }

  const montage = async (mode: 'plain' | 'creative') => {
    if (!doc) return
    if (job.running) {
      toast.error(t('Уже идёт обработка', 'Something is already processing'))
      return
    }
    const controller = new AbortController()
    job.start(t('Собираем монтажный план', 'Building the edit plan'), () => controller.abort())
    try {
      let segments: EditSegment[] = []
      for (const source of doc.sources) {
        const asset = await getAsset(source.id)
        if (!asset) continue
        if (!source.hasAudio || !source.canDecodeAudio) {
          segments.push({
            id: id(),
            sourceId: source.id,
            start: source.trimStart,
            end: source.trimEnd,
            text: '',
            words: [],
            kind: 'manual',
            status: 'keep',
            insert: null,
            timing: 'energy',
          })
          continue
        }
        const pcm = await readMonoAudio(asset.blob, source.trimStart, source.trimEnd, 16000)
        const speech = await analyzeSpeech(pcm, 16000, intensityVad(doc.intensity))
        const shifted = speech.map((region) => ({
          start: region.start + source.trimStart,
          end: region.end + source.trimStart,
        }))
        segments = segments.concat(
          buildEditSegments({
            sourceId: source.id,
            trimStart: source.trimStart,
            trimEnd: source.trimEnd,
            speech: shifted,
            transcript: source.id === doc.sources[0]?.id ? doc.transcript : null,
            intensity: doc.intensity,
            inserts: mode === 'creative',
          }),
        )
      }
      if (!segments.some((segment) => segment.text.trim()) && doc.notes.trim()) {
        const aligned = alignPlainText(
          segments.map((segment) => ({ start: segment.start, end: segment.end })),
          doc.notes,
        )
        segments = segments.map((segment, index) => {
          const line = aligned[index]
          if (!line?.text) return segment
          return { ...segment, text: line.text, words: line.words, kind: 'speech', timing: 'estimated' }
        })
      }
      update((current) => ({
        ...current,
        segments,
        inserts: mode === 'creative',
        retouch: mode === 'plain' ? Math.max(current.retouch, 0.42) : current.retouch,
      }))
      job.finish()
      toast.success(mode === 'creative' ? t('Креативный план готов', 'The creative plan is ready') : t('Чистый план готов', 'The clean plan is ready'))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') job.finish()
      else job.fail(error instanceof Error ? error.message : t('Монтаж остановился', 'The edit stopped'))
    }
  }

  const recognize = async () => {
    if (!doc) return
    const source = doc.sources[0]
    if (!source) {
      toast.error(t('Сначала добавьте видео со звуком', 'Add a video with sound first'))
      return
    }
    if (!source.hasAudio) {
      toast.error(t('В этом видео нет звуковой дорожки', 'This video has no audio track'))
      return
    }
    if (job.running) {
      toast.error(t('Уже идёт обработка', 'Something is already processing'))
      return
    }
    const voiceModel = ASR_MODELS[model]
    job.start(t(`Качаем модель ${voiceModel.label}, около ${voiceModel.approxMb} МБ`, `Downloading ${voiceModel.label}, about ${voiceModel.approxMb} MB`), () => undefined)
    toast(t(`Качаю модель ${voiceModel.label}. Прогресс виден у кнопки, первый раз это долго.`, `Downloading ${voiceModel.label}. Progress is by the button. The first time takes a while.`))
    try {
      const asset = await getAsset(source.id)
      if (!asset) {
        job.fail(t('Файл видео не найден в проекте', 'The video file was not found in the project'))
        return
      }
      job.setProgress(0.02, t('Читаем звук', 'Reading audio'))
      const pcm = await readMonoAudio(asset.blob, source.trimStart, source.trimEnd, 16000)
      if (!pcm.length) {
        job.fail(t('Звук из видео не прочитался', 'Audio could not be read from the video'))
        return
      }
      const device = caps?.webgpu ? 'webgpu' : 'wasm'
      const transcript = await transcribePcm({
        pcm,
        model,
        device,
        language: 'russian',
        onProgress: (progress) => {
          const ratio = progress.total ? (progress.loaded ?? 0) / progress.total : 0
          job.setProgress(Math.max(0.05, ratio), progress.status || t(`Модель ${voiceModel.label}`, `Model ${voiceModel.label}`))
        },
      })
      const heard = transcript.text.trim()
      setPaste(heard)
      update((current) => {
        const regions = current.segments.length
          ? keptSegments(current.segments).map((segment) => ({ start: segment.start, end: segment.end }))
          : current.sources.map((item) => ({ start: item.trimStart, end: item.trimEnd }))
        const aligned = heard ? alignPlainText(regions, heard) : []
        const segments = aligned.length
          ? current.segments.map((segment) => {
              const line = aligned.find((item) => item.start === segment.start && item.end === segment.end)
              if (!line?.text) return segment
              return { ...segment, text: line.text, words: line.words, kind: 'speech' as const, timing: 'estimated' as const }
            })
          : current.segments
        return { ...current, transcript, notes: heard || current.notes, segments }
      })
      job.finish()
      toast.success(heard ? t('Речь распознана и вписана в текст', 'Speech was recognized and written into the text') : t('Модель отработала, но фраз не нашла', 'The model finished, but found no phrases'))
    } catch (error) {
      job.fail(error instanceof Error ? error.message : t('Распознавание не удалось', 'Recognition failed'))
    }
  }

  const writeCopy = async () => {
    if (!doc || job.running) return
    job.start(t('Пишем текст ролика', 'Writing the reel text'), () => undefined)
    try {
      const written = await draftReelCopy(topic, keywords, locale)
      update((current) => {
        const kept = keptSegments(current.segments)
        const segments = current.segments.map((segment) => {
          const index = kept.findIndex((item) => item.id === segment.id)
          const line = written.lines[index]
          if (!line) return segment
          return { ...segment, text: line, words: estimateWords(line, segment.start, segment.end), timing: 'estimated' as const }
        })
        return { ...current, hook: written.hook, endLine: written.endLine, notes: written.lines.join('\n'), segments }
      })
      setPaste(written.lines.join('\n'))
      job.finish()
      toast(written.source === 'model' ? t('Текст ролика написала модель', 'The model wrote the reel text') : t('Сеть модели не ответила, текст собран на устройстве', 'The model network did not answer, so the text was written on the device'))
    } catch (error) {
      job.fail(error instanceof Error ? error.message : t('Текст не собрался', 'The text did not come together'))
    }
  }

  const exportVideo = async () => {
    if (!doc || job.running) return
    if (!keptSegments(doc.segments).length) {
      toast.error(t('Сначала соберите монтажный план', 'Build the edit plan first'))
      return
    }
    const controller = new AbortController()
    setGalleryFile(null)
    job.start(t('Готовим экспорт', 'Preparing the export'), () => controller.abort())
    try {
      const mode = caps?.mode ?? 'compatibility'
      const size = exportSizeFor(doc.aspect, mode)
      await ensureFonts([SUBTITLE_STYLES.find((style) => style.id === doc.subtitleStyle)?.font ?? 'Manrope', 'Unbounded'])
      const sources = []
      for (const source of doc.sources) {
        const asset = await getAsset(source.id)
        if (asset) sources.push({ id: source.id, file: asset.blob })
      }
      let music: Parameters<typeof renderReel>[0]['music'] = null
      if (doc.music) {
        const asset = await getAsset(doc.music.assetId)
        if (asset) {
          const context = new AudioContext()
          const decoded = await context.decodeAudioData(await asset.blob.arrayBuffer())
          await context.close()
          music = {
            buffer: decoded,
            volume: doc.music.volume,
            fadeIn: doc.music.fadeIn,
            fadeOut: doc.music.fadeOut,
            offset: doc.music.offset,
            duck: doc.music.duck,
          }
        }
      }
      const result = await renderReel({
        sources,
        segments: doc.segments,
        width: size.width,
        height: size.height,
        fps: mode === 'compatibility' ? 24 : doc.fps,
        grade: doc.grade,
        subtitleStyle: doc.subtitleStyle,
        subtitlePosition: doc.subtitlePosition,
        maxLines: doc.maxLines,
        speed: doc.speed,
        voice: doc.voice,
        music,
        hook: doc.hook,
        endLine: doc.endLine,
        retouch: doc.retouch,
        subtitles: doc.subtitles !== false,
        watermark: entitlements.watermarkVideo,
        quality: mode === 'performance' ? 'high' : 'medium',
        signal: controller.signal,
        onProgress: (progress, label) => job.setProgress(progress, label),
      })
      if (outputUrl) URL.revokeObjectURL(outputUrl)
      const url = URL.createObjectURL(result.blob)
      setOutputUrl(url)
      const file = asVideoFile(result.blob, safeFileName(name, result.extension))
      setGalleryFile(file)
      if (readSaveTarget() === 'file') {
        downloadBlob(file, file.name)
        toast(t('Видео сохраняется на устройство', 'The video is saving to the device'))
      } else if (file.type === 'video/webm') {
        toast.error(t('Телефон собрал WebM. Галерея принимает MP4, ссылкой файл не открываю.', 'The phone made a WebM. The gallery accepts MP4, so I will not open it as a link.'))
      } else {
        const outcome = await shareVideoFile(file, name)
        if (outcome === 'blocked') {
          toast(t('Ролик готов. Нажмите «Сохранить в галерею» ещё раз и выберите «Сохранить видео».', 'The clip is ready. Tap “Save to gallery” again and choose “Save Video”.'))
        }
        if (outcome === 'shared') toast.success(t('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.'))
      }
      await putAsset({
        id: id(),
        projectId,
        kind: 'export',
        name: `${name}.${result.extension}`,
        mime: result.mime,
        blob: result.blob,
      }).catch(() => toast(t('Файл скачан. В хранилище он не поместился.', 'The file downloaded. It did not fit in storage.')))
      await markExported(projectId)
      job.finish()
      toast.success(t(`Файл ${result.extension.toUpperCase()}, кодек ${result.videoCodec}${result.audioCodec ? ` / ${result.audioCodec}` : ' без звука'}`, `File ${result.extension.toUpperCase()}, codec ${result.videoCodec}${result.audioCodec ? ` / ${result.audioCodec}` : ', no audio'}`))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') job.finish()
      else job.fail(error instanceof Error ? error.message : t('Экспорт остановился', 'Export stopped'))
    }
  }

  const handleSaveVideo = async () => {
    if (galleryFile && readSaveTarget() === 'gallery' && galleryFile.type !== 'video/webm') {
      const outcome = await shareVideoFile(galleryFile, name)
      if (outcome === 'shared') toast.success(t('Если в меню было «Сохранить видео», ролик уже в галерее.', 'If the menu said “Save Video”, the clip is already in your gallery.'))
      if (outcome === 'blocked') toast.error(t('Меню сохранения не открылось. Нажмите кнопку ещё раз.', 'The save menu did not open. Tap the button again.'))
      return
    }
    await exportVideo()
  }

  const insertTheme =
    hit?.segment.insert &&
    hit.local >= hit.segment.insert.offset &&
    hit.local <= hit.segment.insert.offset + hit.segment.insert.duration
      ? hit.segment.insert.theme
      : null

  useEffect(() => {
    const canvas = insertCanvas.current
    if (!canvas || !insertTheme) return
    const context = canvas.getContext('2d')
    if (!context) return
    if (canvas.width !== 360 || canvas.height !== 640) {
      canvas.width = 360
      canvas.height = 640
    }
    drawInsert(context, insertTheme, canvas.width, canvas.height, time)
  }, [insertTheme, time, locale])

  const lines = useMemo(() => {
    if (!hit) return []
    return layoutSubtitle({
      words: hit.segment.words.map((word) => ({
        text: word.text,
        start: hit.outputStart + (word.start - hit.segment.start) / (doc?.speed ?? 1),
        end: hit.outputStart + (word.end - hit.segment.start) / (doc?.speed ?? 1),
      })),
      time,
      width: 1080,
      height: 1920,
      style: SUBTITLE_STYLES.find((style) => style.id === doc?.subtitleStyle) ?? SUBTITLE_STYLES[0]!,
      position: doc?.subtitlePosition ?? 'bottom',
      maxLines: doc?.maxLines ?? 2,
    })
  }, [hit, time, doc])

  if (!doc) return <p className="p-8 text-muted">{t('Загружаем ролик…', 'Loading the reel…')}</p>
  if (!retouchDragging.current) retouchLive.current = doc.retouch

  return (
    <div className="grid min-w-0 max-w-full touch-manipulation gap-4 overflow-x-clip overscroll-x-none px-4 py-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,300px)]">
      <section className="min-w-0">
        <input className="w-full bg-transparent font-display text-2xl outline-none" aria-label={t('Название ролика', 'Reel name')} value={name} onChange={(event) => { setName(event.target.value); void renameProject(projectId, event.target.value) }} />
        <p className="mt-2 text-xs text-muted">
          {caps ? `${caps.mode} · WebCodecs ${caps.webcodecs ? t('да', 'yes') : t('нет', 'no')} · WebGPU ${caps.webgpu ? t('да', 'yes') : t('нет', 'no')} · Worker ${caps.workers ? t('да', 'yes') : t('нет', 'no')}` : t('Проверяем устройство…', 'Checking the device…')}
        </p>
        <div {...dropzone.getRootProps()} className="mt-4 border border-dashed border-line p-4">
          <p>{t('Добавьте несколько роликов. «Склеить ролики» ставит их друг за другом, сверху вниз.', 'Add a few clips. “Stitch clips” puts them one after another, top to bottom.')}</p>
          <div className="mt-3">
            <FilePick label={t('Добавить видео', 'Add a video')} accept="video/mp4,video/quicktime,video/webm,video/*" multiple onFiles={(files) => void addFiles(files)} />
          </div>
        </div>
        <ul className="mt-4 space-y-3">
          {doc.sources.map((source, index) => (
            <li key={source.id} className="border border-line p-2 text-xs">
              <video src={urls[source.id]} className="mb-2 h-20 w-full bg-black object-cover" muted />
              <p>{source.name}</p>
              <p className="break-words text-muted">{formatClock(source.duration)} · {source.width}×{source.height} · {source.videoCodec} · {formatBytes(source.size)} · {t('звук', 'audio')} {source.hasAudio ? source.audioCodec : t('нет', 'none')}</p>
              <div className="mt-1 flex gap-2">
                <button type="button" onClick={() => update((current) => {
                  const next = current.sources.slice()
                  const target = index - 1
                  if (!next[index] || !next[target]) return current
                  const [item] = next.splice(index, 1)
                  next.splice(target, 0, item!)
                  return { ...current, sources: next }
                })}>{t('Выше', 'Up')}</button>
                <button type="button" onClick={() => update((current) => {
                  const next = current.sources.slice()
                  const target = index + 1
                  if (!next[index] || !next[target]) return current
                  const [item] = next.splice(index, 1)
                  next.splice(target, 0, item!)
                  return { ...current, sources: next }
                })}>{t('Ниже', 'Down')}</button>
              </div>
              <label className="mt-1 block">
                {t('Начало', 'Start')}
                <input type="range" min={0} max={source.duration} step={0.1} value={source.trimStart} onChange={(event) => update((current) => ({ ...current, sources: current.sources.map((item) => item.id === source.id ? { ...item, trimStart: Number(event.target.value) } : item) }))} />
              </label>
              <button type="button" className="text-signal" onClick={() => { URL.revokeObjectURL(urls[source.id] ?? ''); void deleteAsset(source.id); update((current) => ({ ...current, sources: current.sources.filter((item) => item.id !== source.id), segments: current.segments.filter((segment) => segment.sourceId !== source.id) })) }}>{t('Удалить', 'Delete')}</button>
            </li>
          ))}
        </ul>
      </section>
      <section className="min-w-0">
        <div ref={previewFrame} className={`mx-auto w-full overflow-hidden bg-black ${doc.aspect === '16:9' ? 'aspect-video max-w-3xl' : doc.aspect === '1:1' ? 'aspect-square max-w-md' : 'aspect-[9/16] max-w-sm'}`} style={{ filter: previewFilter(doc.grade, retouchLive.current) }}>
          <div className="relative h-full">
            <video ref={videoRef} className="h-full w-full object-cover" playsInline />
            {insertTheme && <canvas ref={insertCanvas} className="absolute inset-0 h-full w-full" aria-hidden />}
            <div className={`pointer-events-none absolute inset-x-0 bottom-[12%] px-4 text-center ${doc.subtitles === false ? 'hidden' : ''}`}>
              {lines.map((line, index) => (
                <p key={index} className="text-lg font-bold" style={{ fontFamily: (SUBTITLE_STYLES.find((style) => style.id === doc.subtitleStyle)?.font ?? 'Manrope') }}>
                  {line.words.map((word) => {
                    const style = SUBTITLE_STYLES.find((item) => item.id === doc.subtitleStyle) ?? SUBTITLE_STYLES[0]!
                    return (
                      <span key={`${word.text}-${word.x}`} style={{ color: word.active ? style.activeColor : style.color || '#f3eee6', opacity: word.opacity, background: style.background || 'transparent' }}>
                        {word.text}{' '}
                      </span>
                    )
                  })}
                </p>
              ))}
            </div>
            {doc.hook && time < 1.7 && (
              <p className="pointer-events-none absolute inset-x-4 top-[8%] bg-ink/80 px-3 py-2 text-center font-display text-lg text-paper">{doc.hook}</p>
            )}
            {doc.endLine && duration > 0 && duration - time < 2 && (
              <p className="pointer-events-none absolute inset-x-4 bottom-[22%] bg-ink/80 px-3 py-2 text-center font-display text-lg text-paper">{doc.endLine}</p>
            )}
            {hit?.segment.insert && hit.local >= hit.segment.insert.offset && hit.local <= hit.segment.insert.offset + hit.segment.insert.duration && (
              <p className="pointer-events-none absolute left-3 top-3 bg-acid px-2 py-1 font-mono text-[10px] text-ink">{t('Врезка', 'Insert')} · {insertLabel(hit.segment.insert.theme)}</p>
            )}
            {entitlements.watermarkVideo && <p className="absolute bottom-3 left-3 text-[10px] tracking-widest text-paper">CREATIVE STUDIO</p>}
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Button className="shrink-0" onClick={() => setPlaying((value) => !value)}>{playing ? t('Пауза', 'Pause') : t('Превью', 'Preview')}</Button>
            <span className="font-mono text-xs tabular-nums">{formatClock(time)} / {formatClock(duration)}</span>
          </div>
          <input aria-label={t('Позиция', 'Position')} type="range" min={0} max={Math.max(duration, 0.1)} step={0.01} value={Math.min(time, duration)} onChange={(event) => setTime(Number(event.target.value))} className="block w-full" />
        </div>
        <div className="mt-4 flex min-w-0 touch-pan-x gap-1 overflow-x-auto">
          {keptSegments(doc.segments).map((segment) => (
            <button
              key={segment.id}
              type="button"
              className="min-w-16 border border-line px-2 py-3 text-left text-[10px]"
              onClick={() => {
                let cursor = 0
                for (const item of keptSegments(doc.segments)) {
                  if (item.id === segment.id) {
                    setTime(cursor)
                    return
                  }
                  cursor += (item.end - item.start) / doc.speed
                }
              }}
            >
              {formatClock(segment.end - segment.start)}
            </button>
          ))}
        </div>
        {outputUrl && (
          <video className="mt-4 w-full" src={outputUrl} controls controlsList="nodownload" playsInline />
        )}
      </section>
      <aside className="min-w-0 space-y-3 text-sm">
        <label className="block">{t('Тема ролика', 'Reel topic')}
          <input className="mt-1 w-full border border-line bg-ink px-2 py-1" aria-label={t('Тема ролика', 'Reel topic')} value={topic} onChange={(event) => setTopic(event.target.value)} />
        </label>
        <label className="block">{t('Слова', 'Words')}
          <input className="mt-1 w-full border border-line bg-ink px-2 py-1" aria-label={t('Слова ролика', 'Reel words')} value={keywords} onChange={(event) => setKeywords(event.target.value)} />
        </label>
        <Button tone="ghost" onClick={() => void writeCopy()}>{t('Написать текст', 'Write the text')}</Button>
        <div className="grid grid-cols-2 gap-2">
          {REEL_LOOKS.map((look) => (
            <button
              key={look.id}
              type="button"
              aria-pressed={doc.look === look.id}
              className={`border px-2 py-2 text-left text-xs ${doc.look === look.id ? 'border-acid bg-acid text-ink' : 'border-line bg-transparent text-paper'}`}
              onClick={() => update((current) => applyLook(current, look.id))}
            >
              <span className="block font-semibold">{locale === 'en' ? (LOOK_EN[look.id]?.name ?? look.name) : look.name}</span>
              <span className="mt-1 block">{locale === 'en' ? (LOOK_EN[look.id]?.note ?? look.note) : look.note}</span>
            </button>
          ))}
        </div>
        <label className="block">{t('Формат', 'Format')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.aspect} aria-label={t('Формат', 'Format')} onChange={(event) => update((current) => ({ ...current, aspect: event.target.value as ReelDocument['aspect'] }))}>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
        <label className="block">{t('Интенсивность', 'Intensity')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.intensity} aria-label={t('Интенсивность', 'Intensity')} onChange={(event) => update((current) => ({ ...current, intensity: event.target.value as ReelDocument['intensity'] }))}>
            <option value="gentle">Gentle</option>
            <option value="dynamic">Dynamic</option>
            <option value="fast">Fast</option>
          </select>
        </label>
        <label className="block">{t('Скорость', 'Speed')} {doc.speed.toFixed(2)}
          <input type="range" min={0.85} max={1.25} step={0.01} value={doc.speed} onChange={(event) => update((current) => ({ ...current, speed: Number(event.target.value) }))} />
        </label>
        <label className="block">{t('Цвет', 'Color')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.grade} aria-label={t('Цветокор', 'Color grade')} onChange={(event) => {
            if (!canUseGrade(event.target.value, entitlements) && !(BASIC_GRADES as readonly string[]).includes(event.target.value)) {
              toast.error(t('Этот стиль цвета отмечен как PRO.', 'This color style is marked PRO.'))
              return
            }
            update((current) => ({ ...current, grade: event.target.value as ReelDocument['grade'] }))
          }}>
            {GRADES.map((grade) => <option key={grade.id} value={grade.id}>{t(grade.label, GRADE_EN[grade.id] ?? grade.label)}{grade.pro ? ' · PRO' : ''}</option>)}
          </select>
        </label>
        <label className="block">{t('Субтитры', 'Subtitles')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.subtitleStyle} aria-label={t('Стиль субтитров', 'Subtitle style')} onChange={(event) => {
            if (!canUseSubtitle(event.target.value, entitlements)) {
              toast.error(t('Стиль PRO недоступен без оплаты.', 'This PRO style needs payment.'))
              return
            }
            update((current) => ({ ...current, subtitleStyle: event.target.value }))
          }}>
            {SUBTITLE_STYLES.map((style) => <option key={style.id} value={style.id}>{t(style.name, SUBTITLE_EN[style.id] ?? style.name)}{style.pro ? ' · PRO' : ''}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={doc.inserts} onChange={(event) => update((current) => ({ ...current, inserts: event.target.checked }))} /> {t('Врезки по смыслу', 'Inserts by meaning')}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={doc.voice.denoise} onChange={(event) => update((current) => ({ ...current, voice: { ...current.voice, denoise: event.target.checked } }))} /> {t('Снижение стационарного шума', 'Reduce steady noise')}</label>
        <div className="flex gap-2">
          <select aria-label={t('Модель распознавания', 'Recognition model')} className="border border-line bg-ink px-2" value={model} onChange={(event) => setModel(event.target.value as AsrSize)}>
            <option value="tiny">Tiny ~{ASR_MODELS.tiny.approxMb} {t('МБ', 'MB')}</option>
            <option value="base">Base ~{ASR_MODELS.base.approxMb} {t('МБ', 'MB')}</option>
          </select>
          <Button tone="ghost" onClick={() => void recognize()}>{t('Распознать речь', 'Recognize speech')}</Button>
        </div>
        {job.running && <p className="text-xs text-acid" role="status">{job.label}</p>}
        <textarea className="h-20 w-full border border-line bg-ink p-2 text-paper placeholder:text-muted" aria-label={t('Текст вручную', 'Text by hand')} placeholder={t('Или вставьте текст. Таймкоды будут приблизительными.', 'Or paste text. The timings will be approximate.')} value={paste} onChange={(event) => setPaste(event.target.value)} />
        <Button tone="ghost" onClick={() => {
          const regions = doc.segments.length ? keptSegments(doc.segments) : doc.sources.map((source) => ({ start: source.trimStart, end: source.trimEnd, sourceId: source.id }))
          const aligned = alignPlainText(regions, paste)
          if (!aligned.length) {
            toast.error(paste.trim() ? t('Сначала добавьте видео', 'Add a video first') : t('Вставьте текст или нажмите «Распознать речь»', 'Paste text or tap “Recognize speech”'))
            return
          }
          update((current) => ({
            ...current,
            notes: paste,
            transcript: {
              model: null,
              language: 'ru',
              text: paste,
              timing: 'estimated',
              segments: aligned.map((item) => ({ id: id(), start: item.start, end: item.end, text: item.text, words: item.words, timing: 'estimated' as const })),
            },
            segments: current.segments.map((segment) => {
              const line = aligned.find((item) => item.start === segment.start && item.end === segment.end)
              if (!line?.text) return segment
              return { ...segment, text: line.text, words: line.words, timing: 'estimated' as const }
            }),
          }))
          toast(t('Текст разложен приблизительно, это не распознавание.', 'The text is laid out approximately. This is not recognition.'))
        }}>{t('Применить текст', 'Apply text')}</Button>
        <RetouchSlider
          value={doc.retouch}
          label={t('Ретушь', 'Retouch')}
          onLive={(value) => {
            retouchDragging.current = true
            retouchLive.current = value
            const node = previewFrame.current
            if (!node) return
            cancelAnimationFrame(retouchPaint.current)
            const grade = doc.grade
            retouchPaint.current = requestAnimationFrame(() => {
              node.style.filter = previewFilter(grade, value)
            })
          }}
          onCommit={(value) => {
            cancelAnimationFrame(retouchPaint.current)
            retouchLive.current = value
            retouchDragging.current = false
            update((current) => (current.retouch === value ? current : { ...current, retouch: value }))
          }}
        />
        <Button tone="ghost" onClick={() => {
          if (doc.sources.length < 2) {
            toast.error(t('Добавьте хотя бы два видео', 'Add at least two videos'))
            return
          }
          const segments = stitchSources(doc.sources)
          update((current) => ({ ...current, segments }))
          toast(t(`Склеено роликов: ${segments.length}. Порядок — сверху вниз.`, `Clips stitched: ${segments.length}. Order is top to bottom.`))
        }}>{t('Склеить ролики', 'Stitch clips')}</Button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={doc.subtitles !== false} onChange={(event) => update((current) => ({ ...current, subtitles: event.target.checked }))} />
          {t('Субтитры', 'Subtitles')}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => void montage('plain')}>{t('Красиво просто', 'Clean look')}</Button>
          <Button tone="paper" onClick={() => void montage('creative')}>{t('Креативно', 'Creative')}</Button>
        </div>
        <p className="text-xs text-muted">{t('Просто убирает паузы, ретуширует и ставит субтитры, если они включены. Креативно добавляет врезки по смыслу.', 'Clean cuts the pauses, retouches, and adds subtitles when they are on. Creative also drops in inserts that match the words.')}</p>
        <Button tone={readSaveTarget() === 'gallery' ? 'signal' : 'paper'} onClick={() => void handleSaveVideo()}>
          {readSaveTarget() === 'gallery' ? t('Сохранить в галерею', 'Save to gallery') : t('Скачать видео', 'Download video')}
        </Button>
        {readSaveTarget() === 'gallery' && (
          <p className="text-xs text-muted">{t('Меню телефона: выберите «Сохранить видео». Ролик ляжет в галерею, не ссылкой.', 'On the phone menu, choose “Save Video”. The clip goes into the gallery, not as a link.')}</p>
        )}
        <ul className="max-h-64 space-y-2 overflow-auto">
          {doc.segments.map((segment, index) => (
            <li key={segment.id} className="border border-line p-2 text-xs">
              <p>{formatClock(segment.start)}–{formatClock(segment.end)} · {segment.timing === 'word' ? t('слова точные', 'words are exact') : segment.timing === 'estimated' ? t('слова приблизительные', 'words are approximate') : t('по энергии', 'by energy')}</p>
              <textarea className="mt-1 w-full border border-line bg-ink p-1 text-paper" value={segment.text} aria-label={t(`Текст фрагмента ${index + 1}`, `Segment text ${index + 1}`)} onChange={(event) => update((current) => ({ ...current, segments: current.segments.map((item) => item.id === segment.id ? { ...item, text: event.target.value, timing: 'estimated' } : item) }))} />
              <label className="mt-1 block">
                {t('Врезка', 'Insert')}
                <select
                  className="mt-1 w-full border border-line bg-ink px-1"
                  aria-label={t(`Врезка фрагмента ${index + 1}`, `Segment insert ${index + 1}`)}
                  value={segment.insert?.theme ?? ''}
                  onChange={(event) => {
                    const theme = event.target.value as ThemeId | ''
                    update((current) => ({
                      ...current,
                      segments: current.segments.map((item) => {
                        if (item.id !== segment.id) return item
                        if (!theme) return { ...item, insert: null }
                        const length = Math.max(0.4, item.end - item.start)
                        return { ...item, insert: { offset: Math.min(0.6, length * 0.25), duration: Math.min(1.15, length * 0.45), theme } }
                      }),
                    }))
                  }}
                >
                  <option value="">{t('Без врезки', 'No insert')}</option>
                  {Object.keys(INSERT_LABELS).map((theme) => (
                    <option key={theme} value={theme}>{insertLabel(theme as ThemeId)}</option>
                  ))}
                </select>
              </label>
              <div className="mt-1 flex gap-2">
                <button type="button" onClick={() => update((current) => ({ ...current, segments: moveSegment(current.segments, index, -1) }))}>{t('Выше', 'Up')}</button>
                <button type="button" onClick={() => update((current) => ({ ...current, segments: moveSegment(current.segments, index, 1) }))}>{t('Ниже', 'Down')}</button>
                <button type="button" onClick={() => update((current) => ({ ...current, segments: current.segments.map((item) => item.id === segment.id ? { ...item, status: item.status === 'keep' ? 'cut' : 'keep' } : item) }))}>{segment.status === 'keep' ? t('Убрать', 'Cut') : t('Вернуть', 'Restore')}</button>
              </div>
            </li>
          ))}
        </ul>
        <div className="text-xs text-muted">
          <p>{t('Своя музыка. Права на трек остаются на вас.', 'Your own music. The rights to the track stay with you.')}</p>
          <div className="mt-2">
            <FilePick label={t('Добавить музыку', 'Add music')} accept="audio/*" tone="ghost" onFiles={(files) => {
            const file = files[0]
            if (!file) return
            void (async () => {
              const context = new AudioContext()
              try {
                await context.decodeAudioData(await file.arrayBuffer())
              } catch {
                toast.error(t('Аудио не декодируется', 'The audio cannot be decoded'))
                await context.close()
                return
              }
              await context.close()
              const assetId = id()
              await putAsset({ id: assetId, projectId, kind: 'audio', name: file.name, mime: file.type || 'audio/mpeg', blob: file })
              update((current) => ({ ...current, music: { assetId, volume: 0.18, fadeIn: 0.4, fadeOut: 0.8, offset: 0, duck: true } }))
            })()
          }} />
          </div>
        </div>
      </aside>
    </div>
  )
}
