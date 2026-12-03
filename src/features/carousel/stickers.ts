import type { StickerName } from '@/types/scene'

export const STICKER_PATHS: Record<Exclude<StickerName, 'ring'>, string> = {
  star: 'M50 6 L61 36 H94 L68 54 L78 88 L50 68 L22 88 L32 54 L6 36 H39 Z',
  arrow: 'M6 40 H58 V26 L94 50 L58 74 V60 H6 Z',
  cross: 'M40 8 H60 V40 H92 V60 H60 V92 H40 V60 H8 V40 H40 Z',
  tape: 'M4 28 H96 V72 H4 Z',
  burst: 'M50 4 L60 30 L88 16 L70 40 L98 50 L70 60 L86 86 L54 70 L50 98 L40 70 L12 84 L30 58 L2 50 L32 40 L14 16 L42 32 Z',
}
