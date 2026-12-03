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
  focusX = 0.5,
  focusY = 0.5,
): ImageCrop | null => {
  if (imageWidth <= 0 || imageHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) return null
  const frameRatio = frameWidth / frameHeight
  const imageRatio = imageWidth / imageHeight
  const focusAcross = clamp(focusX, 0, 1)
  const focusDown = clamp(focusY, 0, 1)
  if (imageRatio > frameRatio) {
    const width = Math.min(imageWidth, imageHeight * frameRatio)
    const maxX = Math.max(0, imageWidth - width)
    return { x: clamp(focusAcross * imageWidth - width / 2, 0, maxX), y: 0, width, height: imageHeight }
  }
  const height = Math.min(imageHeight, imageWidth / frameRatio)
  const maxY = Math.max(0, imageHeight - height)
  return { x: 0, y: clamp(focusDown * imageHeight - height / 2, 0, maxY), width: imageWidth, height }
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
