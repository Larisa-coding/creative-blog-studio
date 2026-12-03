export type TextureId = 'none' | 'grain' | 'paper' | 'halftone' | 'film' | 'noise'

export type TextRole = 'kicker' | 'title' | 'subtitle' | 'body' | 'page' | 'free'

export type SceneObjectBase = {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  locked: boolean
  visible: boolean
  groupId: string | null
}

export type TextObject = SceneObjectBase & {
  type: 'text'
  role: TextRole
  text: string
  fontFamily: string
  fontSize: number
  fontStyle: 'normal' | 'italic' | 'bold' | 'italic bold'
  fill: string
  align: 'left' | 'center' | 'right'
  lineHeight: number
  letterSpacing: number
  stroke: string
  strokeWidth: number
  shadowColor: string
  shadowBlur: number
  shadowOffsetX: number
  shadowOffsetY: number
}

export type ImageFilters = {
  blur: number
  brightness: number
  contrast: number
  saturation: number
  noise: number
}

export type ImageObject = SceneObjectBase & {
  type: 'image'
  assetId: string
  cornerRadius: number
  mask: 'none' | 'rounded' | 'circle'
  frameColor: string
  frameWidth: number
  filters: ImageFilters
  shadowColor: string
  shadowBlur: number
  focusX?: number
  focusY?: number
}

export type ShapeObject = SceneObjectBase & {
  type: 'shape'
  shape: 'rect' | 'ellipse' | 'triangle' | 'diamond'
  fill: string
  stroke: string
  strokeWidth: number
  cornerRadius: number
}

export type LineObject = SceneObjectBase & {
  type: 'line'
  points: number[]
  stroke: string
  strokeWidth: number
}

export type StickerName =
  | 'star'
  | 'arrow'
  | 'cross'
  | 'tape'
  | 'burst'
  | 'ring'
  | 'heart'
  | 'bolt'
  | 'spark'
  | 'flower'
  | 'check'
  | 'drop'

export type StickerObject = SceneObjectBase & {
  type: 'sticker'
  sticker: StickerName
  fill: string
}

export type SceneObject = TextObject | ImageObject | ShapeObject | LineObject | StickerObject

export type SlideBackground = {
  fill: string
  gradient: { from: string; to: string; angle: number } | null
  texture: TextureId
  textureAmount: number
  tint: string | null
  tintOpacity: number
}

export type Slide = {
  id: string
  name: string
  background: SlideBackground
  objects: SceneObject[]
}

export type SourceBlock = {
  id: string
  kind: 'heading' | 'subheading' | 'paragraph' | 'list' | 'quote' | 'link'
  text: string
  emphasis: boolean
}

export type SourceSlide = {
  id: string
  blocks: SourceBlock[]
}

export type CarouselPalette = {
  bg: string
  ink: string
  accent: string
  muted: string
  paper: string
  alt: string
}

export type CarouselDocument = {
  version: 1
  formatId: string
  width: number
  height: number
  templateId: string
  sourceRaw: string
  sourceSlides: SourceSlide[]
  slides: Slide[]
  coverPhoto?: boolean
  palette?: CarouselPalette | null
}

export const emptyFilters = (): ImageFilters => ({
  blur: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  noise: 0,
})
