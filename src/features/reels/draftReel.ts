import { localReelEn } from '@/features/carousel/copywriteEn'
import type { Locale } from '@/i18n/locale'

export type ReelCopy = {
  hook: string
  lines: string[]
  endLine: string
  source: 'model' | 'device'
}

const tidy = (value: string): string => value.replace(/\s+/g, ' ').trim()

const localReel = (topic: string, keywords: string): ReelCopy => {
  const subject = tidy(topic) || 'этот ролик'
  const words = keywords
    .split(/[,;|\n]/)
    .map((part) => tidy(part))
    .filter((part) => part.length > 1)
  const first = words[0] || 'первый шаг'
  const second = words[1] || 'пауза'
  return {
    hook: `${subject}: начните с ${first}`,
    lines: [
      `${subject} становится понятнее, когда ${first} назван сразу.`,
      `Дальше держите ${second}, иначе мысль распадается на середине.`,
      `Закончите одной фразой, которую можно повторить своими словами.`,
    ],
    endLine: `Заберите себе: ${first}, затем ${second}.`,
    source: 'device',
  }
}

const field = (content: string, label: string): string => {
  const match = content.match(new RegExp(`^${label}:\\s*(.+)$`, 'im'))
  return tidy(match?.[1] ?? '')
}

export const parseReelCopy = (content: string, fallback: ReelCopy): ReelCopy => {
  const hook = field(content, 'крючок') || field(content, 'HOOK')
  const endLine = field(content, 'финал') || field(content, 'END')
  const spoken = content
    .split('\n')
    .filter((line) => /^(?:строка|line):/i.test(line.trim()))
    .map((line) => tidy(line.replace(/^(?:строка|line):\s*/i, '')))
    .filter(Boolean)
    .slice(0, 4)
  if (!hook || spoken.length < 2) return fallback
  return { hook, lines: spoken, endLine: endLine || fallback.endLine, source: 'model' }
}

const draftReelCopyEn = async (topic: string, keywords: string): Promise<ReelCopy> => {
  const local = localReelEn(topic, keywords)
  const subject = tidy(topic) || 'this reel'
  const words = tidy(keywords) || subject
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
              'You write the spoken text of a short vertical video in English. Living sentences, the way a person talks on camera. No hashtags.',
          },
          {
            role: 'user',
            content: `Subject: ${subject}\nWords: ${words}\n\nReturn exactly these lines:\nHOOK: a phrase up to 42 characters\nLINE: one sentence for a subtitle\nLINE: one sentence\nLINE: one sentence\nEND: a last phrase up to 64 characters`,
          },
        ],
      }),
    })
    if (!response.ok) return local
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string') return local
    return parseReelCopy(content, local)
  } catch {
    return local
  } finally {
    window.clearTimeout(timer)
  }
}

export const draftReelCopy = async (topic: string, keywords: string, locale: Locale = 'ru'): Promise<ReelCopy> => {
  if (locale === 'en') return draftReelCopyEn(topic, keywords)
  const local = localReel(topic, keywords)
  const subject = tidy(topic) || 'этот ролик'
  const words = tidy(keywords) || subject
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
              'Ты пишешь текст короткого вертикального ролика по-русски. Живые предложения, как человек говорит в кадре. Без хештегов и без английского.',
          },
          {
            role: 'user',
            content: `Тема: ${subject}\nСлова: ${words}\n\nВерни ровно такие строки:\nКРЮЧОК: фраза до 42 знаков\nСТРОКА: одно предложение для субтитра\nСТРОКА: одно предложение\nСТРОКА: одно предложение\nФИНАЛ: последняя фраза до 64 знаков`,
          },
        ],
      }),
    })
    if (!response.ok) return local
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string') return local
    return parseReelCopy(content, local)
  } catch {
    return local
  } finally {
    window.clearTimeout(timer)
  }
}
