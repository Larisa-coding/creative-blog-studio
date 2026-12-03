import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { createProject } from '@/database/projects'
import { emptyReel } from '@/features/reels/document'

export const ReelsCreatePage = () => {
  const navigate = useNavigate()
  useEffect(() => {
    void createProject({ name: 'Ролик', kind: 'reel', document: emptyReel() }).then((record) => {
      navigate(`/reels/${record.id}`, { replace: true })
    })
  }, [navigate])
  return <p className="p-8 text-muted">Открываем монтажный стол…</p>
}
