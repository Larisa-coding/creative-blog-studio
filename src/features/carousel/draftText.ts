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
): Promise<{ texts: string[]; source: DraftSource }> => {
  const local = COPY_ANGLES.map((angle) => writeCarousel(topic, keywords, angle))
  const subject = topic.trim() || 'ваш материал'
  const words = keywords.trim() || subject
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai',
        messages: [
          {
            role: 'system',
            content:
              'Ты пишешь тексты каруселей для соцсетей по-русски. Пиши про саму тему, как готовый пост. Не пиши про дизайн, шрифты и шаблоны. Без английского, без хештегов.',
          },
          {
            role: 'user',
            content: `Тема: ${subject}\nСлова, которые нужно вплести: ${words}\n\nВерни ровно 4 варианта. Между вариантами отдельная строка ===\nКаждый вариант — 5 слайдов в таком виде:\n# короткий заголовок\nодин-два предложения\n---\n# следующий заголовок\nтекст\n---\nВариант 1 — крючок. Вариант 2 — шаги. Вариант 3 — список с дефисами. Вариант 4 — короткая история.\nЗаголовки до 42 знаков. Не повторяй одну и ту же фразу.`,
          },
        ],
      }),
    })
    if (!response.ok) return { texts: local, source: 'device' }
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.includes('#')) return { texts: local, source: 'device' }
    return { texts: splitDrafts(content, local), source: 'model' }
  } catch {
    return { texts: local, source: 'device' }
  } finally {
    window.clearTimeout(timer)
  }
}
