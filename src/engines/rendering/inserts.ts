import type { ThemeId } from '@/types/reel'

export const INSERT_LABELS: Record<ThemeId, string> = {
  business: 'Бизнес',
  work: 'Работа',
  city: 'Город',
  tech: 'Технологии',
  nature: 'Природа',
  travel: 'Дорога',
  study: 'Учёба',
  creative: 'Кадр',
  daily: 'День',
  abstract: 'Смысл',
}

export const drawInsert = (
  context: CanvasRenderingContext2D,
  theme: ThemeId,
  width: number,
  height: number,
  time: number,
): void => {
  context.save()
  context.fillStyle = '#141311'
  context.fillRect(0, 0, width, height)
  const shift = (time * 40) % width
  context.strokeStyle = '#d6ff3c'
  context.lineWidth = 2
  if (theme === 'city') {
    context.beginPath()
    for (let x = 0; x < 8; x += 1) {
      const bx = ((x / 8) * width + shift) % width
      context.strokeRect(bx, height * 0.35, width * 0.08, height * 0.4)
    }
  } else if (theme === 'tech') {
    for (let y = 0; y < 12; y += 1) {
      context.beginPath()
      context.moveTo(0, y * (height / 12))
      context.lineTo(width, y * (height / 12) + Math.sin(time * 2 + y) * 12)
      context.stroke()
    }
  } else if (theme === 'nature') {
    context.fillStyle = '#1d3b2a'
    context.fillRect(0, height * 0.62, width, height * 0.38)
    context.strokeStyle = '#d6ff3c'
    context.beginPath()
    context.arc(width * 0.75, height * 0.28, width * 0.08, 0, Math.PI * 2)
    context.stroke()
  } else if (theme === 'travel') {
    context.beginPath()
    context.moveTo(0, height * 0.7)
    context.lineTo(width, height * 0.55 + Math.sin(time) * 10)
    context.stroke()
  } else if (theme === 'business' || theme === 'work') {
    context.fillStyle = '#d6ff3c'
    const bar = (0.3 + 0.5 * Math.abs(Math.sin(time))) * height * 0.4
    context.fillRect(width * 0.2, height * 0.6 - bar, width * 0.12, bar)
    context.fillRect(width * 0.42, height * 0.42, width * 0.12, height * 0.18)
    context.fillRect(width * 0.64, height * 0.5, width * 0.12, height * 0.1)
  } else {
    context.beginPath()
    context.arc(width / 2 + Math.sin(time) * 30, height / 2, width * 0.16, 0, Math.PI * 2)
    context.stroke()
  }
  context.fillStyle = '#141311'
  context.fillRect(width * 0.07, height * 0.08, width * 0.42, height * 0.07)
  context.fillStyle = '#d6ff3c'
  context.font = `700 ${Math.round(width * 0.04)}px "Unbounded", sans-serif`
  context.fillText(INSERT_LABELS[theme], width * 0.09, height * 0.125)
  context.restore()
}
