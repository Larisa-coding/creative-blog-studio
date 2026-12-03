export type ThoughtMode = 'title' | 'sentence'

const SENTENCE_END = /[.!?…]$/u

export const finishSentence = (value: string): string => {
  const clean = value.trim().replace(/[,;:—–\s]+$/u, '')
  if (!clean) return ''
  return SENTENCE_END.test(clean) ? clean : `${clean}.`
}

export const splitSentences = (text: string): string[] => {
  const parts = text.split(/(?<=[.!?…])\s+/u).map((part) => part.trim()).filter(Boolean)
  return parts.length ? parts : [text]
}

export const boxCapacity = (
  box: { width: number; height: number },
  fontSize: number,
  lineHeight: number,
  em: number,
  letterSpacing = 0,
): { lines: number; chars: number } => {
  const linePx = Math.max(1, fontSize * lineHeight)
  const lines = Math.max(1, Math.floor((box.height + 1) / linePx))
  const charPx = Math.max(1, fontSize * em + Math.max(0, letterSpacing))
  const chars = Math.max(3, Math.floor(box.width / charPx))
  return { lines, chars }
}

export const wrapsWithin = (text: string, charsPerLine: number, lines: number): boolean => {
  if (lines < 1 || charsPerLine < 1) return false
  let used = 0
  for (const row of text.split('\n')) {
    const words = row.trim().split(/\s+/).filter(Boolean)
    if (!words.length) continue
    let column = 0
    for (const word of words) {
      if (word.length > charsPerLine) return false
      if (column === 0) column = word.length
      else if (column + 1 + word.length > charsPerLine) {
        used += 1
        if (used >= lines) return false
        column = word.length
      } else column += 1 + word.length
    }
    used += 1
    if (used > lines) return false
  }
  return used <= lines
}

const fitsValue = (
  value: string,
  box: { width: number; height: number },
  fontSize: number,
  lineHeight: number,
  em: number,
  letterSpacing: number,
): boolean => {
  const { lines, chars } = boxCapacity(box, fontSize, lineHeight, em, letterSpacing)
  return wrapsWithin(value, chars, lines)
}

const keepWords = (text: string, fits: (value: string) => boolean, asSentence: boolean): string => {
  const words = text.replace(/[.!?…]+$/u, '').split(/\s+/).filter(Boolean)
  let raw = ''
  let chosen = ''
  for (const word of words) {
    const next = raw ? `${raw} ${word}` : word
    const closed = asSentence ? finishSentence(next) : next.replace(/[,;:—–]+$/u, '').trim()
    if (!closed || !fits(closed)) break
    raw = next
    chosen = closed
  }
  return chosen
}

export const fitThought = (text: string, fits: (value: string) => boolean, mode: ThoughtMode): string => {
  const trimmed = text.replace(/\r/g, '').trim()
  if (!trimmed) return ''
  if (fits(trimmed)) return mode === 'sentence' && !trimmed.includes('\n') ? finishSentence(trimmed) : trimmed
  if (trimmed.includes('\n')) {
    const rows = trimmed.split('\n').map((row) => row.trim()).filter(Boolean)
    const kept: string[] = []
    for (const row of rows) {
      const next = [...kept, row].join('\n')
      if (!fits(next)) break
      kept.push(row)
    }
    if (kept.length) return kept.join('\n')
    return fitThought(rows[0] ?? '', fits, 'sentence')
  }
  if (mode === 'title') return keepWords(trimmed, fits, false)
  const sentences = splitSentences(trimmed)
  if (sentences.length > 1) {
    let chosen = ''
    for (const sentence of sentences) {
      const next = chosen ? `${chosen} ${sentence}` : sentence
      if (!fits(next)) break
      chosen = next
    }
    if (chosen && fits(chosen)) return finishSentence(chosen)
  }
  const clauses = trimmed.split(/(?<=[,;:—–])\s+/u).map((part) => part.trim()).filter(Boolean)
  if (clauses.length > 1) {
    let raw = ''
    let chosen = ''
    for (const clause of clauses) {
      const piece = clause.replace(/[,;:—–.!?…]+$/u, '').trim()
      const next = raw ? `${raw}, ${piece}` : piece
      const closed = finishSentence(next)
      if (!closed || !fits(closed)) break
      raw = next
      chosen = closed
    }
    if (chosen && fits(chosen)) return chosen
  }
  return keepWords(trimmed, fits, true)
}

export const fitTextToBox = (input: {
  text: string
  box: { width: number; height: number }
  fontSize: number
  lineHeight: number
  em: number
  mode: ThoughtMode
  letterSpacing?: number
}): { text: string; fontSize: number } => {
  const text = input.text.trim()
  const spacing = input.letterSpacing ?? 0
  if (!text) return { text: '', fontSize: input.fontSize }
  const fitsAt = (size: number) => (value: string) => fitsValue(value, input.box, size, input.lineHeight, input.em, spacing)
  const ready = (value: string) => (input.mode === 'sentence' && !value.includes('\n') ? finishSentence(value) : value)
  const floor = input.fontSize * 0.78
  let best = { text: '', fontSize: input.fontSize, score: -1 }
  let size = input.fontSize
  while (size >= floor - 0.05) {
    const full = ready(text)
    const candidate = fitsAt(size)(full) ? full : fitThought(text, fitsAt(size), input.mode)
    if (candidate && fitsAt(size)(candidate)) {
      const score = candidate.length * 1000 - (input.fontSize - size)
      if (score > best.score) best = { text: candidate, fontSize: size, score }
      if (candidate.length >= full.length) break
    }
    size -= input.fontSize * 0.06
  }
  return { text: best.text, fontSize: best.fontSize }
}
