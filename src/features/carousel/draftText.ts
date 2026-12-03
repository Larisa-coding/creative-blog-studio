import { COPY_ANGLES, writeCarousel } from '@/features/carousel/copywrite'

export type DraftSource = 'model' | 'device'

const clean = (value: string): string =>
  value
    .replace(/```[\w]*\n?/g, '')
    .replace(/```/g, '')
    .trim()

export const splitDrafts = (content: string, fallback: string[]): string[] => {
  const parts = clean(content)
    .split(/\n\s*===\s*\n/)
    .map((part) => clean(part))
    .filter((part) => part.includes('#'))
  return fallback.map((local, index) => parts[index] || local)
}

export const draftCarousels = async (
  topic: string,
  keywords: string,
): Promise<{ texts: string[]; source: DraftSource }> => ({
  texts: COPY_ANGLES.map((angle) => writeCarousel(topic, keywords, angle)),
  source: 'device',
})
