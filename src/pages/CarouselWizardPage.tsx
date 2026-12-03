import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useDropzone } from 'react-dropzone'
import { toast } from 'sonner'
import { TEMPLATES, templateById } from '@/features/carousel/catalog'
import { buildDocument } from '@/features/carousel/buildDocument'
import { FORMATS } from '@/features/carousel/formats'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import { createProject, putAsset } from '@/database/projects'
import { Button, TextArea } from '@/components/ui'
import { isImageKind, sniffBytes } from '@/utils/sniff'
import { id } from '@/utils/helpers'

const STARTER = `# Заголовок слайда

Короткий подзаголовок можно написать второй строкой через ##.

## Что внутри

Абзац остаётся целым, пока хватает места. Длинный текст режется по предложениям.

- Первый пункт
- Второй пункт

> Цитата держится отдельным блоком.

---`

export const CarouselWizardPage = () => {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<'text' | 'image' | 'images' | 'blank' | 'template'>('text')
  const [raw, setRaw] = useState(STARTER)
  const [formatId, setFormatId] = useState(FORMATS[0]!.id)
  const [custom, setCustom] = useState({ width: 1080, height: 1350 })
  const [templateId, setTemplateId] = useState(params.get('template') || TEMPLATES[0]!.id)
  const [files, setFiles] = useState<File[]>([])
  const entitlements = entitlementsFor('free')
  const dropzone = useDropzone({
    accept: { 'image/*': [] },
    maxFiles: mode === 'image' ? 1 : 12,
    onDrop: (accepted) => setFiles(accepted),
  })

  useEffect(() => {
    const requested = params.get('template')
    if (requested) {
      setTemplateId(requested)
      setMode('template')
    }
  }, [params])

  const format = FORMATS.find((item) => item.id === formatId) ?? FORMATS[0]!
  const size = formatId === 'custom' ? custom : { width: format.width, height: format.height }

  const create = async () => {
    if (!canUseTemplate(templateId, entitlements)) {
      toast.error('Этот шаблон отмечен как PRO. Оплата ещё не подключена, доступен бесплатный набор.')
      return
    }
    const imageIds: string[] = []
    const prepared: { assetId: string; file: File }[] = []
    for (const file of files) {
      const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
      if (!isImageKind(sniffBytes(bytes))) {
        toast.error(`${file.name} не похож на изображение`)
        return
      }
      try {
        await createImageBitmap(file)
      } catch {
        toast.error(`${file.name} не декодируется`)
        return
      }
      const assetId = id()
      imageIds.push(assetId)
      prepared.push({ assetId, file })
    }
    const text = mode === 'blank' ? '# Новый слайд' : raw
    const document = buildDocument({
      formatId,
      width: Math.min(2160, Math.max(320, size.width)),
      height: Math.min(2160, Math.max(320, size.height)),
      templateId: templateById(templateId).id,
      raw: text,
      imageAssetIds: imageIds,
    })
    const record = await createProject({ name: 'Карусель', kind: 'carousel', document })
    for (const item of prepared) {
      await putAsset({
        id: item.assetId,
        projectId: record.id,
        kind: 'image',
        name: item.file.name,
        mime: item.file.type || 'image/png',
        blob: item.file,
      })
    }
    navigate(`/carousel/${record.id}`)
  }

  const modes = [
    ['text', 'Из текста'],
    ['image', 'Из изображения'],
    ['images', 'Из нескольких'],
    ['blank', 'Пустой'],
    ['template', 'Из шаблона'],
  ] as const

  return (
    <div className="px-4 py-8 md:px-8">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">МАСТЕР / 0{step + 1}</p>
      <h1 className="font-display text-4xl">Новая карусель</h1>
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
      {step === 1 && (mode === 'text' || mode === 'template' || mode === 'blank') && (
        <div className="mt-6">
          <TextArea value={raw} onChange={(event) => setRaw(event.target.value)} rows={14} aria-label="Исходный текст" />
          <p className="mt-2 text-xs text-muted"># заголовок, ## подзаголовок, - список, &gt; цитата, --- разрыв слайда, **акцент**.</p>
        </div>
      )}
      {step === 1 && (mode === 'image' || mode === 'images') && (
        <div {...dropzone.getRootProps()} className="mt-6 border border-dashed border-line p-8" role="button" tabIndex={0} aria-label="Загрузить изображения">
          <input {...dropzone.getInputProps()} />
          <p>Перетащите {mode === 'image' ? 'фото' : 'несколько фото'} или нажмите для выбора.</p>
          <ul className="mt-3 text-sm text-muted">
            {files.map((file) => (
              <li key={file.name}>{file.name}</li>
            ))}
          </ul>
        </div>
      )}
      {step === 2 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
          <div className="space-y-2">
            {FORMATS.map((item) => (
              <button key={item.id} type="button" className={`block w-full border px-3 py-2 text-left ${formatId === item.id ? 'border-acid' : 'border-line'}`} onClick={() => setFormatId(item.id)}>
                {item.label}
                <span className="block text-xs text-muted">{item.hint}</span>
              </button>
            ))}
            {formatId === 'custom' && (
              <div className="flex gap-2">
                <input className="w-24 border border-line bg-ink px-2 py-1" type="number" value={custom.width} aria-label="Ширина" onChange={(event) => setCustom({ ...custom, width: Number(event.target.value) })} />
                <input className="w-24 border border-line bg-ink px-2 py-1" type="number" value={custom.height} aria-label="Высота" onChange={(event) => setCustom({ ...custom, height: Number(event.target.value) })} />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {TEMPLATES.map((template) => {
              const locked = !canUseTemplate(template.id, entitlements)
              return (
                <button
                  key={template.id}
                  type="button"
                  className={`border p-3 text-left ${templateId === template.id ? 'border-acid' : 'border-transparent'}`}
                  style={{ background: template.palette.bg, color: template.palette.ink }}
                  onClick={() => setTemplateId(template.id)}
                >
                  <span className="block h-2 w-6" style={{ background: template.palette.accent }} />
                  <span className="mt-4 block font-display text-sm">{template.name}</span>
                  {locked && <span className="text-[10px]">PRO</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="mt-8 flex gap-2">
        {step > 0 && (
          <Button tone="ghost" onClick={() => setStep((value) => value - 1)}>
            Назад
          </Button>
        )}
        {step < 2 && (
          <Button onClick={() => setStep((value) => value + 1)}>Дальше</Button>
        )}
        {step === 2 && (
          <Button
            onClick={() => {
              void create().catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Не удалось создать'))
            }}
          >
            Открыть редактор
          </Button>
        )}
      </div>
    </div>
  )
}
