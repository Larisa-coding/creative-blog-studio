export type FrameFormat = {
  id: string
  label: string
  width: number
  height: number
  hint: string
}

export const FORMATS: FrameFormat[] = [
  { id: 'ig-portrait', label: 'Карусель 4:5', width: 1080, height: 1350, hint: 'Instagram' },
  { id: 'ig-square', label: 'Квадрат', width: 1080, height: 1080, hint: '1:1' },
  { id: 'ig-story', label: 'История', width: 1080, height: 1920, hint: '9:16' },
  { id: 'reels-cover', label: 'Обложка Reels', width: 1080, height: 1920, hint: '9:16' },
  { id: 'vertical', label: 'Вертикаль', width: 1080, height: 1440, hint: '3:4' },
  { id: 'custom', label: 'Свой размер', width: 1080, height: 1350, hint: 'от 320 до 2160' },
]

export const formatById = (formatId: string): FrameFormat => FORMATS.find((format) => format.id === formatId) ?? FORMATS[0]!

export const ASPECTS = {
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
} as const
