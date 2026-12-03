import { FolderOpen, Settings, Shield } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { useJobStore } from '@/stores/jobStore'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm tracking-tight ${isActive ? 'text-acid' : 'text-paper hover:text-acid'}`

export const AppShell = () => {
  const job = useJobStore()
  return (
    <div className="min-h-screen bg-ink text-paper">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-acid focus:px-3 focus:py-2 focus:text-ink">
        К содержанию
      </a>
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 md:px-6">
        <Link to="/" className="flex items-center gap-3" aria-label="Creative Studio, на главную">
          <span className="grid h-8 w-8 place-items-center bg-signal text-xs font-bold text-ink">CS</span>
          <span className="hidden font-display text-sm tracking-tight sm:inline md:text-base">Creative Studio</span>
        </Link>
        <nav className="flex items-center gap-3 sm:gap-4" aria-label="Разделы">
          <NavLink to="/projects" className={linkClass} aria-label="Проекты">
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen aria-hidden size={16} />
              <span className="hidden sm:inline">Проекты</span>
            </span>
          </NavLink>
          <NavLink to="/settings" className={linkClass} aria-label="Настройки">
            <span className="inline-flex items-center gap-1.5">
              <Settings aria-hidden size={16} />
              <span className="hidden sm:inline">Настройки</span>
            </span>
          </NavLink>
          <NavLink to="/privacy" className={linkClass} aria-label="Приватность">
            <span className="inline-flex items-center gap-1.5">
              <Shield aria-hidden size={16} />
              <span className="hidden sm:inline">Приватность</span>
            </span>
          </NavLink>
        </nav>
      </header>
      {job.updateReady && (
        <div className="flex items-center justify-between gap-3 bg-acid px-4 py-2 text-sm text-ink">
          <span>Есть новая версия студии.</span>
          <button type="button" className="font-semibold underline" onClick={() => job.applyUpdate?.()}>
            Обновить
          </button>
        </div>
      )}
      {job.running && (
        <div className="border-b border-line px-4 py-2" role="status">
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span>{job.label}</span>
            <button type="button" className="text-paper" onClick={() => job.cancel?.()}>
              Отменить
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
            Скрыть
          </button>
        </div>
      )}
      <main id="content">
        <Outlet />
      </main>
    </div>
  )
}
