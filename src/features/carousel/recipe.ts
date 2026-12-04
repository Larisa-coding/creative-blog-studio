import { boxCapacity, fitTextToBox, wrapsWithin } from '@/features/carousel/fitText'
import type { Slide, SlideBackground, StickerName, TextObject, TextRole } from '@/types/scene'
import { id } from '@/utils/helpers'

export type Density = 'airy' | 'regular' | 'tight'
export type Category =
  | 'editorial'
  | 'brutalist'
  | 'swiss'
  | 'minimal'
  | 'luxury'
  | 'fashion'
  | 'y2k'
  | 'scrapbook'
  | 'retro'
  | 'maximalism'
  | 'business'
  | 'typography'
  | 'collage'
  | 'neon'
  | 'dark'

export type Palette = {
  bg: string
  ink: string
  accent: string
  muted: string
  paper: string
  alt: string
}

export type FontSet = {
  display: string
  body: string
  mono: string
  script: string
}

type Rel = readonly [number, number, number, number]
type Token = '$bg' | '$ink' | '$accent' | '$muted' | '$paper' | '$alt' | (string & {})

export type RecipeNode =
  | { k: 'rect'; box: Rel; fill: Token; r?: number; rot?: number; op?: number; lock?: boolean }
  | { k: 'ellipse'; box: Rel; fill: Token; op?: number; lock?: boolean }
  | { k: 'line'; a: readonly [number, number]; b: readonly [number, number]; color: Token; w?: number }
  | {
      k: 'text'
      role: TextRole
      box: Rel
      face: 'display' | 'body' | 'mono' | 'script'
      size: number
      color: Token
      align?: 'left' | 'center' | 'right'
      track?: number
      style?: TextObject['fontStyle']
      line?: number
      stroke?: Token
      sw?: number
      shadow?: boolean
    }
  | { k: 'image'; box: Rel; mask?: 'none' | 'rounded' | 'circle'; frame?: Token }
  | { k: 'sticker'; sticker: StickerName; box: Rel; fill: Token; rot?: number }

export type Recipe = {
  bg: Token
  texture?: SlideBackground['texture']
  textureAmount?: number
  gradient?: { from: Token; to: Token; angle: number }
  tint?: Token
  tintOpacity?: number
  nodes: RecipeNode[]
}

export type Template = {
  id: string
  name: string
  blurb: string
  category: Category
  pro: boolean
  density: Density
  kicker: string
  palette: Palette
  fonts: FontSet
  cover: Recipe
  inner: Recipe
  end: Recipe
  side: 'left' | 'right' | null
}

export type ComposeInput = {
  role: 'cover' | 'inner' | 'end'
  kicker: string
  title: string
  subtitle: string
  body: string
  page: number
  total: number
  width: number
  height: number
  imageAssetId?: string | null
}

const colorOf = (token: Token, palette: Palette): string => {
  if (token === '$bg') return palette.bg
  if (token === '$ink') return palette.ink
  if (token === '$accent') return palette.accent
  if (token === '$muted') return palette.muted
  if (token === '$paper') return palette.paper
  if (token === '$alt') return palette.alt
  return token
}

const boxOf = (box: Rel, width: number, height: number) => ({
  x: box[0] * width,
  y: box[1] * height,
  width: box[2] * width,
  height: box[3] * height,
})

const fitPage = (
  text: string,
  box: { width: number; height: number },
  fontSize: number,
  lineHeight: number,
  em: number,
  letterSpacing: number,
) => {
  let size = fontSize
  const floor = Math.max(14, fontSize * 0.55)
  while (size > floor) {
    const { lines, chars } = boxCapacity(box, size, lineHeight, em, letterSpacing)
    if (wrapsWithin(text, chars, lines)) break
    size -= 1
  }
  return { text, fontSize: size }
}

const copyFor = (role: TextRole, input: ComposeInput, fallbackKicker: string): string => {
  if (role === 'kicker') return input.kicker || (input.role === 'cover' ? fallbackKicker : '')
  if (role === 'title') return input.title
  if (role === 'subtitle') return input.subtitle
  if (role === 'body') return input.body
  if (role === 'page') return `${String(input.page).padStart(2, '0')}  /  ${String(input.total).padStart(2, '0')}`
  return ''
}

export const composeTemplate = (template: Template, input: ComposeInput): Slide => {
  const recipe = input.role === 'cover' ? template.cover : input.role === 'end' ? template.end : template.inner
  const background: SlideBackground = {
    fill: colorOf(recipe.bg, template.palette),
    gradient: recipe.gradient
      ? {
          from: colorOf(recipe.gradient.from, template.palette),
          to: colorOf(recipe.gradient.to, template.palette),
          angle: recipe.gradient.angle,
        }
      : null,
    texture: recipe.texture ?? 'none',
    textureAmount: recipe.textureAmount ?? 0.35,
    tint: recipe.tint ? colorOf(recipe.tint, template.palette) : null,
    tintOpacity: recipe.tintOpacity ?? 0,
  }
  const objects = recipe.nodes.flatMap((node, index): Slide['objects'] => {
    if (node.k === 'text') {
      const text = copyFor(node.role, input, template.kicker)
      if (!text.trim()) return []
      const box = boxOf(node.box, input.width, input.height)
      const family = template.fonts[node.face]
      const base = node.size * input.width
      const lineHeight = node.line ?? (node.role === 'body' ? 1.35 : 1.02)
      const fitted = node.role === 'page'
        ? fitPage(text, box, base, lineHeight, node.face === 'display' ? 0.7 : 0.55, node.track ?? 0)
        : fitTextToBox({
            text,
            box,
            fontSize: base,
            lineHeight,
            letterSpacing: node.track ?? 0,
            em: node.face === 'display' || node.face === 'script' || node.role === 'title' ? 0.82 : 0.6,
            mode: node.role === 'body' || node.role === 'subtitle' ? 'sentence' : 'title',
          })
      if (!fitted.text.trim()) return []
      return [
        {
          id: id(),
          name: node.role,
          type: 'text',
          role: node.role,
          text: fitted.text,
          ...box,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          groupId: null,
          fontFamily: family,
          fontSize: fitted.fontSize,
          fontStyle: node.style ?? 'normal',
          fill: colorOf(node.color, template.palette),
          align: node.align ?? 'left',
          lineHeight: node.line ?? (node.role === 'body' ? 1.35 : 1.02),
          letterSpacing: node.track ?? 0,
          stroke: node.stroke ? colorOf(node.stroke, template.palette) : '',
          strokeWidth: node.sw ?? 0,
          shadowColor: node.shadow ? colorOf('$accent', template.palette) : '',
          shadowBlur: node.shadow ? 18 : 0,
          shadowOffsetX: 0,
          shadowOffsetY: 0,
        },
      ]
    }
    if (node.k === 'image') {
      const box = boxOf(node.box, input.width, input.height)
      if (!input.imageAssetId) {
        return [
          {
            id: id(),
            name: 'Рамка под фото',
            type: 'shape',
            shape: 'rect',
            ...box,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            groupId: 'frame',
            fill: 'rgba(0,0,0,0)',
            stroke: colorOf(node.frame ?? '$ink', template.palette),
            strokeWidth: Math.max(2, input.width * 0.004),
            cornerRadius: node.mask === 'circle' ? Math.min(box.width, box.height) / 2 : 0,
          },
        ]
      }
      return [
        {
          id: id(),
          name: 'Фото',
          type: 'image',
          assetId: input.imageAssetId,
          ...box,
          rotation: 0,
          opacity: 1,
          locked: false,
          visible: true,
          groupId: null,
          cornerRadius: node.mask === 'rounded' ? 18 : node.mask === 'circle' ? Math.min(box.width, box.height) : 0,
          mask: node.mask ?? 'none',
          frameColor: colorOf(node.frame ?? '$ink', template.palette),
          frameWidth: node.frame ? Math.max(3, input.width * 0.006) : 0,
          filters: { blur: 0, brightness: 0, contrast: 0, saturation: 0, noise: 0 },
          shadowColor: '',
          shadowBlur: 0,
        },
      ]
    }
    if (node.k === 'line') {
      const x = node.a[0] * input.width
      const y = node.a[1] * input.height
      const x2 = node.b[0] * input.width
      const y2 = node.b[1] * input.height
      return [
        {
          id: id(),
          name: `Линия ${index + 1}`,
          type: 'line',
          x: 0,
          y: 0,
          width: input.width,
          height: input.height,
          rotation: 0,
          opacity: 1,
          locked: true,
          visible: true,
          groupId: 'decor',
          points: [x, y, x2, y2],
          stroke: colorOf(node.color, template.palette),
          strokeWidth: node.w ?? Math.max(2, input.width * 0.004),
        },
      ]
    }
    if (node.k === 'sticker') {
      const box = boxOf(node.box, input.width, input.height)
      return [
        {
          id: id(),
          name: node.sticker,
          type: 'sticker',
          sticker: node.sticker,
          fill: colorOf(node.fill, template.palette),
          ...box,
          rotation: node.rot ?? 0,
          opacity: 1,
          locked: true,
          visible: true,
          groupId: 'decor',
        },
      ]
    }
    const box = boxOf(node.box, input.width, input.height)
    return [
      {
        id: id(),
        name: node.k === 'ellipse' ? 'Круг' : 'Фигура',
        type: 'shape',
        shape: node.k === 'ellipse' ? 'ellipse' : 'rect',
        fill: colorOf(node.fill, template.palette),
        stroke: '',
        strokeWidth: 0,
        cornerRadius: node.k === 'rect' ? (node.r ?? 0) : 0,
        ...box,
        rotation: node.k === 'rect' ? (node.rot ?? 0) : 0,
        opacity: node.op ?? 1,
        locked: node.lock ?? true,
        visible: true,
        groupId: 'decor',
      },
    ]
  })
  return {
    id: id(),
    name: input.role === 'cover' ? 'Обложка' : input.role === 'end' ? 'Финал' : `Слайд ${input.page}`,
    background,
    objects,
  }
}
