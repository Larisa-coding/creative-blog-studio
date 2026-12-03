export type SubtitlePosition = 'bottom' | 'center' | 'top'
export type SubtitleAnimation = 'none' | 'pop' | 'fade' | 'rise' | 'slam' | 'type' | 'single'

export type SubtitleStyle = {
  id: string
  name: string
  pro: boolean
  font: string
  weight: number
  sizeRatio: number
  tracking: number
  uppercase: boolean
  maxLines: number
  align: 'left' | 'center'
  color: string
  activeColor: string
  stroke: string
  strokeWidth: number
  background: string
  padX: number
  padY: number
  radius: number
  shadow: string
  animation: SubtitleAnimation
  anchor: number
}

export const SUBTITLE_STYLES: SubtitleStyle[] = [
  { id: 'lower-classic', name: 'Нижняя строка', pro: false, font: 'Manrope', weight: 700, sizeRatio: 0.048, tracking: 0, uppercase: false, maxLines: 2, align: 'center', color: '#f4efe6', activeColor: '#d6ff3c', stroke: '#141311', strokeWidth: 6, background: '', padX: 0, padY: 0, radius: 0, shadow: '', animation: 'none', anchor: 0.78 },
  { id: 'karaoke-pop', name: 'Караоке', pro: false, font: 'Unbounded', weight: 700, sizeRatio: 0.052, tracking: -0.5, uppercase: false, maxLines: 2, align: 'center', color: '#f4efe6', activeColor: '#ff3b1a', stroke: '#141311', strokeWidth: 5, background: '', padX: 0, padY: 0, radius: 0, shadow: '', animation: 'pop', anchor: 0.74 },
  { id: 'center-block', name: 'Плашка', pro: false, font: 'Manrope', weight: 700, sizeRatio: 0.044, tracking: 0, uppercase: false, maxLines: 2, align: 'center', color: '#141311', activeColor: '#ff3b1a', stroke: '', strokeWidth: 0, background: '#f3eee6', padX: 18, padY: 12, radius: 2, shadow: '', animation: 'fade', anchor: 0.72 },
  { id: 'outline-poster', name: 'Плакат', pro: false, font: 'Unbounded', weight: 700, sizeRatio: 0.07, tracking: -1, uppercase: true, maxLines: 2, align: 'center', color: 'rgba(0,0,0,0)', activeColor: '#d6ff3c', stroke: '#f4efe6', strokeWidth: 2, background: '', padX: 0, padY: 0, radius: 0, shadow: '', animation: 'slam', anchor: 0.62 },
  { id: 'editorial-serif', name: 'Журнал', pro: true, font: 'Literata', weight: 500, sizeRatio: 0.042, tracking: 0, uppercase: false, maxLines: 2, align: 'left', color: '#f3eee6', activeColor: '#f3eee6', stroke: '', strokeWidth: 0, background: '', padX: 0, padY: 0, radius: 0, shadow: '0 8px 24px rgba(0,0,0,.45)', animation: 'fade', anchor: 0.8 },
  { id: 'brutal-stamp', name: 'Штамп', pro: true, font: 'Russo One', weight: 400, sizeRatio: 0.05, tracking: 1, uppercase: true, maxLines: 2, align: 'left', color: '#141311', activeColor: '#141311', stroke: '', strokeWidth: 0, background: '#d6ff3c', padX: 14, padY: 8, radius: 0, shadow: '', animation: 'slam', anchor: 0.7 },
  { id: 'neon-glow', name: 'Неон', pro: true, font: 'Exo 2', weight: 700, sizeRatio: 0.05, tracking: 1, uppercase: true, maxLines: 2, align: 'center', color: '#d6ff3c', activeColor: '#ffffff', stroke: '', strokeWidth: 0, background: '', padX: 0, padY: 0, radius: 0, shadow: '0 0 18px #d6ff3c', animation: 'pop', anchor: 0.66 },
  { id: 'soft-pill', name: 'Мягкая строка', pro: true, font: 'Nunito', weight: 800, sizeRatio: 0.046, tracking: 0, uppercase: false, maxLines: 2, align: 'center', color: '#1c1b19', activeColor: '#ff3b1a', stroke: '', strokeWidth: 0, background: '#f7f1e8', padX: 16, padY: 10, radius: 18, shadow: '', animation: 'rise', anchor: 0.76 },
  { id: 'mono-type', name: 'Машинка', pro: true, font: 'JetBrains Mono', weight: 500, sizeRatio: 0.036, tracking: 0, uppercase: false, maxLines: 3, align: 'left', color: '#d6ff3c', activeColor: '#f4efe6', stroke: '', strokeWidth: 0, background: '#141311', padX: 12, padY: 10, radius: 0, shadow: '', animation: 'type', anchor: 0.74 },
  { id: 'magazine', name: 'Полоса', pro: true, font: 'Playfair Display', weight: 600, sizeRatio: 0.048, tracking: 0, uppercase: false, maxLines: 2, align: 'center', color: '#f4efe6', activeColor: '#c6a27a', stroke: '', strokeWidth: 0, background: '', padX: 0, padY: 0, radius: 0, shadow: '', animation: 'fade', anchor: 0.8 },
  { id: 'single-word', name: 'Одно слово', pro: true, font: 'Unbounded', weight: 700, sizeRatio: 0.09, tracking: -1, uppercase: true, maxLines: 1, align: 'center', color: '#f4efe6', activeColor: '#ff3b1a', stroke: '#141311', strokeWidth: 8, background: '', padX: 0, padY: 0, radius: 0, shadow: '', animation: 'single', anchor: 0.48 },
  { id: 'stack-bars', name: 'Планки', pro: true, font: 'Oswald', weight: 600, sizeRatio: 0.05, tracking: 0.5, uppercase: true, maxLines: 3, align: 'center', color: '#141311', activeColor: '#141311', stroke: '', strokeWidth: 0, background: '#f3eee6', padX: 10, padY: 4, radius: 0, shadow: '', animation: 'rise', anchor: 0.7 },
]

export const subtitleById = (styleId: string): SubtitleStyle =>
  SUBTITLE_STYLES.find((style) => style.id === styleId) ?? SUBTITLE_STYLES[0]!

export type LaidWord = {
  text: string
  x: number
  y: number
  size: number
  opacity: number
  scale: number
  active: boolean
  width: number
}

export type LaidLine = { words: LaidWord[]; width: number; y: number; background: boolean }

const measure = (context: CanvasRenderingContext2D | null, text: string, size: number, family: string, weight: number) => {
  if (!context) return text.length * size * 0.55
  context.font = `${weight} ${size}px "${family}", sans-serif`
  return context.measureText(text).width
}

export const layoutSubtitle = (input: {
  words: { text: string; start: number; end: number }[]
  time: number
  width: number
  height: number
  style: SubtitleStyle
  position: SubtitlePosition
  maxLines: number
  context?: CanvasRenderingContext2D | null
}): LaidLine[] => {
  const style = input.style
  const size = Math.max(16, input.width * style.sizeRatio)
  const visible = input.words.filter((word) => {
    if (style.animation === 'type' || style.animation === 'single') return word.start <= input.time + 0.02
    return word.end >= input.time - 1.4 && word.start <= input.time + 1.4
  })
  const pool = style.animation === 'single' ? visible.slice(-1) : visible.slice(-12)
  if (!pool.length) return []
  const maxWidth = input.width * (style.align === 'left' ? 0.78 : 0.86)
  const lines: { text: string; start: number; end: number }[][] = []
  let line: { text: string; start: number; end: number }[] = []
  let lineWidth = 0
  for (const word of pool) {
    const label = style.uppercase ? word.text.toUpperCase() : word.text
    const wordWidth = measure(input.context ?? null, label, size, style.font, style.weight)
    const gap = line.length ? size * 0.28 : 0
    if (line.length && lineWidth + gap + wordWidth > maxWidth) {
      lines.push(line)
      line = []
      lineWidth = 0
    }
    line.push({ text: label, start: word.start, end: word.end })
    lineWidth += gap + wordWidth
  }
  if (line.length) lines.push(line)
  const shown = lines.slice(-Math.max(1, Math.min(style.maxLines, input.maxLines)))
  const anchor = input.position === 'top' ? 0.16 : input.position === 'center' ? 0.46 : style.anchor
  const baseY = input.height * anchor
  return shown.map((words, lineIndex) => {
    const widths = words.map((word) => measure(input.context ?? null, word.text, size, style.font, style.weight))
    const gap = size * 0.28
    const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, words.length - 1)
    let x = style.align === 'left' ? input.width * 0.08 : (input.width - total) / 2
    const y = baseY + lineIndex * size * 1.25
    return {
      background: Boolean(style.background),
      width: total,
      y,
      words: words.map((word, index) => {
        const active = input.time >= word.start && input.time < word.end
        const age = input.time - word.start
        let opacity = 1
        let scale = 1
        if (style.animation === 'fade') opacity = Math.min(1, Math.max(0, age / 0.12))
        if (style.animation === 'rise') {
          opacity = Math.min(1, Math.max(0, age / 0.16))
          scale = 0.92 + 0.08 * opacity
        }
        if (style.animation === 'pop' && active) scale = 1.12
        if (style.animation === 'slam') scale = active ? 1.06 : 1
        if (style.animation === 'type') opacity = age > -0.02 ? 1 : 0
        if (style.animation === 'single') scale = 1
        const placed: LaidWord = {
          text: word.text,
          x,
          y,
          size,
          opacity,
          scale,
          active,
          width: widths[index] ?? 0,
        }
        x += (widths[index] ?? 0) + gap
        return placed
      }),
    }
  })
}
