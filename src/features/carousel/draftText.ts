import { COPY_ANGLES, writeCarousel } from '@/features/carousel/copywrite'
import { writeCarouselEn } from '@/features/carousel/copywriteEn'
import { tr, type Locale } from '@/i18n/locale'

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
    blocks.push(`# ${title || tr('Слайд', 'Slide')}\n${body.join('\n')}`.trim())
    title = ''
    body = []
  }
  for (const line of lines) {
    const heading = line.match(/^(?:слайд|вариант|slide|option)\s*[1-9]\b[:.\-\s]*(.*)$/i)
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
    .split(/\n\s*===\s*\n|\n\s*(?:вариант|option|version)\s+[1-4]\b/i)
    .map((part) => asSlides(part))
    .filter((part) => part.includes('#') && part.replace(/#/g, '').trim().length > 12)
  return fallback.map((local, index) => chunks[index] || local)
}

const draftCarouselsEn = async (topic: string, keywords: string): Promise<{ texts: string[]; source: DraftSource }> => {
  const local = COPY_ANGLES.map((angle) => writeCarouselEn(topic, keywords, angle))
  const subject = topic.trim() || 'your subject'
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
              'You write social carousel copy in English. Every line is a finished sentence. Do not cut a thought off or end on a comma. Write short, in a living voice. Do not write about design, fonts, or templates. No hashtags.',
          },
          {
            role: 'user',
            content: `Subject: ${subject}\nWords to weave in: ${words}\n\nReturn exactly 4 versions. Put a line with === between versions.\nEach version is 5 slides in this shape:\n# short headline\none or two sentences\n---\n# next headline\ntext\n---\nVersion 1 is a hook. Version 2 is steps. Version 3 is a list with dashes. Version 4 is a short story.\nHeadline up to 32 characters. Under it, one or two short sentences, each up to 110 characters, and each must end with a period, question mark, or exclamation mark. Do not repeat the same sentence.`,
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

export const draftCarousels = async (
  topic: string,
  keywords: string,
  locale: Locale = 'ru',
): Promise<{ texts: string[]; source: DraftSource }> => {
  if (locale === 'en') return draftCarouselsEn(topic, keywords)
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
