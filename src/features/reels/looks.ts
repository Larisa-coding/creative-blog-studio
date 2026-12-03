import type { GradeId, ReelDocument, ReelLookId } from '@/types/reel'

export type ReelLook = {
  id: ReelLookId
  name: string
  note: string
  grade: GradeId
  subtitleStyle: string
  subtitlePosition: ReelDocument['subtitlePosition']
  inserts: boolean
}

export const REEL_LOOKS: ReelLook[] = [
  { id: 'karaoke', name: 'Караоке', note: 'Крупные слова и короткие врезки', grade: 'warm', subtitleStyle: 'karaoke-pop', subtitlePosition: 'bottom', inserts: true },
  { id: 'classic', name: 'Строка', note: 'Тихая нижняя строка без врезок', grade: 'natural', subtitleStyle: 'lower-classic', subtitlePosition: 'bottom', inserts: false },
  { id: 'plate', name: 'Плашка', note: 'Текст на светлой плашке по центру', grade: 'clean', subtitleStyle: 'center-block', subtitlePosition: 'center', inserts: false },
  { id: 'poster', name: 'Плакат', note: 'Крупный заголовок и графическая врезка', grade: 'contrast', subtitleStyle: 'outline-poster', subtitlePosition: 'center', inserts: true },
]

export const lookById = (lookId: string): ReelLook => REEL_LOOKS.find((look) => look.id === lookId) ?? REEL_LOOKS[0]!

export const applyLook = (document: ReelDocument, lookId: ReelLookId): ReelDocument => {
  const look = lookById(lookId)
  return {
    ...document,
    look: look.id,
    grade: look.grade,
    subtitleStyle: look.subtitleStyle,
    subtitlePosition: look.subtitlePosition,
    inserts: look.inserts,
  }
}
