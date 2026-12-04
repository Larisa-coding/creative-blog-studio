import type { TextureId } from '@/types/scene'

const cache = new Map<string, HTMLCanvasElement>()

export const textureCanvas = (texture: TextureId): HTMLCanvasElement | null => {
  if (texture === 'none' || typeof document === 'undefined') return null
  const cached = cache.get(texture)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 180
  canvas.height = 180
  const context = canvas.getContext('2d')
  if (!context) return null
  const image = context.createImageData(canvas.width, canvas.height)
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const index = (y * canvas.width + x) * 4
      if (texture === 'halftone') {
        const on = (x % 10 < 5) && (y % 10 < 5)
        image.data[index] = 0
        image.data[index + 1] = 0
        image.data[index + 2] = 0
        image.data[index + 3] = on ? 210 : 0
      } else if (texture === 'paper') {
        const noise = 180 + Math.random() * 50
        image.data[index] = noise
        image.data[index + 1] = noise - 8
        image.data[index + 2] = noise - 20
        image.data[index + 3] = 255
      } else {
        const alpha = texture === 'film' ? 40 : texture === 'noise' ? 70 : 50
        const value = Math.random() * 255
        image.data[index] = value
        image.data[index + 1] = value
        image.data[index + 2] = value
        image.data[index + 3] = Math.random() * alpha
      }
    }
  }
  context.putImageData(image, 0, 0)
  cache.set(texture, canvas)
  return canvas
}
