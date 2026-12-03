import type { EditSegment, Intensity, ThemeId, TimedWord, Transcript, WordTiming } from '@/types/reel'
import { id } from '@/utils/helpers'

export const INTENSITY = {
  gentle: { minSilence: 0.48, pad: 0.14, minClip: 1.05, maxClip: 9, breath: 0.16 },
  dynamic: { minSilence: 0.3, pad: 0.08, minClip: 0.62, maxClip: 5.5, breath: 0.1 },
  fast: { minSilence: 0.18, pad: 0.04, minClip: 0.4, maxClip: 3.4, breath: 0.06 },
} as const satisfies Record<Intensity, { minSilence: number; pad: number; minClip: number; maxClip: number; breath: number }>

const THEMES: { id: ThemeId; words: string[] }[] = [
  { id: 'money', words: ['деньг', 'цена', 'цене', 'цену', 'цены', 'скидк', 'рубл', 'доход', 'бюджет', 'дорого', 'дешев', 'оплат'] },
  { id: 'food', words: ['еда', 'рецепт', 'вкус', 'кухн', 'готов', 'завтрак', 'ужин', 'кофе', 'чай'] },
  { id: 'heart', words: ['люб', 'сердц', 'счаст', 'улыб', 'нежн', 'обним'] },
  { id: 'sport', words: ['спорт', 'тренир', 'пробеж', 'мышц', 'зал', 'фитнес'] },
  { id: 'question', words: ['почему', 'зачем', 'вопрос', 'как же', 'неужели'] },
  { id: 'alert', words: ['важно', 'ошиб', 'нельзя', 'стоп', 'осторож', 'секрет', 'вниман'] },
  { id: 'clock', words: ['час', 'минут', 'секунд', 'завтра', 'вчера', 'сейчас', 'утро', 'вечер', 'ночь'] },
  { id: 'home', words: ['квартир', 'комнат', 'уют', 'дом'] },
  { id: 'music', words: ['музык', 'песн', 'ритм', 'мелоди', 'звук'] },
  { id: 'health', words: ['здоров', 'сон', 'витамин', 'самочув'] },
  { id: 'shop', words: ['магазин', 'покуп', 'заказ', 'корзин', 'доставк'] },
  { id: 'laugh', words: ['шутк', 'смех', 'смешн', 'прикол', 'хаха', 'угар'] },
  { id: 'business', words: ['бизнес', 'клиент', 'продаж', 'бренд', 'рынок', 'прибыл', 'офер'] },
  { id: 'work', words: ['работ', 'задач', 'команд', 'офис', 'проект', 'дедлайн', 'созвон'] },
  { id: 'city', words: ['город', 'улиц', 'метро', 'москв', 'район', 'кафе'] },
  { id: 'tech', words: ['код', 'приложен', 'алгоритм', 'сервер', 'данн', 'технолог', 'ии'] },
  { id: 'nature', words: ['природ', 'лес', 'море', 'гор', 'небо', 'рассвет'] },
  { id: 'travel', words: ['путешеств', 'поезд', 'самол', 'отель', 'маршрут', 'билет', 'дорог'] },
  { id: 'study', words: ['урок', 'учеб', 'курс', 'студент', 'знан', 'разбер'] },
  { id: 'creative', words: ['дизайн', 'кадр', 'цвет', 'шрифт', 'творч', 'монтаж'] },
  { id: 'daily', words: ['привычк', 'семь', 'день'] },
  { id: 'abstract', words: ['смысл', 'идея', 'атмосфер', 'чувств', 'мысл'] },
]

export const detectTheme = (text: string): ThemeId | null => {
  const haystack = text.toLowerCase()
  let best: { id: ThemeId; score: number } | null = null
  for (const theme of THEMES) {
    const score = theme.words.reduce((sum, word) => (haystack.includes(word) ? sum + word.length : sum), 0)
    if (score > 0 && (!best || score > best.score)) best = { id: theme.id, score }
  }
  if (best) return best.id
  if (/[?？]/.test(text)) return 'question'
  if (/[!！]/.test(text)) return 'alert'
  if (/\d/.test(text)) return 'clock'
  return null
}

const clampRegion = (start: number, end: number, trimStart: number, trimEnd: number) => ({
  start: Math.max(trimStart, start),
  end: Math.min(trimEnd, end),
})

const snapToWords = (start: number, end: number, words: TimedWord[]): { start: number; end: number } => {
  const inside = words.filter((word) => word.end > start && word.start < end)
  if (!inside.length) return { start, end }
  return {
    start: Math.max(0, inside[0]!.start - 0.04),
    end: inside[inside.length - 1]!.end + 0.05,
  }
}

export const buildEditSegments = (input: {
  sourceId: string
  trimStart: number
  trimEnd: number
  speech: { start: number; end: number }[]
  transcript: Transcript | null
  intensity: Intensity
  inserts: boolean
}): EditSegment[] => {
  const config = INTENSITY[input.intensity]
  const words = input.transcript?.segments.flatMap((segment) => segment.words) ?? []
  let regions = input.speech
    .map((region) => clampRegion(region.start, region.end, input.trimStart, input.trimEnd))
    .filter((region) => region.end - region.start > 0.05)

  if (input.transcript?.segments.length) {
    regions = input.transcript.segments
      .map((segment) => clampRegion(segment.start, segment.end, input.trimStart, input.trimEnd))
      .filter((region) => region.end > region.start)
  }

  if (!regions.length) {
    return [
      {
        id: id(),
        sourceId: input.sourceId,
        start: input.trimStart,
        end: input.trimEnd,
        text: input.transcript?.text ?? '',
        words,
        kind: 'manual',
        status: 'keep',
        insert: null,
        timing: input.transcript && input.transcript.timing !== 'none' ? input.transcript.timing : 'energy',
      },
    ]
  }

  const expanded = regions.map((region) => {
    const snapped = words.length ? snapToWords(region.start, region.end, words) : region
    return clampRegion(snapped.start - config.pad, snapped.end + config.pad, input.trimStart, input.trimEnd)
  })

  const merged: { start: number; end: number }[] = []
  for (const region of expanded) {
    const prev = merged[merged.length - 1]
    const gap = prev ? region.start - prev.end : Infinity
    if (prev && (gap < config.breath || region.end - region.start < config.minClip)) {
      prev.end = Math.max(prev.end, region.end)
    } else {
      merged.push({ ...region })
    }
  }

  const pieces: { start: number; end: number }[] = []
  for (const region of merged) {
    if (region.end - region.start <= config.maxClip || !input.transcript) {
      pieces.push(region)
      continue
    }
    const sentences = input.transcript.segments.filter(
      (segment) => segment.end > region.start && segment.start < region.end,
    )
    if (sentences.length < 2) {
      pieces.push(region)
      continue
    }
    let chunkStart = region.start
    let chunkEnd = sentences[0]!.end
    for (let index = 1; index < sentences.length; index += 1) {
      const sentence = sentences[index]!
      if (sentence.end - chunkStart > config.maxClip && chunkEnd - chunkStart >= config.minClip) {
        pieces.push({ start: chunkStart, end: Math.min(region.end, chunkEnd) })
        chunkStart = sentence.start
      }
      chunkEnd = sentence.end
    }
    pieces.push({ start: chunkStart, end: region.end })
  }

  return pieces
    .filter((piece) => piece.end - piece.start >= Math.min(config.minClip, 0.35))
    .map((piece) => {
      const pieceWords = words.filter((word) => word.end > piece.start && word.start < piece.end)
      const fromWords = pieceWords.map((word) => word.text).join(' ').replace(/\s+/g, ' ').trim()
      const fromSegments =
        input.transcript?.segments
          .filter((segment) => segment.end > piece.start && segment.start < piece.end)
          .map((segment) => segment.text)
          .join(' ')
          .trim() ?? ''
      const text = fromWords || fromSegments
      const theme = input.inserts ? detectTheme(text) : null
      const duration = piece.end - piece.start
      const spoken = pieceWords.length ? pieceWords : text ? estimateWords(text, piece.start, piece.end) : []
      const timing: EditSegment['timing'] = pieceWords.some((word) => word.timing === 'word')
        ? 'word'
        : spoken.length
          ? 'estimated'
          : 'energy'
      return {
        id: id(),
        sourceId: input.sourceId,
        start: piece.start,
        end: piece.end,
        text,
        words: spoken,
        kind: text ? 'speech' : 'manual',
        status: 'keep' as const,
        insert:
          theme && duration > 1.6
            ? { offset: Math.min(0.7, duration * 0.22), duration: Math.min(1.2, Math.max(0.7, duration * 0.38)), theme }
            : null,
        timing,
      }
    })
}

export const stitchSources = (
  sources: { id: string; trimStart: number; trimEnd: number }[],
): EditSegment[] =>
  sources
    .filter((source) => source.trimEnd > source.trimStart)
    .map((source) => ({
      id: id(),
      sourceId: source.id,
      start: source.trimStart,
      end: source.trimEnd,
      text: '',
      words: [],
      kind: 'manual' as const,
      status: 'keep' as const,
      insert: null,
      timing: 'energy' as const,
    }))

export const keptSegments = (segments: EditSegment[]): EditSegment[] =>
  segments.filter((segment) => segment.status === 'keep' && segment.end > segment.start)

export const outputDuration = (segments: EditSegment[]): number =>
  keptSegments(segments).reduce((sum, segment) => sum + (segment.end - segment.start), 0)

export const moveSegment = (segments: EditSegment[], index: number, direction: -1 | 1): EditSegment[] => {
  const next = segments.slice()
  const target = index + direction
  if (!next[index] || !next[target]) return segments
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item!)
  return next
}

export type OutputHit = {
  segment: EditSegment
  sourceTime: number
  local: number
  outputStart: number
}

export const mapOutputTime = (segments: EditSegment[], time: number): OutputHit | null => {
  let cursor = 0
  for (const segment of keptSegments(segments)) {
    const duration = segment.end - segment.start
    if (time <= cursor + duration) {
      const local = Math.max(0, time - cursor)
      return { segment, sourceTime: segment.start + local, local, outputStart: cursor }
    }
    cursor += duration
  }
  return null
}

export const estimateWords = (text: string, start: number, end: number): TimedWord[] => {
  const parts = text.split(/\s+/).filter(Boolean)
  if (!parts.length || end <= start) return []
  const weights = parts.map((part) => Math.max(1, part.length))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let cursor = start
  return parts.map((part, index) => {
    const slice = ((end - start) * (weights[index] ?? 1)) / total
    const word: TimedWord = {
      text: part,
      start: cursor,
      end: index === parts.length - 1 ? end : cursor + slice,
      timing: 'estimated',
    }
    cursor = word.end
    return word
  })
}

export const alignPlainText = (
  regions: { start: number; end: number }[],
  text: string,
): { start: number; end: number; text: string; words: TimedWord[]; timing: WordTiming }[] => {
  const sentences = text
    .split(/(?<=[.!?…])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
  if (!regions.length || !sentences.length) return []
  const buckets = regions.map((region) => ({ ...region, text: '' }))
  sentences.forEach((sentence, index) => {
    const bucket = buckets[Math.min(buckets.length - 1, Math.floor((index / sentences.length) * buckets.length))]!
    bucket.text = bucket.text ? `${bucket.text} ${sentence}` : sentence
  })
  return buckets
    .filter((bucket) => bucket.text)
    .map((bucket) => ({
      ...bucket,
      words: estimateWords(bucket.text, bucket.start, bucket.end),
      timing: 'estimated' as const,
    }))
}
