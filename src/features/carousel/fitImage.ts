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
    const x = Math.max(0, (imageWidth - width) / 2)
    return { x, y: 0, width, height: imageHeight }
  }
  const height = Math.min(imageHeight, imageWidth / frameRatio)
  const y = Math.max(0, (imageHeight - height) / 2)
  return { x: 0, y, width: imageWidth, height }
}
