import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { TEMPLATES } from '@/features/carousel/catalog'
import { listProjects, storageEstimate, type ProjectSummary } from '@/database/projects'
import { useTemplateFace } from '@/i18n/catalogEn'
import { useTr } from '@/i18n/locale'
import { usePlan } from '@/features/subscription/account'
import { canUseTemplate, entitlementsFor } from '@/features/subscription/entitlements'
import { formatBytes } from '@/utils/helpers'

export const HomePage = () => {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null)

  useEffect(() => {
    void listProjects().then(setProjects)
    void storageEstimate().then(setStorage)
  }, [])

  const carousels = projects.filter((project) => project.kind === 'carousel').slice(0, 3)
  const reels = projects.filter((project) => project.kind === 'reel').slice(0, 3)
  const t = useTr()
  const face = useTemplateFace()
  const entitlements = entitlementsFor(usePlan())
  const homeTemplates = TEMPLATES.filter((template) => canUseTemplate(template.id, entitlements) || template.pro)

  return (
    <div>
      <section className="lab-grid border-b border-line px-4 py-10 md:px-8 md:py-16">
        <p className="font-mono text-[11px] tracking-[0.22em] text-acid">{t('ЛАБОРАТОРИЯ КАДРА / 01', 'FRAME LAB / 01')}</p>
        <h1 className="mt-4 max-w-5xl font-display text-5xl leading-[0.9] text-paper md:text-7xl">
          {t('Две студии.', 'Two studios.')}
          <span className="mt-2 block font-editorial text-4xl font-normal italic text-paper-dim md:text-6xl">
            {t('Один рабочий стол.', 'One desk.')}
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-base text-paper-dim">
          {t(
            'Карусели собираются из текста и шаблонов. Ролики режутся из ваших исходников прямо в браузере. Файлы не отправляются на сервер.',
            'Carousels are built from text and templates. Reels are cut from your files in the browser. Files are not sent to a server.',
          )}
        </p>
      </section>
      <section className="grid lg:grid-cols-[1.2fr_0.8fr]">
        <article className="order-1 bg-paper px-4 py-8 text-ink md:px-8">
          <p className="font-mono text-[11px] tracking-[0.18em] text-signal">CAROUSEL STUDIO</p>
          <h2 className="mt-3 font-display text-4xl leading-none">{t('Слайды с характером', 'Slides with a point of view')}</h2>
          <p className="mt-4 max-w-md text-sm">
            {t(
              'Тема и фото сразу становятся несколькими готовыми каруселями. Дальше правите текст и композицию.',
              'A topic and a photo become several finished carousels. Then you edit the words and the layout.',
            )}
          </p>
          <div className="mt-6 flex gap-3">
            {homeTemplates.slice(0, 3).map((template, index) => (
              <div
                key={template.id}
                className="relative h-40 w-28 border border-ink p-3"
                style={{
                  background: template.palette.bg,
                  color: template.palette.ink,
                  transform: `rotate(${index - 1}deg)`,
                }}
              >
                <span className="font-mono text-[9px]" style={{ color: template.palette.accent }}>
                  {face(template).kicker}
                </span>
                <p className="mt-6 font-display text-sm leading-tight">{face(template).name}</p>
              </div>
            ))}
          </div>
          <Link to="/carousel/new" className="mt-8 inline-flex bg-ink px-4 py-3 text-sm font-semibold text-paper">
            {t('Создать карусель', 'Create a carousel')}
          </Link>
          <Recent items={carousels} empty={t('Каруселей пока нет.', 'No carousels yet.')} recent={t('Последние', 'Recent')} />
          <div className="mt-8 border-t border-ink/15 pt-6">
            <div className="flex items-end justify-between gap-4">
              <h3 className="font-display text-2xl">{t('Шаблоны', 'Templates')}</h3>
              <Link to="/carousel/new" className="text-sm text-signal">
                {t('Открыть мастер', 'Open the wizard')}
              </Link>
            </div>
            <p className="mt-2 text-sm text-ink/70">{t('Выбери стиль — соберём карусель именно в нём.', 'Pick a style — we build the carousel in that look.')}</p>
            <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-2">
              {homeTemplates.map((template) => {
                const locked = !canUseTemplate(template.id, entitlements)
                return (
                  <Link
                    key={template.id}
                    to={`/carousel/new?template=${template.id}`}
                    className="min-w-36 border border-ink/25 p-3"
                    style={{ background: template.palette.bg, color: template.palette.ink }}
                  >
                    <span className="block h-2 w-8" style={{ background: template.palette.accent }} />
                    <span className="mt-4 block font-display text-sm leading-tight">
                      {template.side ? <span aria-hidden="true">↑ </span> : null}
                      {face(template).name}
                    </span>
                    <span className="mt-1 block text-[11px] leading-snug line-clamp-3 opacity-80">{face(template).blurb}</span>
                    <span className="mt-2 block font-mono text-[10px] tracking-widest uppercase opacity-70">
                      {template.category}
                      {locked ? ' · PRO' : ''}
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        </article>
        <article className="relative order-3 overflow-hidden bg-graphite px-4 py-8 md:px-8 lg:order-2">
          <p className="font-mono text-[11px] tracking-[0.18em] text-acid">REELS STUDIO</p>
          <h2 className="mt-3 font-display text-4xl leading-none">{t('Создай свой рилс', 'Make your reel')}</h2>
          <p className="mt-4 max-w-sm text-sm text-paper-dim">
            {t(
              'Склей клипы, убери тишину, добавь субтитры слово за словом — прямо в браузере, без сервера.',
              'Stitch clips, cut the silence, add word-by-word captions — right in the browser, no server.',
            )}
          </p>
          <motion.div
            className="mx-auto mt-8 h-[420px] w-[236px] border border-paper bg-ink p-3"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <div className="flex h-full flex-col justify-end bg-panel p-3">
              <p className="font-display text-2xl leading-none text-acid">{t('слово', 'word')}</p>
              <p className="mt-2 text-sm text-paper">{t('за словом, в такт речи', 'by word, in time with speech')}</p>
              <div className="mt-4 h-1 w-16 bg-signal" />
            </div>
          </motion.div>
          <Link to="/reels/new" className="mt-8 inline-flex bg-signal px-4 py-3 text-sm font-semibold text-ink">
            {t('Создать рилс', 'Create a reel')}
          </Link>
          <Recent items={reels} empty={t('Видеопроектов пока нет.', 'No video projects yet.')} recent={t('Последние', 'Recent')} light />
        </article>
      </section>
      <footer className="grid gap-3 border-t border-line px-4 py-6 text-sm text-muted md:grid-cols-3 md:px-8">
        <p>{t('Локальное хранилище:', 'Local storage:')} {storage ? `${formatBytes(storage.usage)} ${t('из', 'of')} ${formatBytes(storage.quota)}` : t('считаем…', 'counting…')}</p>
        <p>{t('Бесплатный тариф: базовые шаблоны, один автомонтаж в день, знак на видео.', 'Free plan: basic templates, one auto-edit a day, a mark on the video.')}</p>
        <p>{t('Браузер может очистить данные. Скачивайте важные проекты.', 'The browser can clear this data. Download projects you need to keep.')}</p>
      </footer>
    </div>
  )
}

const Recent = ({ items, empty, recent, light = false }: { items: ProjectSummary[]; empty: string; recent: string; light?: boolean }) => (
  <div className="mt-8">
    <p className={`font-mono text-[11px] tracking-[0.16em] uppercase ${light ? 'text-muted' : 'text-ink/60'}`}>
      {recent}
    </p>
    {items.length === 0 ? (
      <p className="mt-2 text-sm">{empty}</p>
    ) : (
      <ul className="mt-2">
        {items.map((project, index) => (
          <li key={project.id} className="border-t border-current/15 py-2">
            <Link to={project.kind === 'carousel' ? `/carousel/${project.id}` : `/reels/${project.id}`} className="flex gap-3 text-sm">
              <span className="font-mono">{String(index + 1).padStart(2, '0')}</span>
              <span>{project.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    )}
  </div>
)
