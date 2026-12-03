import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  deleteProject,
  duplicateProject,
  listProjects,
  renameProject,
  type ProjectSummary,
} from '@/database/projects'
import { importProjectArchive } from '@/services/transfer'
import { Button, TextInput } from '@/components/ui'
import { useLocale, useTr } from '@/i18n/locale'

export const ProjectsPage = () => {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | 'carousel' | 'reel'>('all')
  const [sort, setSort] = useState<'updated' | 'name'>('updated')
  const t = useTr()
  const locale = useLocale()

  const refresh = () => void listProjects().then(setProjects)
  useEffect(() => {
    refresh()
  }, [])

  const visible = useMemo(() => {
    return projects
      .filter((project) => (kind === 'all' ? true : project.kind === kind))
      .filter((project) => project.name.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, locale) : b.updatedAt - a.updatedAt))
  }, [projects, query, kind, sort, locale])

  return (
    <div className="px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-acid">{t('АРХИВ', 'ARCHIVE')}</p>
          <h1 className="font-display text-4xl">{t('Проекты', 'Projects')}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/carousel/new" className="bg-paper px-3 py-2 text-sm font-semibold text-ink">
            {t('Карусель', 'Carousel')}
          </Link>
          <Link to="/reels/new" className="bg-signal px-3 py-2 text-sm font-semibold text-ink">
            Reels
          </Link>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Поиск', 'Search')} aria-label={t('Поиск проектов', 'Search projects')} className="max-w-xs" />
        <select className="border border-line bg-ink px-2" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} aria-label={t('Фильтр', 'Filter')}>
          <option value="all">{t('Все', 'All')}</option>
          <option value="carousel">{t('Карусели', 'Carousels')}</option>
          <option value="reel">{t('Видео', 'Video')}</option>
        </select>
        <select className="border border-line bg-ink px-2" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label={t('Сортировка', 'Sort')}>
          <option value="updated">{t('По дате', 'By date')}</option>
          <option value="name">{t('По имени', 'By name')}</option>
        </select>
        <label className="cursor-pointer border border-line px-3 py-2 text-sm">
          {t('Импорт', 'Import')}
          <input
            className="sr-only"
            type="file"
            accept="application/zip,.zip"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              void importProjectArchive(file)
                .then(() => {
                  toast.success(t('Проект импортирован', 'Project imported'))
                  refresh()
                })
                .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Импорт не удался', 'Import failed')))
            }}
          />
        </label>
      </div>
      <ul className="mt-6 divide-y divide-line">
        {visible.map((project) => (
          <li key={project.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <Link to={project.kind === 'carousel' ? `/carousel/${project.id}` : `/reels/${project.id}`} className="font-display text-xl">
                {project.name}
              </Link>
              <p className="text-xs text-muted">
                {project.kind === 'carousel' ? t('Карусель', 'Carousel') : t('Видео', 'Video')} · {project.status === 'exported' ? t('экспортирован', 'exported') : t('черновик', 'draft')} ·{' '}
                {new Date(project.updatedAt).toLocaleString(locale)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                tone="ghost"
                onClick={() => {
                  const name = window.prompt(t('Новое имя', 'New name'), project.name)
                  if (!name) return
                  void renameProject(project.id, name).then(refresh)
                }}
              >
                {t('Имя', 'Name')}
              </Button>
              <Button tone="ghost" onClick={() => void duplicateProject(project.id).then(refresh)}>
                {t('Копия', 'Copy')}
              </Button>
              <Button
                tone="ghost"
                onClick={() => {
                  if (!window.confirm(t('Удалить проект с устройства?', 'Delete this project from the device?'))) return
                  void deleteProject(project.id).then(refresh)
                }}
              >
                {t('Удалить', 'Delete')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {visible.length === 0 && <p className="mt-8 text-muted">{t('Ничего не найдено.', 'Nothing found.')}</p>}
    </div>
  )
}
