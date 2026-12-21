import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { FilePick } from '@/components/FilePick'
import { toast } from 'sonner'
import { deleteAsset, getAsset, getProject, listAssets, markExported, putAsset, renameProject, saveProject } from '@/database/projects'
import { detectCapabilities, exportSizeFor, type DeviceCapabilities } from '@/engines/media/capabilities'
import { probeMedia, ProbeError } from '@/engines/media/probe'
import { renderReel } from '@/engines/media/renderReel'
import { tr, useTr } from '@/i18n/locale'
import { analyzeSpeech } from '@/engines/audio/workerClient'
import { intensityVad } from '@/engines/audio/vad'
import { readMonoAudio } from '@/engines/media/probe'
import { buildEditSegments, keptSegments, mapOutputTime, moveSegment, outputDuration, stitchSources } from '@/engines/rendering/plan'
import { normalizeReel } from '@/features/reels/document'
import { ensureFonts } from '@/services/fonts'
import { usePlan } from '@/features/subscription/account'
import { entitlementsFor } from '@/features/subscription/entitlements'
import type { EditSegment, ReelDocument, ReelSource } from '@/types/reel'
import { useJobStore } from '@/stores/jobStore'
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
  const videoRef = useRef<HTMLVideoElement>(null)
  const job = useJobStore()
  const entitlements = entitlementsFor(usePlan())
  const t = useTr()

  useEffect(() => {
    void ensureFonts(['Unbounded'])
    void detectCapabilities().then(setCaps)
    void getProject(projectId).then(async (record) => {
      if (!record || record.kind !== 'reel') return
      setName(record.name)
      const document = normalizeReel(record.document as ReelDocument)
      setDoc(document)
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

  const cutPauses = async () => {
    if (!doc) return
    if (job.running) {
      toast.error(t('Уже идёт обработка', 'Something is already processing'))
      return
    }
    const controller = new AbortController()
    job.start(t('Убираем паузы', 'Cutting the pauses'), () => controller.abort())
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
            transcript: null,
            intensity: doc.intensity,
            inserts: false,
          }),
        )
      }
      segments = segments.map((segment) => ({ ...segment, text: '', words: [], insert: null }))
      update((current) => ({
        ...current,
        segments,
        inserts: false,
        subtitles: false,
        retouch: 0,
        grade: 'off',
        hook: '',
        endLine: '',
        music: null,
        speed: Math.min(1.12, Math.max(current.speed, 1.05)),
      }))
      job.finish()
      toast.success(t('Паузы убраны, ролики идут по порядку, речь чуть быстрее.', 'Pauses are cut, the clips run in order, and the speech is a little faster.'))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') job.finish()
      else job.fail(error instanceof Error ? error.message : t('Монтаж остановился', 'The edit stopped'))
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
      await ensureFonts(['Manrope'])
      const sources = []
      for (const source of doc.sources) {
        const asset = await getAsset(source.id)
        if (asset) sources.push({ id: source.id, file: asset.blob })
      }
      const result = await renderReel({
        sources,
        segments: doc.segments.map((segment) => ({ ...segment, text: '', words: [], insert: null })),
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
        subtitles: false,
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

  if (!doc) return <p className="p-8 text-muted">{t('Загружаем ролик…', 'Loading the reel…')}</p>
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
        <div className={`mx-auto w-full overflow-hidden bg-black ${doc.aspect === '16:9' ? 'aspect-video max-w-3xl' : doc.aspect === '1:1' ? 'aspect-square max-w-md' : 'aspect-[9/16] max-w-sm'}`}>
          <div className="relative h-full">
            <video ref={videoRef} className="h-full w-full object-cover" playsInline />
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
        <p className="text-xs text-muted">{t('Ролики идут сверху вниз. Кнопка убирает паузы и чуть ускоряет речь. Врезок, субтитров и фильтров нет.', 'Clips run top to bottom. The button cuts pauses and speeds the speech up a little. There are no inserts, subtitles, or filters.')}</p>
        <label className="block">{t('Формат', 'Format')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.aspect} aria-label={t('Формат', 'Format')} onChange={(event) => update((current) => ({ ...current, aspect: event.target.value as ReelDocument['aspect'] }))}>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
        <label className="block">{t('Насколько коротко резать паузы', 'How short to cut the pauses')}
          <select className="mt-1 w-full border border-line bg-ink px-2 py-1" value={doc.intensity} aria-label={t('Насколько коротко резать паузы', 'How short to cut the pauses')} onChange={(event) => update((current) => ({ ...current, intensity: event.target.value as ReelDocument['intensity'] }))}>
            <option value="gentle">{t('Мягко', 'Gentle')}</option>
            <option value="dynamic">{t('Обычно', 'Usual')}</option>
            <option value="fast">{t('Короче', 'Shorter')}</option>
          </select>
        </label>
        <label className="block">{t('Чуть быстрее', 'A little faster')} {doc.speed.toFixed(2)}
          <input aria-label={t('Чуть быстрее', 'A little faster')} type="range" min={1} max={1.12} step={0.01} value={Math.min(1.12, Math.max(1, doc.speed))} onChange={(event) => update((current) => ({ ...current, speed: Number(event.target.value) }))} />
        </label>
        <Button tone="ghost" onClick={() => {
          if (doc.sources.length < 2) {
            toast.error(t('Добавьте хотя бы два видео', 'Add at least two videos'))
            return
          }
          const segments = stitchSources(doc.sources).map((segment) => ({ ...segment, text: '', words: [], insert: null }))
          update((current) => ({ ...current, segments, inserts: false, subtitles: false, retouch: 0, grade: 'off', hook: '', endLine: '', music: null }))
          toast(t(`Склеено роликов: ${segments.length}. Паузы пока на месте.`, `Clips stitched: ${segments.length}. The pauses are still there.`))
        }}>{t('Склеить ролики', 'Stitch clips')}</Button>
        <Button onClick={() => void cutPauses()}>{t('Убрать паузы', 'Cut pauses')}</Button>
        {job.running && <p className="text-xs text-acid" role="status">{job.label}</p>}
        <Button tone={readSaveTarget() === 'gallery' ? 'signal' : 'paper'} onClick={() => void handleSaveVideo()}>
          {readSaveTarget() === 'gallery' ? t('Сохранить в галерею', 'Save to gallery') : t('Скачать видео', 'Download video')}
        </Button>
        {readSaveTarget() === 'gallery' && (
          <p className="text-xs text-muted">{t('Меню телефона: выберите «Сохранить видео». Ролик ляжет в галерею, не ссылкой.', 'On the phone menu, choose “Save Video”. The clip goes into the gallery, not as a link.')}</p>
        )}
        <ul className="max-h-64 space-y-2 overflow-auto">
          {doc.segments.map((segment, index) => (
            <li key={segment.id} className="border border-line p-2 text-xs">
              <p>{formatClock(segment.start)}–{formatClock(segment.end)} · {t('по энергии речи', 'by speech energy')}</p>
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
