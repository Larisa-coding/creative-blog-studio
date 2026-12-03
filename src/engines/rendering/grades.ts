export type GradeId =
  | 'off'
  | 'natural'
  | 'warm'
  | 'cool'
  | 'cinematic'
  | 'clean'
  | 'contrast'
  | 'soft'
  | 'vintage'

export type Grade = {
  id: GradeId
  label: string
  filter: string
  overlay: { color: string; alpha: number } | null
  vignette: number
  pro: boolean
}

export const GRADES: Grade[] = [
  { id: 'off', label: 'Без обработки', filter: 'none', overlay: null, vignette: 0, pro: false },
  { id: 'natural', label: 'Natural', filter: 'contrast(1.04) saturate(1.04)', overlay: null, vignette: 0.14, pro: false },
  { id: 'clean', label: 'Clean', filter: 'contrast(1.06) saturate(0.98) brightness(1.03)', overlay: null, vignette: 0.08, pro: false },
  { id: 'contrast', label: 'Contrast', filter: 'contrast(1.22) saturate(1.06)', overlay: null, vignette: 0.2, pro: false },
  { id: 'warm', label: 'Warm', filter: 'saturate(1.1) contrast(1.04)', overlay: { color: '#ff7a3c', alpha: 0.12 }, vignette: 0.16, pro: true },
  { id: 'cool', label: 'Cool', filter: 'saturate(0.9) contrast(1.05)', overlay: { color: '#4c78ff', alpha: 0.1 }, vignette: 0.14, pro: true },
  { id: 'cinematic', label: 'Cinematic', filter: 'contrast(1.16) saturate(0.84)', overlay: { color: '#163246', alpha: 0.16 }, vignette: 0.36, pro: true },
  { id: 'soft', label: 'Soft', filter: 'contrast(0.94) saturate(0.9) brightness(1.05)', overlay: { color: '#f3eee6', alpha: 0.14 }, vignette: 0.1, pro: true },
  { id: 'vintage', label: 'Vintage', filter: 'sepia(0.25) contrast(1.06) saturate(0.82)', overlay: { color: '#c6a27a', alpha: 0.08 }, vignette: 0.28, pro: true },
]

export const gradeById = (id: string): Grade => GRADES.find((grade) => grade.id === id) ?? GRADES[1]!

export const cssFilterFor = (id: string): string => gradeById(id).filter

export const previewFilter = (gradeId: string, retouch: number): string => {
  const grade = cssFilterFor(gradeId)
  const amount = Math.min(1, Math.max(0, retouch))
  if (amount <= 0) return grade
  const soft = `blur(${(amount * 0.65).toFixed(2)}px) brightness(${(1 + amount * 0.04).toFixed(3)}) saturate(${(1 + amount * 0.06).toFixed(3)})`
  return grade === 'none' ? soft : `${grade} ${soft}`
}
