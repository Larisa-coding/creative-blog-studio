import { INSERT_EN } from '@/i18n/catalogEn'
import { currentLocale } from '@/i18n/locale'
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
  money: 'Деньги',
  food: 'Еда',
  heart: 'Тепло',
  sport: 'Движение',
  question: 'Вопрос',
  alert: 'Важно',
  clock: 'Время',
  home: 'Дом',
  music: 'Ритм',
  health: 'Забота',
  shop: 'Покупка',
  laugh: 'Шутка',
}

export const insertLabel = (theme: ThemeId): string => (currentLocale() === 'en' ? INSERT_EN[theme] : INSERT_LABELS[theme])

const paintLabel = (context: CanvasRenderingContext2D, theme: ThemeId, width: number, height: number) => {
  const text = insertLabel(theme)
  context.font = `700 ${Math.round(width * 0.045)}px "Unbounded", sans-serif`
  const boxWidth = Math.min(width * 0.78, context.measureText(text).width + width * 0.08)
  context.fillStyle = '#141311'
  context.fillRect(width * 0.07, height * 0.08, boxWidth, height * 0.07)
  context.fillStyle = '#d6ff3c'
  context.fillText(text, width * 0.1, height * 0.128)
}

const scene = (context: CanvasRenderingContext2D, theme: ThemeId, width: number, height: number, time: number) => {
  const pulse = 0.5 + 0.5 * Math.sin(time * 3)
  if (theme === 'city') {
    for (let index = 0; index < 7; index += 1) {
      const bx = width * (0.08 + index * 0.12)
      const bh = height * (0.22 + ((index * 17) % 5) * 0.06)
      context.strokeRect(bx, height * 0.72 - bh, width * 0.08, bh)
    }
    return
  }
  if (theme === 'tech') {
    for (let row = 0; row < 10; row += 1) {
      context.beginPath()
      context.moveTo(0, row * (height / 10))
      context.lineTo(width, row * (height / 10) + Math.sin(time * 2 + row) * 18)
      context.stroke()
    }
    return
  }
  if (theme === 'nature') {
    context.fillStyle = '#1d3b2a'
    context.fillRect(0, height * 0.62, width, height * 0.38)
    context.strokeStyle = '#d6ff3c'
    context.beginPath()
    context.arc(width * 0.74, height * 0.28, width * 0.08, 0, Math.PI * 2)
    context.stroke()
    return
  }
  if (theme === 'travel') {
    context.beginPath()
    context.moveTo(0, height * 0.72)
    context.quadraticCurveTo(width * 0.5, height * (0.5 + pulse * 0.08), width, height * 0.6)
    context.stroke()
    return
  }
  if (theme === 'business' || theme === 'work') {
    context.fillStyle = '#d6ff3c'
    const bars = theme === 'work' ? [0.28, 0.46, 0.62, 0.38] : [0.22, 0.48, 0.34, 0.58]
    bars.forEach((amount, index) => {
      const bar = amount * height * (0.7 + pulse * 0.3)
      context.fillRect(width * (0.16 + index * 0.18), height * 0.72 - bar, width * 0.1, bar)
    })
    return
  }
  if (theme === 'money') {
    context.beginPath()
    context.arc(width * 0.5, height * 0.48, width * 0.18, 0, Math.PI * 2)
    context.stroke()
    context.beginPath()
    context.moveTo(width * 0.42, height * 0.62)
    context.lineTo(width * 0.5, height * 0.34)
    context.lineTo(width * 0.58, height * 0.62)
    context.stroke()
    return
  }
  if (theme === 'food') {
    context.beginPath()
    context.ellipse(width * 0.5, height * 0.52, width * 0.22, height * 0.08, 0, 0, Math.PI * 2)
    context.stroke()
    context.beginPath()
    context.moveTo(width * 0.42, height * 0.4)
    context.quadraticCurveTo(width * 0.46, height * (0.28 - pulse * 0.04), width * 0.4, height * 0.24)
    context.moveTo(width * 0.58, height * 0.4)
    context.quadraticCurveTo(width * 0.54, height * (0.26 - pulse * 0.04), width * 0.6, height * 0.22)
    context.stroke()
    return
  }
  if (theme === 'heart') {
    context.beginPath()
    context.moveTo(width * 0.5, height * 0.62)
    context.bezierCurveTo(width * 0.12, height * 0.42, width * 0.28, height * 0.24, width * 0.5, height * 0.38)
    context.bezierCurveTo(width * 0.72, height * 0.24, width * 0.88, height * 0.42, width * 0.5, height * 0.62)
    context.stroke()
    return
  }
  if (theme === 'sport') {
    context.beginPath()
    context.moveTo(width * 0.58, height * 0.22)
    context.lineTo(width * 0.34, height * 0.5)
    context.lineTo(width * 0.5, height * 0.5)
    context.lineTo(width * 0.38, height * 0.76)
    context.lineTo(width * 0.68, height * 0.42)
    context.lineTo(width * 0.5, height * 0.42)
    context.closePath()
    context.stroke()
    return
  }
  if (theme === 'question') {
    context.font = `700 ${Math.round(width * 0.42)}px "Unbounded", sans-serif`
    context.fillStyle = '#d6ff3c'
    context.fillText('?', width * 0.34, height * 0.68)
    return
  }
  if (theme === 'alert') {
    context.beginPath()
    context.moveTo(width * 0.5, height * 0.24)
    context.lineTo(width * 0.8, height * 0.7)
    context.lineTo(width * 0.2, height * 0.7)
    context.closePath()
    context.stroke()
    context.fillStyle = '#d6ff3c'
    context.fillRect(width * 0.48, height * 0.4, width * 0.04, height * 0.14)
    return
  }
  if (theme === 'clock') {
    context.beginPath()
    context.arc(width * 0.5, height * 0.48, width * 0.18, 0, Math.PI * 2)
    context.moveTo(width * 0.5, height * 0.48)
    context.lineTo(width * 0.5, height * 0.34)
    context.moveTo(width * 0.5, height * 0.48)
    context.lineTo(width * (0.5 + Math.cos(time) * 0.1), height * (0.48 + Math.sin(time) * 0.08))
    context.stroke()
    return
  }
  if (theme === 'home') {
    context.beginPath()
    context.moveTo(width * 0.24, height * 0.5)
    context.lineTo(width * 0.5, height * 0.3)
    context.lineTo(width * 0.76, height * 0.5)
    context.lineTo(width * 0.68, height * 0.5)
    context.lineTo(width * 0.68, height * 0.72)
    context.lineTo(width * 0.32, height * 0.72)
    context.lineTo(width * 0.32, height * 0.5)
    context.closePath()
    context.stroke()
    return
  }
  if (theme === 'music') {
    context.fillStyle = '#d6ff3c'
    for (let index = 0; index < 8; index += 1) {
      const bar = (0.2 + 0.7 * Math.abs(Math.sin(time * 4 + index))) * height * 0.28
      context.fillRect(width * (0.16 + index * 0.08), height * 0.62 - bar, width * 0.045, bar)
    }
    return
  }
  if (theme === 'health') {
    context.fillStyle = '#d6ff3c'
    context.fillRect(width * 0.44, height * 0.32, width * 0.12, height * 0.28)
    context.fillRect(width * 0.34, height * 0.42, width * 0.32, height * 0.08)
    return
  }
  if (theme === 'shop') {
    context.strokeRect(width * 0.32, height * 0.38, width * 0.36, height * 0.28)
    context.beginPath()
    context.arc(width * 0.42, height * 0.36, width * 0.06, Math.PI, 0)
    context.arc(width * 0.58, height * 0.36, width * 0.06, Math.PI, 0)
    context.stroke()
    return
  }
  if (theme === 'laugh') {
    context.beginPath()
    context.arc(width * 0.5, height * 0.46, width * 0.16, 0, Math.PI * 2)
    context.moveTo(width * 0.4, height * 0.5)
    context.quadraticCurveTo(width * 0.5, height * 0.6, width * 0.6, height * 0.5)
    context.moveTo(width * 0.43, height * 0.42)
    context.lineTo(width * 0.46, height * 0.42)
    context.moveTo(width * 0.54, height * 0.42)
    context.lineTo(width * 0.57, height * 0.42)
    context.stroke()
    return
  }
  if (theme === 'study') {
    context.strokeRect(width * 0.28, height * 0.3, width * 0.44, height * 0.34)
    for (let line = 0; line < 4; line += 1) {
      context.beginPath()
      context.moveTo(width * 0.34, height * (0.38 + line * 0.06))
      context.lineTo(width * 0.66, height * (0.38 + line * 0.06))
      context.stroke()
    }
    return
  }
  if (theme === 'creative') {
    context.strokeRect(width * 0.22, height * 0.28, width * 0.4, height * 0.32)
    context.strokeRect(width * 0.38, height * 0.4, width * 0.4, height * 0.28)
    return
  }
  if (theme === 'daily') {
    context.beginPath()
    context.arc(width * 0.5, height * 0.46, width * 0.1, 0, Math.PI * 2)
    for (let ray = 0; ray < 8; ray += 1) {
      const angle = (ray / 8) * Math.PI * 2 + time
      context.moveTo(width * 0.5 + Math.cos(angle) * width * 0.16, height * 0.46 + Math.sin(angle) * width * 0.16)
      context.lineTo(width * 0.5 + Math.cos(angle) * width * 0.24, height * 0.46 + Math.sin(angle) * width * 0.24)
    }
    context.stroke()
    return
  }
  context.beginPath()
  context.arc(width * 0.42, height * 0.46, width * 0.14, 0, Math.PI * 2)
  context.arc(width * 0.58 + Math.sin(time) * 12, height * 0.5, width * 0.1, 0, Math.PI * 2)
  context.stroke()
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
  context.strokeStyle = '#d6ff3c'
  context.lineWidth = Math.max(3, width * 0.008)
  context.lineJoin = 'round'
  context.lineCap = 'round'
  scene(context, theme, width, height, time)
  paintLabel(context, theme, width, height)
  context.restore()
}
