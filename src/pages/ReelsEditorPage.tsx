import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { FilePick } from '@/components/FilePick'
import { toast } from 'sonner'
import { deleteAsset, getAsset, getProject, listAssets, markExported, putAsset, renameProject, saveProject } from '@/database/projects'
import { detectCapabilities, exportSizeFor, type DeviceCapabilities } from '@/engines/media/capabilities'
import { probeMedia, ProbeError } from '@/engines/media/probe'
import { renderReel } from '@/engines/media/renderReel'
import { SUBTITLE_EN } from '@/i18n/catalogEn'
import { tr, useTr } from '@/i18n/locale'
import { analyzeSpeech } from '@/engines/audio/workerClient'
import { intensityVad } from '@/engines/audio/vad'
import { readMonoAudio } from '@/engines/media/probe'
import { alignPlainText, buildEditSegments, estimateWords, keptSegments, mapOutputTime, moveSegment, outputDuration, stitchSources } from '@/engines/rendering/plan'
import { SUBTITLE_STYLES, layoutSubtitle } from '@/engines/rendering/subtitles'
import { ASR_MODELS, transcribePcm, type AsrSize } from '@/engines/transcription/transcribe'
import { normalizeReel } from '@/features/reels/document'
import { ensureFonts } from '@/services/fonts'
import { usePlan } from '@/features/subscription/account'
import { canUseSubtitle, entitlementsFor } from '@/features/subscription/entitlements'
import type { EditSegment, ReelDocument, ReelSource } from '@/types/reel'
import { useJobStore } from '@/stores/jobStore'
import { haptic } from '@/utils/haptics'
import { asVideoFile, downloadBlob, formatBytes, formatClock, id, readSaveTarget, safeFileName, shareVideoFile } from '@/utils/helpers'
import { Button } from '@/components/ui'

const MAX_SOURCE_SECONDS = 6 * 60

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
  const [model, setModel] = useState<AsrSize>('tiny')
  const videoRef = useRef<HTMLVideoElement>(null)
  const job = useJobStore()
  const entitlements = entitlementsFor(usePlan())
  const t = useTr()
  const phoneGallery = readSaveTarget() === 'gallery'

  useEffect(() => {
    void ensureFonts(['Unbounded', 'Manrope'])
    void detectCapabilities().then(setCaps)
    void getProject(projectId).then(async (record) => {
      if (!record || record.kind !== 'reel') return
      setName(record.name)
      const document = normalizeReel(record.document as ReelDocument)
      setDoc(document)
      setPaste(document.notes || document.transcript?.text || '')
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
        const nextId = id()
        await putAsset({ id: nextId, projectId, kind: 'video', name: file.name, mime: probe.mime, blob: file })
        sources.push({
          id: nextId,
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
        setUrls((current) => ({ ...current, [nextId]: URL.createObjectURL(file) }))
      } catch (error) {
        toast.error(error instanceof ProbeError ? error.message : t('Файл не прочитан', 'The file could not be read'))
      }
    }
    if (sources.length) {
      haptic('success')
      setGalleryFile(null)
      setDoc({ ...doc, sources: [...doc.sources, ...sources] })
    }
  }

  const update = (recipe: (current: ReelDocument) => ReelDocument) => {
    setGalleryFile(null)
    setDoc((current) => (current ? recipe(current) : current))
  }

  const cutPauses = async () => {
    if (!doc) return
    if (job.running) {
      toast.error(t('Уже идёт обработка', 'Something is already processing'))
      return
    }
    const controller = new AbortController()
    job.start(t('Собираем рилс', 'Building the reel'), () => controller.abort())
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
            inserts: false,
          }),
        )
      }
      if (!segments.some((segment) => segment.text.trim()) && (doc.notes.trim() || paste.trim())) {
        const text = doc.notes.trim() || paste.trim()
        const aligned = alignPlainText(
          segments.map((segment) => ({ start: segment.start, end: segment.end })),
          text,
        )
        segments = segments.map((segment, index) => {
          const line = aligned[index]
          if (!line?.text) return { ...segment, insert: null }
          return { ...segment, text: line.text, words: line.words, kind: 'speech', timing: 'estimated', insert: null }
        })
      } else {
        segments = segments.map((segment) => ({ ...segment, insert: null }))
      }
      update((current) => ({
        ...current,
        segments,
        inserts: false,
        speed: Math.min(1.12, Math.max(current.speed, 1.05)),
      }))
      job.finish()
      haptic('success')
      toast.success(t('Готово: тишина вырезана, клипы идут подряд.', 'Done: silence is cut, the clips run back to back.'))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') job.finish()
      else {
        haptic('error')
        job.fail(error instanceof Error ? error.message : t('Монтаж остановился', 'The edit stopped'))
      }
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
    toast(t(`Первый раз модель скачается (~${voiceModel.approxMb} МБ), потом речь разложится по словам.`, `The first time the model downloads (~${voiceModel.approxMb} MB), then speech is split into words.`))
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
        return { ...current, transcript, notes: heard || current.notes, segments, subtitles: true }
      })
      job.finish()
      haptic(heard ? 'success' : 'medium')
      toast.success(heard ? t('Речь распознана — можно поправить текст ниже', 'Speech recognized — you can fix the text below') : t('Модель отработала, но фраз не нашла', 'The model finished, but found no phrases'))
    } catch (error) {
      haptic('error')
      job.fail(error instanceof Error ? error.message : t('Распознавание не удалось', 'Recognition failed'))
    }
  }

  const applyPaste = () => {
    if (!doc) return
    const regions = doc.segments.length
      ? keptSegments(doc.segments)
      : doc.sources.map((source) => ({ start: source.trimStart, end: source.trimEnd, sourceId: source.id }))
    const aligned = alignPlainText(regions, paste)
    if (!aligned.length) {
      toast.error(paste.trim() ? t('Сначала добавьте видео', 'Add a video first') : t('Вставьте текст или нажмите «Распознать речь»', 'Paste text or tap “Recognize speech”'))
      return
    }
    update((current) => ({
      ...current,
      notes: paste,
      subtitles: true,
      transcript: {
        model: null,
        language: 'ru',
        text: paste,
        timing: 'estimated',
        segments: aligned.map((item) => ({
          id: id(),
          start: item.start,
          end: item.end,
          text: item.text,
          words: item.words,
          timing: 'estimated' as const,
        })),
      },
      segments: current.segments.map((segment) => {
        const line = aligned.find((item) => item.start === segment.start && item.end === segment.end)
        if (!line?.text) return segment
        return { ...segment, text: line.text, words: line.words, timing: 'estimated' as const }
      }),
    }))
    toast(t('Текст разложен по фрагментам. Тайминги приблизительные.', 'Text is laid out across the clips. Timings are approximate.'))
  }

  const assembleVideo = async () => {
    if (!doc || job.running) return
    if (!keptSegments(doc.segments).length) {
      toast.error(t('Сначала уберите паузы или склейте ролики', 'Cut the pauses or stitch the clips first'))
      return
    }
    const controller = new AbortController()
    setGalleryFile(null)
    job.start(t('Собираем видео', 'Assembling the video'), () => controller.abort())
    try {
      const mode = caps?.mode ?? 'compatibility'
      const size = exportSizeFor(doc.aspect, mode)
      const style = SUBTITLE_STYLES.find((item) => item.id === doc.subtitleStyle) ?? SUBTITLE_STYLES[0]!
      await ensureFonts([style.font, 'Unbounded', 'Manrope'])
      const sources = []
      for (const source of doc.sources) {
        const asset = await getAsset(source.id)
        if (asset) sources.push({ id: source.id, file: asset.blob })
      }
      const withWords = doc.segments.map((segment) => {
        if (segment.words.length || !segment.text.trim()) return { ...segment, insert: null }
        return {
          ...segment,
          insert: null,
          words: estimateWords(segment.text, segment.start, segment.end),
          timing: 'estimated' as const,
        }
      })
      const result = await renderReel({
        sources,
        segments: withWords,
        width: size.width,
        height: size.height,
        fps: mode === 'compatibility' ? 24 : doc.fps,
        grade: 'off',
        subtitleStyle: doc.subtitleStyle,
        subtitlePosition: doc.subtitlePosition,
        maxLines: doc.maxLines,
        speed: doc.speed,
        voice: { ...doc.voice, denoise: false },
        music: null,
        hook: '',
        endLine: '',
        retouch: 0,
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
      await putAsset({
        id: id(),
        projectId,
        kind: 'export',
        name: `${name}.${result.extension}`,
        mime: result.mime,
        blob: result.blob,
      }).catch(() => toast(t('Файл собран. В хранилище он не поместился.', 'The file is ready. It did not fit in storage.')))
      await markExported(projectId)
      job.finish()
      if (!phoneGallery) {
        downloadBlob(file, file.name)
        haptic('success')
        toast.success(t('Видео собрано и сохраняется на устройство', 'The video is assembled and saving to the device'))
        return
      }
      if (file.type === 'video/webm') {
        haptic('error')
        toast.error(t('Собран WebM. Галерея обычно ждёт MP4 — сохраните файл вручную из превью ниже.', 'Got WebM. Galleries usually want MP4 — save the file from the preview below.'))
        return
      }
      haptic('success')
      toast.success(t('Видео собрано. Теперь нажмите «Сохранить в галерею».', 'Video assembled. Now tap “Save to gallery”.'))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') job.finish()
      else {
        haptic('error')
        job.fail(error instanceof Error ? error.message : t('Сборка остановилась', 'Assembly stopped'))
      }
    }
  }

  const saveToGallery = async () => {
    if (!galleryFile) {
      toast(t('Сначала соберите видео', 'Assemble the video first'))
      return
    }
    if (galleryFile.type === 'video/webm') {
      downloadBlob(galleryFile, galleryFile.name)
      toast(t('WebM скачивается файлом — галерея его может не принять', 'WebM downloads as a file — the gallery may not accept it'))
      return
    }
    const outcome = await shareVideoFile(galleryFile, name)
    if (outcome === 'shared') {
      haptic('success')
      toast.success(t('В меню выберите «Сохранить видео» — и рилс будет в галерее.', 'In the menu choose “Save Video” — and the reel lands in your gallery.'))
    }
    if (outcome === 'cancelled') return
    if (outcome === 'blocked') {
      haptic('error')
      toast.error(t('Меню не открылось. Нажмите «Сохранить в галерею» ещё раз.', 'The menu did not open. Tap “Save to gallery” again.'))
    }
  }

  const lines = useMemo(() => {
    if (!hit || doc?.subtitles === false) return []
    const words = hit.segment.words.length
      ? hit.segment.words
      : estimateWords(hit.segment.text, hit.segment.start, hit.segment.end)
    if (!words.length) return []
    return layoutSubtitle({
      words: words.map((word) => ({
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

  const style = SUBTITLE_STYLES.find((item) => item.id === doc.subtitleStyle) ?? SUBTITLE_STYLES[0]!

  return (
    <div className="grid min-w-0 max-w-full touch-manipulation gap-4 overflow-x-clip overscroll-x-none px-4 py-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,300px)]">
      <section className="min-w-0">
        <input className="w-full bg-transparent font-display text-2xl outline-none" aria-label={t('Название ролика', 'Reel name')} value={name} onChange={(event) => { setName(event.target.value); void renameProject(projectId, event.target.value) }} />
        <p className="mt-2 text-xs text-muted">
          {caps ? `${caps.mode} · WebCodecs ${caps.webcodecs ? t('да', 'yes') : t('нет', 'no')} · WebGPU ${caps.webgpu ? t('да', 'yes') : t('нет', 'no')}` : t('Проверяем устройство…', 'Checking the device…')}
        </p>
        <div {...dropzone.getRootProps()} className="mt-4 border border-dashed border-line p-4">
          <p>{t('Закинь клипы — склеим в один рилс сверху вниз.', 'Drop clips — we stitch them into one reel, top to bottom.')}</p>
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
        <div className={`mx-auto w-full overflow-hidden bg-black ${doc.aspect === '16:9' ? 'aspect-video max-w-3xl' : doc.aspect === '1:1' ? 'aspect-square max-w-md' : 'aspect-[9/16] max-w-sm'}`}>
          <div className="relative h-full">
            <video ref={videoRef} className="h-full w-full object-cover" playsInline />
            <div className={`pointer-events-none absolute inset-x-0 bottom-[12%] px-4 text-center ${doc.subtitles === false ? 'hidden' : ''}`}>
              {lines.map((line, index) => (
                <p key={index} className="text-lg font-bold" style={{ fontFamily: style.font }}>
                  {line.words.map((word) => (
                    <span
                      key={`${word.text}-${word.x}`}
                      style={{
                        color: word.active ? style.activeColor : style.color || '#f3eee6',
                        opacity: word.opacity,
                        background: style.background || 'transparent',
                        transform: word.scale !== 1 ? `scale(${word.scale})` : undefined,
                        display: 'inline-block',
                      }}
                    >
                      {word.text}{' '}
                    </span>
                  ))}
                </p>
              ))}
            </div>
            {entitlements.watermarkVideo && <p className="absolute bottom-3 left-3 text-[10px] tracking-widest text-paper">CREATIVE STUDIO</p>}
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Button className="shrink-0" feel="light" onClick={() => setPlaying((value) => !value)}>{playing ? t('Пауза', 'Pause') : t('Превью', 'Preview')}</Button>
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
                haptic('selection')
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
        <p className="text-xs text-muted">{t('Создай свой рилс: склей клипы, вырежи тишину, добавь субтитры слово за словом.', 'Make your reel: stitch clips, cut the silence, add word-by-word captions.')}</p>
        <label className="block">{t('Формат', 'Format')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.aspect} aria-label={t('Формат', 'Format')} onChange={(event) => update((current) => ({ ...current, aspect: event.target.value as ReelDocument['aspect'] }))}>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
        <label className="block">{t('Как коротко резать тишину', 'How tight to cut silence')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.intensity} aria-label={t('Как коротко резать тишину', 'How tight to cut silence')} onChange={(event) => update((current) => ({ ...current, intensity: event.target.value as ReelDocument['intensity'] }))}>
            <option value="gentle">{t('Мягко', 'Gentle')}</option>
            <option value="dynamic">{t('Обычно', 'Usual')}</option>
            <option value="fast">{t('Короче', 'Shorter')}</option>
          </select>
        </label>
        <label className="block">{t('Чуть быстрее', 'A little faster')} {doc.speed.toFixed(2)}
          <input aria-label={t('Чуть быстрее', 'A little faster')} type="range" min={1} max={1.12} step={0.01} value={Math.min(1.12, Math.max(1, doc.speed))} onChange={(event) => update((current) => ({ ...current, speed: Number(event.target.value) }))} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={doc.subtitles !== false} onChange={(event) => update((current) => ({ ...current, subtitles: event.target.checked }))} />
          {t('Субтитры', 'Subtitles')}
        </label>
        <label className="block">{t('Стиль субтитров', 'Subtitle style')}
          <select
            className="mt-1 w-full border border-line bg-ink px-2 py-1"
            value={doc.subtitleStyle}
            aria-label={t('Стиль субтитров', 'Subtitle style')}
            onChange={(event) => {
              if (!canUseSubtitle(event.target.value, entitlements)) {
                toast.error(t('Этот стиль в PRO', 'This style is PRO'))
                return
              }
              haptic('selection')
              update((current) => ({ ...current, subtitleStyle: event.target.value, subtitles: true }))
            }}
          >
            {SUBTITLE_STYLES.filter((item) => canUseSubtitle(item.id, entitlements) || item.pro).map((item) => (
              <option key={item.id} value={item.id}>
                {t(item.name, SUBTITLE_EN[item.id] ?? item.name)}
                {item.pro && !canUseSubtitle(item.id, entitlements) ? ' · PRO' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <select aria-label={t('Модель распознавания', 'Recognition model')} className="border border-line bg-ink px-2" value={model} onChange={(event) => setModel(event.target.value as AsrSize)}>
            <option value="tiny">Tiny ~{ASR_MODELS.tiny.approxMb} {t('МБ', 'MB')}</option>
            <option value="base">Base ~{ASR_MODELS.base.approxMb} {t('МБ', 'MB')}</option>
          </select>
          <Button tone="ghost" onClick={() => void recognize()}>{t('Распознать речь', 'Recognize speech')}</Button>
        </div>
        <textarea
          className="h-24 w-full border border-line bg-ink p-2 text-paper placeholder:text-muted"
          aria-label={t('Текст субтитров', 'Subtitle text')}
          placeholder={t('Или вставь текст вручную — разложим по словам.', 'Or paste text by hand — we will split it into words.')}
          value={paste}
          onChange={(event) => setPaste(event.target.value)}
        />
        <Button tone="ghost" onClick={applyPaste}>{t('Применить текст', 'Apply text')}</Button>
        <Button tone="ghost" onClick={() => {
          if (doc.sources.length < 2) {
            toast.error(t('Добавьте хотя бы два видео', 'Add at least two videos'))
            return
          }
          const segments = stitchSources(doc.sources)
          update((current) => ({ ...current, segments, inserts: false }))
          toast(t(`Склеено: ${segments.length}. Дальше можно убрать тишину и добавить субтитры.`, `Stitched: ${segments.length}. Next you can cut silence and add captions.`))
        }}>{t('Склеить ролики', 'Stitch clips')}</Button>
        <Button feel="medium" onClick={() => void cutPauses()}>{t('Убрать тишину', 'Cut silence')}</Button>
        {job.running && <p className="text-xs text-acid" role="status">{job.label}</p>}
        <Button tone="paper" feel="medium" onClick={() => void assembleVideo()}>{t('Собрать видео', 'Assemble video')}</Button>
        {phoneGallery && galleryFile && galleryFile.type !== 'video/webm' && (
          <Button tone="signal" feel="success" onClick={() => void saveToGallery()}>{t('Сохранить в галерею', 'Save to gallery')}</Button>
        )}
        {phoneGallery && (
          <p className="text-xs text-muted">{t('Сначала «Собрать видео» (кадры склеиваются на телефоне), потом «Сохранить в галерею» → «Сохранить видео».', 'First “Assemble video” (frames stitch on the phone), then “Save to gallery” → “Save Video”.')}</p>
        )}
        <ul className="max-h-72 space-y-2 overflow-auto">
          {doc.segments.map((segment, index) => (
            <li key={segment.id} className="border border-line p-2 text-xs">
              <p>
                {formatClock(segment.start)}–{formatClock(segment.end)} ·{' '}
                {segment.timing === 'word'
                  ? t('слова точные', 'words are exact')
                  : segment.timing === 'estimated'
                    ? t('слова приблизительные', 'words are approximate')
                    : t('по энергии речи', 'by speech energy')}
              </p>
              <textarea
                className="mt-1 w-full border border-line bg-ink p-1 text-paper"
                value={segment.text}
                aria-label={t(`Текст фрагмента ${index + 1}`, `Segment text ${index + 1}`)}
                placeholder={t('Текст субтитра…', 'Caption text…')}
                onChange={(event) => {
                  const text = event.target.value
                  update((current) => ({
                    ...current,
                    subtitles: true,
                    segments: current.segments.map((item) => {
                      if (item.id !== segment.id) return item
                      return {
                        ...item,
                        text,
                        words: estimateWords(text, item.start, item.end),
                        timing: 'estimated' as const,
                        kind: text.trim() ? 'speech' as const : item.kind,
                      }
                    }),
                  }))
                }}
              />
              <div className="mt-1 flex gap-2">
                <button type="button" onClick={() => update((current) => ({ ...current, segments: moveSegment(current.segments, index, -1) }))}>{t('Выше', 'Up')}</button>
                <button type="button" onClick={() => update((current) => ({ ...current, segments: moveSegment(current.segments, index, 1) }))}>{t('Ниже', 'Down')}</button>
                <button type="button" onClick={() => update((current) => ({ ...current, segments: current.segments.map((item) => item.id === segment.id ? { ...item, status: item.status === 'keep' ? 'cut' : 'keep' } : item) }))}>{segment.status === 'keep' ? t('Убрать', 'Cut') : t('Вернуть', 'Restore')}</button>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
