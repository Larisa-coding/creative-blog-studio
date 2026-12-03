import { COPY_ANGLES, writeCarousel } from '@/features/carousel/copywrite'

export type DraftSource = 'model' | 'device'

const clean = (value: string): string =>
  value
    .replace(/```[\w]*\n?/g, '')
    .replace(/```/g, '')
    .trim()

const asSlides = (part: string): string => {
  const lines = clean(part)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) return ''
  if (lines.some((line) => line.startsWith('#'))) return lines.join('\n')
  const blocks: string[] = []
  let title = ''
  let body: string[] = []
  const flush = () => {
    if (!title && !body.length) return
    blocks.push(`# ${title || 'Слайд'}\n${body.join('\n')}`.trim())
    title = ''
    body = []
  }
  for (const line of lines) {
    const heading = line.match(/^(?:слайд|вариант)\s*[1-9]\b[:.\-\s]*(.*)$/i)
    if (heading) {
      flush()
      title = heading[1]?.trim() || line
      continue
    }
    if (line === '---') {
      flush()
      continue
    }
    if (!title) title = line.replace(/^#+\s*/, '')
    else body.push(line.replace(/^#+\s*/, ''))
  }
  flush()
  return blocks.join('\n---\n')
}

export const splitDrafts = (content: string, fallback: string[]): string[] => {
  const text = clean(content)
  const chunks = text
    .split(/\n\s*===\s*\n|\n\s*вариант\s+[1-4]\b/i)
    .map((part) => asSlides(part))
    .filter((part) => part.includes('#') && part.replace(/#/g, '').trim().length > 12)
  return fallback.map((local, index) => chunks[index] || local)
}

export const draftCarousels = async (
  topic: string,
  keywords: string,
): Promise<{ texts: string[]; source: DraftSource }> => {
  const local = COPY_ANGLES.map((angle) => writeCarousel(topic, keywords, angle))
  const subject = topic.trim() || 'ваш материал'
  const words = keywords.trim() || subject
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 20000)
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
              'Ты пишешь тексты каруселей для соцсетей по-русски. Каждая фраза — законченное предложение. Не обрывай мысль и не оставляй запятую в конце. Пиши коротко, живым языком. Не пиши про дизайн, шрифты и шаблоны. Без английского и без хештегов.',
          },
          {
            role: 'user',
            content: `Тема: ${subject}\nСлова, которые нужно вплести: ${words}\n\nВерни ровно 4 варианта. Между вариантами отдельная строка ===\nКаждый вариант — 5 слайдов в таком виде:\n# короткий заголовок\nодин-два предложения\n---\n# следующий заголовок\nтекст\n---\nВариант 1 — крючок. Вариант 2 — шаги. Вариант 3 — список с дефисами. Вариант 4 — короткая история.\nЗаголовок до 32 знаков. Под ним одно или два коротких предложения, каждое до 110 знаков и обязательно с точкой, вопросом или восклицанием. Не повторяй одну и ту же фразу.`,
          },
        ],
      }),
    })
    if (!response.ok) return { texts: local, source: 'device' }
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.includes('#')) return { texts: local, source: 'device' }
    const texts = splitDrafts(content, local)
    const adopted = texts.filter((text, index) => text !== local[index]).length
    if (!adopted) return { texts: local, source: 'device' }
    return { texts, source: 'model' }
  } catch {
    return { texts: local, source: 'device' }
  } finally {
    window.clearTimeout(timer)
  }
}
