import { FolderOpen, Settings, Shield } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { useLocaleStore, useTr } from '@/i18n/locale'
import { useJobStore } from '@/stores/jobStore'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm tracking-tight ${isActive ? 'text-acid' : 'text-paper hover:text-acid'}`

const LanguageToggle = () => {
  const locale = useLocaleStore((state) => state.locale)
  const setLocale = useLocaleStore((state) => state.setLocale)
  const t = useTr()
  const handlePick = (next: 'ru' | 'en') => {
    setLocale(next)
  }
  return (
    <div className="flex shrink-0 border border-line" role="group" aria-label={t('Язык', 'Language')}>
      <button
        type="button"
        className={`px-2 py-1 text-xs font-semibold ${locale === 'ru' ? 'bg-acid text-ink' : 'bg-transparent text-paper'}`}
        aria-pressed={locale === 'ru'}
        onClick={() => handlePick('ru')}
      >
        RU
      </button>
      <button
        type="button"
        className={`px-2 py-1 text-xs font-semibold ${locale === 'en' ? 'bg-acid text-ink' : 'bg-transparent text-paper'}`}
        aria-pressed={locale === 'en'}
        onClick={() => handlePick('en')}
      >
        EN
      </button>
    </div>
  )
}

export const AppShell = () => {
  const job = useJobStore()
  const t = useTr()
  return (
    <div className="min-h-screen min-w-0 max-w-full overflow-x-clip bg-ink text-paper">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-acid focus:px-3 focus:py-2 focus:text-ink">
        {t('К содержанию', 'Skip to content')}
      </a>
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 md:px-6">
        <Link to="/" className="flex items-center gap-3" aria-label={t('Creative Studio, на главную', 'Creative Studio, home')}>
          <span className="grid h-8 w-8 place-items-center bg-signal text-xs font-bold text-ink">CS</span>
          <span className="hidden font-display text-sm tracking-tight sm:inline md:text-base">Creative Studio</span>
        </Link>
        <div className="flex items-center gap-3 sm:gap-4">
          <nav className="flex items-center gap-3 sm:gap-4" aria-label={t('Разделы', 'Sections')}>
            <NavLink to="/projects" className={linkClass} aria-label={t('Проекты', 'Projects')}>
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen aria-hidden size={16} />
                <span className="hidden sm:inline">{t('Проекты', 'Projects')}</span>
              </span>
            </NavLink>
            <NavLink to="/settings" className={linkClass} aria-label={t('Настройки', 'Settings')}>
              <span className="inline-flex items-center gap-1.5">
                <Settings aria-hidden size={16} />
                <span className="hidden sm:inline">{t('Настройки', 'Settings')}</span>
              </span>
            </NavLink>
            <NavLink to="/privacy" className={linkClass} aria-label={t('Приватность', 'Privacy')}>
              <span className="inline-flex items-center gap-1.5">
                <Shield aria-hidden size={16} />
                <span className="hidden sm:inline">{t('Приватность', 'Privacy')}</span>
              </span>
            </NavLink>
          </nav>
          <LanguageToggle />
        </div>
      </header>
      {job.updateReady && (
        <div className="flex items-center justify-between gap-3 bg-acid px-4 py-2 text-sm text-ink">
          <span>{t('Есть новая версия студии.', 'A new version of the studio is ready.')}</span>
          <button type="button" className="font-semibold underline" onClick={() => job.applyUpdate?.()}>
            {t('Обновить', 'Update')}
          </button>
        </div>
      )}
      {job.running && (
        <div className="border-b border-line px-4 py-2" role="status">
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span>{job.label}</span>
            <button type="button" className="text-paper" onClick={() => job.cancel?.()}>
              {t('Отменить', 'Cancel')}
            </button>
          </div>
          <div className="h-1 bg-panel">
            <div className="h-full bg-signal" style={{ width: `${Math.round(job.progress * 100)}%` }} />
          </div>
        </div>
      )}
      {job.error && (
        <div className="bg-signal px-4 py-2 text-sm text-ink" role="alert">
          {job.error}
          <button type="button" className="ml-3 underline" onClick={() => useJobStore.setState({ error: null })}>
            {t('Скрыть', 'Hide')}
          </button>
        </div>
      )}
      <main id="content" className="min-w-0 max-w-full">
        <Outlet />
      </main>
    </div>
  )
}
