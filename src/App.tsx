import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { useTr } from '@/i18n/locale'
import { AppShell } from '@/layouts/AppShell'
import { NotFoundPage, PrivacyPage } from '@/pages/InfoPages'

const HomePage = lazy(() => import('@/pages/HomePage').then((module) => ({ default: module.HomePage })))
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage').then((module) => ({ default: module.ProjectsPage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const CarouselWizardPage = lazy(() =>
  import('@/pages/CarouselWizardPage').then((module) => ({ default: module.CarouselWizardPage })),
)
const CarouselEditorPage = lazy(() =>
  import('@/pages/CarouselEditorPage').then((module) => ({ default: module.CarouselEditorPage })),
)
const ReelsCreatePage = lazy(() =>
  import('@/pages/ReelsCreatePage').then((module) => ({ default: module.ReelsCreatePage })),
)
const ReelsEditorPage = lazy(() =>
  import('@/pages/ReelsEditorPage').then((module) => ({ default: module.ReelsEditorPage })),
)

export const App = () => {
  const t = useTr()
  return (
  <BrowserRouter>
    <Suspense fallback={<p className="p-8 text-muted">{t('Открываем студию…', 'Opening the studio…')}</p>}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="carousel/new" element={<CarouselWizardPage />} />
          <Route path="carousel/:projectId" element={<CarouselEditorPage />} />
          <Route path="reels/new" element={<ReelsCreatePage />} />
          <Route path="reels/:projectId" element={<ReelsEditorPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  </BrowserRouter>
  )
}
