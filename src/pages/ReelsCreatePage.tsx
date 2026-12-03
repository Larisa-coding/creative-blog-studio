import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { createProject } from '@/database/projects'
import { emptyReel } from '@/features/reels/document'
import { tr, useTr } from '@/i18n/locale'

export const ReelsCreatePage = () => {
  const navigate = useNavigate()
  useEffect(() => {
    void createProject({ name: tr('Ролик', 'Reel'), kind: 'reel', document: emptyReel() }).then((record) => {
      navigate(`/reels/${record.id}`, { replace: true })
    })
  }, [navigate])
  const t = useTr()
  return <p className="p-8 text-muted">{t('Открываем монтажный стол…', 'Opening the edit desk…')}</p>
}
