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

export const tintPalette = (base: Palette, swatches: Swatch[]): Palette => {
  if (swatches.length < 2) return base
  const scored = swatches.map((swatch) => ({
    hex: swatch.hex,
    sat: saturation(swatch.hex),
    lum: luminance(swatch.hex),
  }))
  const accent = [...scored].sort((a, b) => b.sat - a.sat)[0]
  const dark = [...scored].sort((a, b) => a.lum - b.lum)[0]
  const light = [...scored].sort((a, b) => b.lum - a.lum)[0]
  if (!accent || !dark || !light) return base
  const bg = dark.lum < 0.4 ? dark.hex : light.lum > 0.72 ? light.hex : base.bg
  return {
    bg,
    ink: contrastText(bg),
    accent: accent.sat > 0.15 ? accent.hex : base.accent,
    muted: base.muted,
    paper: light.hex === bg ? base.paper : light.hex,
    alt: dark.hex === bg ? base.alt : dark.hex,
  }
}
