import { useEffect, useMemo, useRef, useState } from 'react'
import Konva from 'konva'
import { Ellipse, Image as KonvaImage, Layer, Line, Path, Rect, Stage, Text, Transformer } from 'react-konva'
import { getAsset } from '@/database/projects'
import { containBox, coverCrop } from '@/features/carousel/fitImage'
import { blobIsVideo } from '@/features/carousel/videoClip'
import { STICKER_PATHS } from '@/features/carousel/stickers'
import { clamp } from '@/utils/helpers'
import { textureCanvas } from '@/features/carousel/textures'
import { ensureFonts } from '@/services/fonts'
import type { ImageObject, SceneObject, Slide, TextObject } from '@/types/scene'

type SlideStageProps = {
  slide: Slide
  width: number
  height: number
  zoom: number
  pan: { x: number; y: number }
  selectedIds: string[]
  mode?: 'edit' | 'export'
  showGrid?: boolean
  guides?: { x: number | null; y: number | null }
  imageSources?: Record<string, string>
  mediaKey?: string
  onStage?: (stage: Konva.Stage | null) => void
  onReady?: () => void
  onSelect?: (ids: string[]) => void
  onChange?: (object: SceneObject, commit: boolean) => void
  onReplaceImage?: (objectId: string) => void
  onZoomPan?: (zoom: number, pan: { x: number; y: number }) => void
  bleed?: number
  allowDrag?: boolean
}

type ImageStatus = 'idle' | 'loading' | 'ready' | 'error'

const mountClip = (video: HTMLVideoElement, src: string) => {
  video.muted = true
  video.defaultMuted = true
  video.volume = 0
  video.loop = true
  video.playsInline = true
  video.autoplay = true
  video.preload = 'auto'
  video.controls = false
  video.setAttribute('muted', '')
  video.setAttribute('playsinline', '')
  video.tabIndex = -1
  video.setAttribute('aria-hidden', 'true')
  video.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none'
  document.body.append(video)
  video.src = src
}

const useHtmlImage = (assetId: string | null, directSrc?: string, mediaKey?: string) => {
  const [image, setImage] = useState<HTMLImageElement | HTMLVideoElement | null>(null)
  const [status, setStatus] = useState<ImageStatus>('idle')
  useEffect(() => {
    if (!assetId && !directSrc) {
      setImage(null)
      setStatus('error')
      return
    }
    let cancelled = false
    let ownedUrl = ''
    let video: HTMLVideoElement | null = null
    const fail = () => {
      if (cancelled) return
      setImage(null)
      setStatus('error')
    }
    const applyImage = (src: string) => {
      const element = new window.Image()
      element.onload = () => {
        if (cancelled) return
        setImage(element)
        setStatus('ready')
      }
      element.onerror = fail
      element.src = src
    }
    const applyVideo = (src: string) => {
      const element = document.createElement('video')
      video = element
      if (mediaKey) element.dataset.carouselKey = mediaKey
      mountClip(element, src)
      element.onloadeddata = () => {
        if (cancelled) return
        void element.play().catch(() => undefined)
        setImage(element)
        setStatus('ready')
      }
      element.onerror = fail
    }
    setImage(null)
    setStatus('loading')
    void (async () => {
      try {
        const blob = directSrc ? await fetch(directSrc).then((response) => response.blob()) : (await getAsset(assetId ?? ''))?.blob
        if (cancelled) return
        if (!blob) {
          fail()
          return
        }
        const src = directSrc || URL.createObjectURL(blob)
        if (!directSrc) ownedUrl = src
        const head = new Uint8Array(await blob.slice(0, 32).arrayBuffer())
        if (cancelled) return
        if (blobIsVideo(blob, head)) applyVideo(src)
        else applyImage(src)
      } catch {
        fail()
      }
    })()
    return () => {
      cancelled = true
      if (video) {
        video.pause()
        video.removeAttribute('src')
        video.load()
        video.remove()
      }
      if (ownedUrl) URL.revokeObjectURL(ownedUrl)
    }
  }, [assetId, directSrc, mediaKey])
  return { image, status }
}

const placedFromCenter = (object: SceneObject): boolean =>
  object.type === 'sticker' || (object.type === 'shape' && object.shape === 'ellipse')

type NodeEvents = {
  onMouseDown: (event: Konva.KonvaEventObject<MouseEvent>) => void
  onDragStart?: (event: Konva.KonvaEventObject<DragEvent>) => void
  onDragMove: (event: Konva.KonvaEventObject<DragEvent>) => void
  onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) => void
  onTransformEnd: (event: Konva.KonvaEventObject<Event>) => void
  onTap?: (event: Konva.KonvaEventObject<Event>) => void
  onMouseEnter?: (event: Konva.KonvaEventObject<MouseEvent>) => void
  onMouseLeave?: (event: Konva.KonvaEventObject<MouseEvent>) => void
}

const SceneImage = ({
  object,
  events,
  directSrc,
  mediaKey,
  onSettle,
  allowDrag = true,
}: {
  object: ImageObject
  events?: NodeEvents
  allowDrag?: boolean
  directSrc?: string
  mediaKey?: string
  onSettle?: (objectId: string) => void
}) => {
  const { image, status } = useHtmlImage(object.assetId, directSrc, mediaKey)
  const ref = useRef<Konva.Image>(null)
  useEffect(() => {
    if (status === 'ready' || status === 'error') onSettle?.(object.id)
  }, [object.id, onSettle, status])
  const moving = image instanceof HTMLVideoElement
  useEffect(() => {
    const node = ref.current
    if (!node || !image || moving) return
    const active =
      object.filters.blur ||
      object.filters.brightness ||
      object.filters.contrast ||
      object.filters.saturation ||
      object.filters.noise
    if (active) node.cache()
    else node.clearCache()
    node.getLayer()?.batchDraw()
  }, [image, moving, object.filters, object.focusX, object.focusY])
  useEffect(() => {
    if (!moving) return
    let frame = 0
    const draw = () => {
      ref.current?.getLayer()?.batchDraw()
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [moving, image])
  if (!image) return null
  const sourceWidth = image instanceof HTMLVideoElement ? image.videoWidth : image.naturalWidth || image.width
  const sourceHeight = image instanceof HTMLVideoElement ? image.videoHeight : image.naturalHeight || image.height
  const crop = coverCrop(sourceWidth, sourceHeight, object.width, object.height, object.focusX ?? 0.5, object.focusY ?? 0.5)
  const filters = [
    object.filters.blur ? Konva.Filters.Blur : null,
    object.filters.brightness ? Konva.Filters.Brighten : null,
    object.filters.contrast ? Konva.Filters.Contrast : null,
    object.filters.saturation ? Konva.Filters.HSL : null,
    object.filters.noise ? Konva.Filters.Noise : null,
  ].filter((filter): filter is (typeof Konva.Filters)['Blur'] => Boolean(filter))
  return (
    <KonvaImage
      ref={ref}
      id={object.id}
      name="object"
      image={image}
      x={object.x}
      y={object.y}
      width={object.width}
      height={object.height}
      crop={crop ?? undefined}
      rotation={object.rotation}
      opacity={object.opacity}
      cornerRadius={object.mask === 'circle' ? Math.min(object.width, object.height) / 2 : object.cornerRadius}
      shadowColor={object.shadowColor}
      shadowBlur={object.shadowBlur}
      stroke={object.frameColor}
      strokeWidth={object.frameWidth}
      filters={moving ? [] : filters}
      blurRadius={object.filters.blur}
      brightness={object.filters.brightness}
      contrast={object.filters.contrast}
      saturation={object.filters.saturation}
      noise={object.filters.noise}
      draggable={!object.locked && allowDrag}
      listening={!object.locked}
      {...events}
    />
  )
}

const TextNode = ({ object, events, allowDrag = true }: { object: TextObject; events?: NodeEvents; allowDrag?: boolean }) => (
  <Text
    id={object.id}
    name="object"
    text={object.text}
    x={object.x}
    y={object.y}
    width={object.width}
    height={object.height}
    rotation={object.rotation}
    opacity={object.opacity}
    fontFamily={object.fontFamily}
    fontSize={object.fontSize}
    fontStyle={object.fontStyle}
    fill={object.fill || undefined}
    align={object.align}
    lineHeight={object.lineHeight}
    letterSpacing={object.letterSpacing}
    stroke={object.stroke || undefined}
    strokeWidth={object.strokeWidth}
    shadowColor={object.shadowColor || undefined}
    shadowBlur={object.shadowBlur}
    shadowOffsetX={object.shadowOffsetX}
    shadowOffsetY={object.shadowOffsetY}
    draggable={!object.locked && allowDrag}
    listening={!object.locked}
    wrap="word"
    {...events}
  />
)

const gradientPoints = (angle: number, width: number, height: number) => {
  const rad = ((angle - 90) * Math.PI) / 180
  const cx = width / 2
  const cy = height / 2
  return {
    start: { x: cx - Math.cos(rad) * cx, y: cy - Math.sin(rad) * cy },
    end: { x: cx + Math.cos(rad) * cx, y: cy + Math.sin(rad) * cy },
  }
}

export const SlideStage = ({
  slide,
  width,
  height,
  zoom,
  pan,
  selectedIds,
  mode = 'edit',
  showGrid = false,
  guides,
  imageSources,
  mediaKey,
  onStage,
  onReady,
  onSelect,
  onChange,
  onReplaceImage,
  onZoomPan,
  bleed = 80,
  allowDrag = true,
}: SlideStageProps) => {
  const transformer = useRef<Konva.Transformer>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [settledImages, setSettledImages] = useState<ReadonlySet<string>>(new Set())
  const texture = useMemo(() => textureCanvas(slide.background.texture), [slide.background.texture])
  const markImage = (objectId: string) => {
    setSettledImages((current) => {
      if (current.has(objectId)) return current
      const next = new Set(current)
      next.add(objectId)
      return next
    })
  }
  const points = slide.background.gradient
    ? gradientPoints(slide.background.gradient.angle, width, height)
    : null

  useEffect(() => {
    const families = slide.objects.flatMap((object) => (object.type === 'text' ? [object.fontFamily] : []))
    let cancelled = false
    setFontsReady(false)
    void ensureFonts(families).then(() => {
      if (cancelled) return
      setFontsReady(true)
      stageRef.current?.batchDraw()
    })
    return () => {
      cancelled = true
    }
  }, [slide])

  useEffect(() => {
    if (!onReady || !fontsReady) return
    const required = slide.objects.filter((object) => object.visible && object.type === 'image').map((object) => object.id)
    if (!required.every((objectId) => settledImages.has(objectId))) return
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => onReady())
    })
    return () => {
      cancelAnimationFrame(first)
      if (second) cancelAnimationFrame(second)
    }
  }, [fontsReady, onReady, settledImages, slide])

  useEffect(() => {
    const node = transformer.current
    const stage = stageRef.current
    if (!node || !stage || mode === 'export') return
    const selected = selectedIds
      .map((objectId) => stage.findOne(`#${objectId}`))
      .filter((item): item is Konva.Node => Boolean(item))
    node.nodes(selected)
    node.getLayer()?.batchDraw()
  }, [selectedIds, slide, mode])

  const readNode = (object: SceneObject, node: Konva.Node): SceneObject => {
    const scaleX = node.scaleX()
    const scaleY = node.scaleY()
    let x = node.x()
    let y = node.y()
    let boxWidth = Math.max(12, node.width() * Math.abs(scaleX))
    let boxHeight = Math.max(12, node.height() * Math.abs(scaleY))
    if (object.type === 'sticker' && object.sticker !== 'ring') {
      boxWidth = Math.max(12, Math.abs(scaleX) * 100)
      boxHeight = Math.max(12, Math.abs(scaleY) * 100)
      x -= boxWidth / 2
      y -= boxHeight / 2
      node.scaleX(boxWidth / 100)
      node.scaleY(boxHeight / 100)
    } else if (placedFromCenter(object)) {
      const ellipse = node as Konva.Ellipse
      boxWidth = Math.max(12, ellipse.radiusX() * 2 * Math.abs(scaleX))
      boxHeight = Math.max(12, ellipse.radiusY() * 2 * Math.abs(scaleY))
      x -= boxWidth / 2
      y -= boxHeight / 2
      node.scaleX(1)
      node.scaleY(1)
    } else {
      node.scaleX(1)
      node.scaleY(1)
    }
    const fitted = containBox(x, y, boxWidth, boxHeight, width, height)
    return { ...object, ...fitted, rotation: node.rotation() }
  }

  const holdInside = (object: SceneObject, node: Konva.Node) => {
    const boxWidth = object.width
    const boxHeight = object.height
    if (placedFromCenter(object)) {
      node.x(clamp(node.x(), boxWidth / 2, Math.max(boxWidth / 2, width - boxWidth / 2)))
      node.y(clamp(node.y(), boxHeight / 2, Math.max(boxHeight / 2, height - boxHeight / 2)))
      return
    }
    node.x(clamp(node.x(), 0, Math.max(0, width - boxWidth)))
    node.y(clamp(node.y(), 0, Math.max(0, height - boxHeight)))
  }

  return (
    <Stage
      ref={(node) => {
        stageRef.current = node
        onStage?.(node)
      }}
      width={mode === 'export' ? width : Math.max(width * zoom + bleed, 280)}
      height={mode === 'export' ? height : Math.max(height * zoom + bleed, 280)}
      scaleX={mode === 'export' ? 1 : zoom}
      scaleY={mode === 'export' ? 1 : zoom}
      x={mode === 'export' ? 0 : pan.x}
      y={mode === 'export' ? 0 : pan.y}
      onMouseDown={(event) => {
        if (event.target === event.target.getStage()) onSelect?.([])
      }}
      onWheel={(event) => {
        if (mode === 'export' || !onZoomPan) return
        event.evt.preventDefault()
        const next = Math.min(2, Math.max(0.15, zoom * (event.evt.deltaY > 0 ? 0.94 : 1.06)))
        onZoomPan(next, pan)
      }}
      draggable={false}
    >
      <Layer>
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill={slide.background.fill}
          fillLinearGradientStartPoint={points?.start}
          fillLinearGradientEndPoint={points?.end}
          fillLinearGradientColorStops={
            slide.background.gradient ? [0, slide.background.gradient.from, 1, slide.background.gradient.to] : undefined
          }
          listening={false}
        />
        {slide.objects.map((object) => {
          if (!object.visible) return null
          const common = {
            onMouseDown: (event: Konva.KonvaEventObject<MouseEvent>) => {
              event.cancelBubble = true
              const multi = event.evt.shiftKey
              if (!onSelect) return
              if (multi) {
                onSelect(selectedIds.includes(object.id) ? selectedIds.filter((item) => item !== object.id) : [...selectedIds, object.id])
              } else {
                onSelect([object.id])
              }
            },
            onDragMove: (event: Konva.KonvaEventObject<DragEvent>) => holdInside(object, event.target),
            onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) => onChange?.(readNode(object, event.target), true),
            onTransformEnd: (event: Konva.KonvaEventObject<Event>) => onChange?.(readNode(object, event.target), true),
          }
          if (object.type === 'text') return <TextNode key={object.id} object={object} events={common} allowDrag={allowDrag} />
          if (object.type === 'image') {
            const replace =
              mode === 'edit' && onReplaceImage
                ? {
                    onTap: (event: Konva.KonvaEventObject<Event>) => {
                      const node = event.target
                      const moved = Math.hypot(node.x() - object.x, node.y() - object.y) > 3
                      if (moved) return
                      onReplaceImage(object.id)
                    },
                    onClick: (event: Konva.KonvaEventObject<MouseEvent>) => {
                      const node = event.target
                      const moved = Math.hypot(node.x() - object.x, node.y() - object.y) > 3
                      if (moved) return
                      onReplaceImage(object.id)
                    },
                    onMouseEnter: (event: Konva.KonvaEventObject<MouseEvent>) => {
                      const stage = event.target.getStage()
                      if (stage) stage.container().style.cursor = 'pointer'
                    },
                    onMouseLeave: (event: Konva.KonvaEventObject<MouseEvent>) => {
                      const stage = event.target.getStage()
                      if (stage) stage.container().style.cursor = ''
                    },
                  }
                : null
            return (
              <SceneImage
                key={object.id}
                object={object}
                events={replace ? { ...common, ...replace } : common}
                directSrc={imageSources?.[object.assetId]}
                mediaKey={mediaKey}
                onSettle={markImage}
                allowDrag={allowDrag}
              />
            )
          }
          if (object.type === 'shape' && (object.shape === 'triangle' || object.shape === 'diamond')) {
            const points =
              object.shape === 'triangle'
                ? [object.width / 2, 0, object.width, object.height, 0, object.height]
                : [object.width / 2, 0, object.width, object.height / 2, object.width / 2, object.height, 0, object.height / 2]
            return (
              <Line
                key={object.id}
                id={object.id}
                name="object"
                x={object.x}
                y={object.y}
                points={points}
                closed
                rotation={object.rotation}
                fill={object.fill}
                stroke={object.stroke}
                strokeWidth={object.strokeWidth}
                opacity={object.opacity}
                draggable={!object.locked && allowDrag}
                listening={!object.locked}
                {...common}
              />
            )
          }
          if (object.type === 'shape' && object.shape === 'ellipse') {
            return (
              <Ellipse
                key={object.id}
                id={object.id}
                name="object"
                x={object.x + object.width / 2}
                y={object.y + object.height / 2}
                radiusX={object.width / 2}
                radiusY={object.height / 2}
                rotation={object.rotation}
                fill={object.fill}
                stroke={object.stroke}
                strokeWidth={object.strokeWidth}
                opacity={object.opacity}
                draggable={!object.locked && allowDrag}
                listening={!object.locked}
                {...common}
              />
            )
          }
          if (object.type === 'shape') {
            return (
              <Rect
                key={object.id}
                id={object.id}
                name="object"
                x={object.x}
                y={object.y}
                width={object.width}
                height={object.height}
                rotation={object.rotation}
                cornerRadius={object.cornerRadius}
                fill={object.fill}
                stroke={object.stroke}
                strokeWidth={object.strokeWidth}
                opacity={object.opacity}
                draggable={!object.locked && allowDrag}
                listening={!object.locked}
                {...common}
              />
            )
          }
          if (object.type === 'line') {
            return (
              <Line
                key={object.id}
                id={object.id}
                name="object"
                points={object.points}
                stroke={object.stroke}
                strokeWidth={object.strokeWidth}
                opacity={object.opacity}
                draggable={!object.locked && allowDrag}
                listening={!object.locked}
                {...common}
              />
            )
          }
          if (object.sticker === 'ring') {
            return (
              <Ellipse
                key={object.id}
                id={object.id}
                name="object"
                x={object.x + object.width / 2}
                y={object.y + object.height / 2}
                radiusX={object.width / 2}
                radiusY={object.height / 2}
                stroke={object.fill}
                strokeWidth={Math.max(4, object.width * 0.08)}
                rotation={object.rotation}
                draggable={!object.locked && allowDrag}
                listening={!object.locked}
                {...common}
              />
            )
          }
          return (
            <Path
              key={object.id}
              id={object.id}
              name="object"
              data={STICKER_PATHS[object.sticker]}
              x={object.x + object.width / 2}
              y={object.y + object.height / 2}
              offsetX={50}
              offsetY={50}
              scaleX={object.width / 100}
              scaleY={object.height / 100}
              rotation={object.rotation}
              fill={object.fill}
              draggable={!object.locked && allowDrag}
              listening={!object.locked}
              {...common}
            />
          )
        })}
        {texture && (
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            fillPatternImage={texture as unknown as HTMLImageElement}
            fillPatternRepeat="repeat"
            opacity={slide.background.textureAmount}
            listening={false}
          />
        )}
        {slide.background.tint && (
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill={slide.background.tint}
            opacity={slide.background.tintOpacity}
            listening={false}
          />
        )}
        {slide.background.gradient && points && (
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            fillLinearGradientStartPoint={points.start}
            fillLinearGradientEndPoint={points.end}
            fillLinearGradientColorStops={[0, slide.background.gradient.from, 1, slide.background.gradient.to]}
            opacity={0.55}
            listening={false}
          />
        )}
        {showGrid &&
          Array.from({ length: 12 }, (_, index) => (
            <Line
              key={`v-${index}`}
              points={[(width / 12) * index, 0, (width / 12) * index, height]}
              stroke="rgba(20,19,17,0.15)"
              strokeWidth={1}
              listening={false}
            />
          ))}
        {guides?.x !== null && guides?.x !== undefined && (
          <Line points={[guides.x, 0, guides.x, height]} stroke="#d6ff3c" strokeWidth={1} listening={false} />
        )}
        {guides?.y !== null && guides?.y !== undefined && (
          <Line points={[0, guides.y, width, guides.y]} stroke="#d6ff3c" strokeWidth={1} listening={false} />
        )}
        {mode === 'edit' && (
          <Transformer
            ref={transformer}
            rotateEnabled
            ignoreStroke
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 8 || newBox.height < 8 ? oldBox : newBox)}
          />
        )}
      </Layer>
    </Stage>
  )
}
