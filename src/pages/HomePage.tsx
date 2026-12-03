import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { TEMPLATES } from '@/features/carousel/catalog'
import { listProjects, storageEstimate, type ProjectSummary } from '@/database/projects'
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

  return (
    <div>
      <section className="lab-grid border-b border-line px-4 py-10 md:px-8 md:py-16">
        <p className="font-mono text-[11px] tracking-[0.22em] text-acid">ЛАБОРАТОРИЯ КАДРА / 01</p>
        <h1 className="mt-4 max-w-5xl font-display text-5xl leading-[0.9] text-paper md:text-7xl">
          Две студии.
          <span className="mt-2 block font-editorial text-4xl font-normal italic text-paper-dim md:text-6xl">
            Один рабочий стол.
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-base text-paper-dim">
          Карусели собираются из текста и шаблонов. Ролики режутся из ваших исходников прямо в браузере.
          Файлы не отправляются на сервер.
        </p>
      </section>
      <section className="grid lg:grid-cols-[1.2fr_0.8fr]">
        <article className="bg-paper px-4 py-8 text-ink md:px-8">
          <p className="font-mono text-[11px] tracking-[0.18em] text-signal">CAROUSEL STUDIO</p>
          <h2 className="mt-3 font-display text-4xl leading-none">Слайды с характером</h2>
          <p className="mt-4 max-w-md text-sm">
            Тема и фото сразу становятся несколькими готовыми каруселями. Дальше правите текст и композицию.
          </p>
          <div className="mt-6 flex gap-3">
            {TEMPLATES.slice(0, 3).map((template, index) => (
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
                  {template.kicker}
                </span>
                <p className="mt-6 font-display text-sm leading-tight">{template.name}</p>
              </div>
            ))}
          </div>
          <Link to="/carousel/new" className="mt-8 inline-flex bg-ink px-4 py-3 text-sm font-semibold text-paper">
            Создать карусель
          </Link>
          <Recent items={carousels} empty="Каруселей пока нет." />
        </article>
        <article className="relative overflow-hidden bg-graphite px-4 py-8 md:px-8">
          <p className="font-mono text-[11px] tracking-[0.18em] text-acid">REELS STUDIO</p>
          <h2 className="mt-3 font-display text-4xl leading-none">Сделать красиво</h2>
          <p className="mt-4 max-w-sm text-sm text-paper-dim">
            Паузы, нарезка, субтитры, цвет и звук. Сборка идёт на устройстве через WebCodecs.
          </p>
          <motion.div
            className="mx-auto mt-8 h-[420px] w-[236px] border border-paper bg-ink p-3"
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <div className="flex h-full flex-col justify-end bg-panel p-3">
              <p className="font-display text-2xl leading-none text-acid">слово</p>
              <p className="mt-2 text-sm text-paper">за словом, в такт речи</p>
              <div className="mt-4 h-1 w-16 bg-signal" />
            </div>
          </motion.div>
          <Link to="/reels/new" className="mt-8 inline-flex bg-signal px-4 py-3 text-sm font-semibold text-ink">
            Создать Reels
          </Link>
          <Recent items={reels} empty="Видеопроектов пока нет." light />
        </article>
      </section>
      <section className="border-t border-line px-4 py-8 md:px-8">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl">Шаблоны</h2>
          <Link to="/carousel/new" className="text-sm text-acid">
            Открыть мастер
          </Link>
        </div>
        <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-2">
          {TEMPLATES.map((template) => (
            <Link
              key={template.id}
              to={`/carousel/new?template=${template.id}`}
              className="min-w-36 border border-line p-3"
              style={{ background: template.palette.bg, color: template.palette.ink }}
            >
              <span className="block h-2 w-8" style={{ background: template.palette.accent }} />
              <span className="mt-4 block font-display text-sm leading-tight">{template.name}</span>
              <span className="mt-1 block text-[11px] leading-snug line-clamp-3 opacity-80">{template.blurb}</span>
              <span className="mt-2 block font-mono text-[10px] tracking-widest uppercase opacity-70">
                {template.category}
                {template.pro ? ' · PRO' : ''}
              </span>
            </Link>
          ))}
        </div>
      </section>
      <footer className="grid gap-3 border-t border-line px-4 py-6 text-sm text-muted md:grid-cols-3 md:px-8">
        <p>Локальное хранилище: {storage ? `${formatBytes(storage.usage)} из ${formatBytes(storage.quota)}` : 'считаем…'}</p>
        <p>Бесплатный тариф: базовые шаблоны, один автомонтаж в день, знак на видео.</p>
        <p>Браузер может очистить данные. Скачивайте важные проекты.</p>
      </footer>
    </div>
  )
}

const Recent = ({ items, empty, light = false }: { items: ProjectSummary[]; empty: string; light?: boolean }) => (
  <div className="mt-8">
    <p className={`font-mono text-[11px] tracking-[0.16em] uppercase ${light ? 'text-muted' : 'text-ink/60'}`}>
      Последние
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
