import type { SourceBlock, SourceSlide } from '@/types/scene'

export type { SourceBlock, SourceSlide }

const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2)}`

const stripEmphasis = (text: string): { text: string; emphasis: boolean } => {
  const emphasis = text.includes('**')
  return { text: text.replace(/\*\*/g, '').trim(), emphasis }
}

const linkMatch = (line: string): { text: string } | null => {
  const md = line.match(/^\[(.+?)\]\((https?:\/\/[^\s)]+)\)$/)
  if (md) return { text: `${md[1]} — ${md[2]}` }
  if (/^https?:\/\/\S+$/.test(line)) return { text: line }
  return null
}

export const parseSource = (raw: string): SourceBlock[] => {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const blocks: SourceBlock[] = []
  let paragraph: string[] = []
  let list: string[] = []

  const flushParagraph = () => {
    if (!paragraph.length) return
    const joined = stripEmphasis(paragraph.join(' ').replace(/\s+/g, ' ').trim())
    paragraph = []
    if (!joined.text) return
    blocks.push({ id: uid(), kind: 'paragraph', text: joined.text, emphasis: joined.emphasis })
  }

  const flushList = () => {
    if (!list.length) return
    const text = list.join('\n')
    list = []
    blocks.push({ id: uid(), kind: 'list', text, emphasis: text.includes('**') })
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '---') {
      flushParagraph()
      flushList()
      blocks.push({ id: uid(), kind: 'paragraph', text: '\u0000', emphasis: false })
      continue
    }
    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }
    if (trimmed.startsWith('# ')) {
      flushParagraph()
      flushList()
      const parsed = stripEmphasis(trimmed.slice(2))
      blocks.push({ id: uid(), kind: 'heading', ...parsed })
      continue
    }
    if (trimmed.startsWith('## ')) {
      flushParagraph()
      flushList()
      const parsed = stripEmphasis(trimmed.slice(3))
      blocks.push({ id: uid(), kind: 'subheading', ...parsed })
      continue
    }
    if (trimmed.startsWith('> ')) {
      flushParagraph()
      flushList()
      const parsed = stripEmphasis(trimmed.slice(2))
      blocks.push({ id: uid(), kind: 'quote', ...parsed })
      continue
    }
    const link = linkMatch(trimmed)
    if (link) {
      flushParagraph()
      flushList()
      blocks.push({ id: uid(), kind: 'link', text: link.text, emphasis: false })
      continue
    }
    if (/^(- |\* |\d+\. )/.test(trimmed)) {
      flushParagraph()
      const item = trimmed.replace(/^(- |\* |\d+\. )/, '').replace(/\*\*/g, '')
      list.push(`• ${item}`)
      continue
    }
    flushList()
    paragraph.push(trimmed)
  }
  flushParagraph()
  flushList()
  return blocks
}

const splitSentences = (text: string): string[] => {
  const parts = text.split(/(?<=[.!?…])\s+/u).map((part) => part.trim()).filter(Boolean)
  return parts.length ? parts : [text]
}

const splitOversized = (text: string, budget: number): string[] => {
  if (text.length <= budget) return [text]
  const sentences = splitSentences(text)
  if (sentences.length > 1) {
    return sentences.flatMap((sentence) => splitOversized(sentence, budget))
  }
  const clauses = text.split(/(?<=[,;:])\s+/u).map((part) => part.trim()).filter(Boolean)
  if (clauses.length > 1) {
    const chunks: string[] = []
    let current = ''
    for (const clause of clauses) {
      if (current && current.length + clause.length + 1 > budget) {
        chunks.push(current)
        current = clause
      } else {
        current = current ? `${current} ${clause}` : clause
      }
    }
    if (current) chunks.push(current)
    return chunks.flatMap((chunk) => (chunk.length > budget * 1.4 ? splitWords(chunk, budget) : [chunk]))
  }
  return splitWords(text, budget)
}

const splitWords = (text: string, budget: number): string[] => {
  const words = text.split(/\s+/)
  const chunks: string[] = []
  let current = ''
  for (const word of words) {
    if (current && current.length + word.length + 1 > budget) {
      chunks.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) chunks.push(current)
  return chunks
}

const expandBlock = (block: SourceBlock, budget: number): SourceBlock[] => {
  if (block.kind === 'list') {
    const items = block.text.split('\n')
    const chunks: SourceBlock[] = []
    let current: string[] = []
    let size = 0
    for (const item of items) {
      if (current.length && size + item.length > budget) {
        chunks.push({ ...block, id: uid(), text: current.join('\n') })
        current = [item]
        size = item.length
      } else {
        current.push(item)
        size += item.length
      }
    }
    if (current.length) chunks.push({ ...block, id: uid(), text: current.join('\n') })
    return chunks
  }
  return splitOversized(block.text, budget).map((text, index) => ({
    ...block,
    id: index === 0 ? block.id : uid(),
    text,
  }))
}

export const packBlocks = (blocks: SourceBlock[], budget: number): SourceSlide[] => {
  const slides: SourceSlide[] = []
  let current: SourceBlock[] = []
  let count = 0
  const push = () => {
    if (!current.length) return
    slides.push({ id: uid(), blocks: current })
    current = []
    count = 0
  }

  const breakToken = '\u0000'
  const normalized = blocks.flatMap((block) => (block.text === breakToken ? [block] : expandBlock(block, budget)))

  for (const block of normalized) {
    if (block.text === breakToken) {
      push()
      continue
    }
    const weight = block.text.length + 8
    if (current.length && count + weight > budget && block.kind !== 'subheading') {
      push()
    }
    current.push(block)
    count += weight
  }
  push()
  if (!slides.length) {
    return [
      {
        id: uid(),
        blocks: [{ id: uid(), kind: 'heading', text: 'Новый слайд', emphasis: false }],
      },
    ]
  }
  return slides
}

export const sourceToRaw = (slides: SourceSlide[]): string =>
  slides
    .map((slide) =>
      slide.blocks
        .map((block) => {
          if (block.kind === 'heading') return `# ${block.text}`
          if (block.kind === 'subheading') return `## ${block.text}`
          if (block.kind === 'quote') return `> ${block.text}`
          if (block.kind === 'list') {
            return block.text
              .split('\n')
              .map((item) => `- ${item.replace(/^•\s*/, '')}`)
              .join('\n')
          }
          return block.text
        })
        .join('\n\n'),
    )
    .join('\n\n---\n\n')

export const moveBlock = (
  slides: SourceSlide[],
  fromSlide: number,
  blockIndex: number,
  direction: -1 | 1,
): SourceSlide[] => {
  const next = slides.map((slide) => ({ ...slide, blocks: [...slide.blocks] }))
  const slide = next[fromSlide]
  if (!slide) return slides
  const targetIndex = blockIndex + direction
  if (targetIndex >= 0 && targetIndex < slide.blocks.length) {
    const [block] = slide.blocks.splice(blockIndex, 1)
    if (!block) return slides
    slide.blocks.splice(targetIndex, 0, block)
    return next
  }
  const neighbor = fromSlide + direction
  if (!next[neighbor]) return slides
  const [block] = slide.blocks.splice(blockIndex, 1)
  if (!block) return slides
  if (direction < 0) next[neighbor]!.blocks.push(block)
  else next[neighbor]!.blocks.unshift(block)
  if (!slide.blocks.length) next.splice(fromSlide, 1)
  return next
}

export const slideCopy = (slide: SourceSlide): { kicker: string; title: string; subtitle: string; body: string } => {
  const heading = slide.blocks.find((block) => block.kind === 'heading')
  const sub = slide.blocks.find((block) => block.kind === 'subheading')
  const body = slide.blocks
    .filter((block) => block.kind !== 'heading' && block !== sub)
    .map((block) => block.text)
    .join('\n\n')
  const title = heading?.text || sub?.text || body.split('\n')[0] || 'Без названия'
  return {
    kicker: '',
    title,
    subtitle: heading && sub ? sub.text : '',
    body: heading ? body : body.split('\n').slice(1).join('\n'),
  }
}

export const charBudget = (width: number, height: number, density: 'airy' | 'regular' | 'tight'): number => {
  const area = (width * height) / (1080 * 1350)
  const base = density === 'airy' ? 260 : density === 'tight' ? 720 : 460
  return Math.round(base * Math.min(1.7, Math.max(0.75, area)))
}
