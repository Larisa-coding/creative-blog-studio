import { converter, formatHex } from 'culori'
import type { Palette } from '@/features/carousel/recipe'

const toRgb = converter('rgb')

export type Swatch = { hex: string; share: number }

export const extractPalette = (image: CanvasImageSource, width: number, height: number): Swatch[] => {
  const canvas = document.createElement('canvas')
  const sample = 48
  canvas.width = sample
  canvas.height = sample
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []
  context.drawImage(image, 0, 0, width, height, 0, 0, sample, sample)
  const data = context.getImageData(0, 0, sample, sample).data
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()
  for (let i = 0; i < data.length; i += 16) {
    const r = data[i] ?? 0
    const g = data[i + 1] ?? 0
    const b = data[i + 2] ?? 0
    const a = data[i + 3] ?? 0
    if (a < 200) continue
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
    bucket.count += 1
    bucket.r += r
    bucket.g += g
    bucket.b += b
    buckets.set(key, bucket)
  }
  const total = [...buckets.values()].reduce((sum, bucket) => sum + bucket.count, 0) || 1
  return [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((bucket) => {
      const rgb = toRgb({
        mode: 'rgb',
        r: bucket.r / bucket.count / 255,
        g: bucket.g / bucket.count / 255,
        b: bucket.b / bucket.count / 255,
      })
      return { hex: rgb ? formatHex(rgb) : '#888888', share: bucket.count / total }
    })
}

export const luminance = (hex: string): number => {
  const rgb = toRgb(hex)
  if (!rgb || rgb.r === undefined || rgb.g === undefined || rgb.b === undefined) return 0
  return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b
}

const toHsl = converter('hsl')

export const saturation = (hex: string): number => {
  const hsl = toHsl(hex)
  if (!hsl || !('s' in hsl) || hsl.s === undefined) return 0
  return hsl.s
}

export const contrastText = (hex: string): string => (luminance(hex) > 0.62 ? '#141311' : '#f3eee6')

const linear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

export const contrastRatio = (first: string, second: string): number => {
  const a = toRgb(first)
  const b = toRgb(second)
  if (!a || !b || a.r === undefined || b.r === undefined || a.g === undefined || b.g === undefined) return 1
  const left = 0.2126 * linear(a.r) + 0.7152 * linear(a.g) + 0.0722 * linear(a.b ?? 0)
  const right = 0.2126 * linear(b.r) + 0.7152 * linear(b.g) + 0.0722 * linear(b.b ?? 0)
  const [high, low] = left > right ? [left, right] : [right, left]
  return (high + 0.05) / (low + 0.05)
}

export const readableFill = (fill: string, surface: string): string =>
  contrastRatio(fill, surface) >= 3 ? fill : contrastText(surface)

export const tintPalette = (base: Palette, swatches: Swatch[]): Palette => {
  const accent = [...swatches].sort((a, b) => saturation(b.hex) - saturation(a.hex))[0]
  if (!accent || saturation(accent.hex) < 0.2) return base
  if (contrastRatio(accent.hex, base.bg) < 3 || contrastRatio(accent.hex, base.paper) < 3) return base
  return { ...base, accent: accent.hex }
}
