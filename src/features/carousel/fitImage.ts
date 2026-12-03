import { clamp } from '@/utils/helpers'

export type ImageCrop = {
  x: number
  y: number
  width: number
  height: number
}

export const coverCrop = (
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
): ImageCrop | null => {
  if (imageWidth <= 0 || imageHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) return null
  const frameRatio = frameWidth / frameHeight
  const imageRatio = imageWidth / imageHeight
  if (imageRatio > frameRatio) {
    const width = Math.min(imageWidth, imageHeight * frameRatio)
    return { x: Math.max(0, (imageWidth - width) / 2), y: 0, width, height: imageHeight }
  }
  const height = Math.min(imageHeight, imageWidth / frameRatio)
  return { x: 0, y: Math.max(0, (imageHeight - height) / 2), width: imageWidth, height }
}

export const containBox = (
  x: number,
  y: number,
  boxWidth: number,
  boxHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number; width: number; height: number } => {
  const width = Math.min(Math.max(12, boxWidth), canvasWidth)
  const height = Math.min(Math.max(12, boxHeight), canvasHeight)
  return {
    x: clamp(x, 0, Math.max(0, canvasWidth - width)),
    y: clamp(y, 0, Math.max(0, canvasHeight - height)),
    width,
    height,
  }
}
