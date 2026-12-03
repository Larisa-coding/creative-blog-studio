import type { StickerName } from '@/types/scene'

export const STICKER_PATHS: Record<Exclude<StickerName, 'ring'>, string> = {
  star: 'M50 6 L61 36 H94 L68 54 L78 88 L50 68 L22 88 L32 54 L6 36 H39 Z',
  arrow: 'M6 40 H58 V26 L94 50 L58 74 V60 H6 Z',
  cross: 'M40 8 H60 V40 H92 V60 H60 V92 H40 V60 H8 V40 H40 Z',
  tape: 'M4 28 H96 V72 H4 Z',
  burst: 'M50 4 L60 30 L88 16 L70 40 L98 50 L70 60 L86 86 L54 70 L50 98 L40 70 L12 84 L30 58 L2 50 L32 40 L14 16 L42 32 Z',
  heart: 'M50 86 C22 66 8 48 8 32 C8 18 20 8 34 8 C42 8 48 14 50 22 C52 14 58 8 66 8 C80 8 92 18 92 32 C92 48 78 66 50 86 Z',
  bolt: 'M58 4 L22 52 H46 L34 96 L82 40 H56 Z',
  spark: 'M50 4 L58 38 L94 50 L58 62 L50 96 L42 62 L6 50 L42 38 Z',
  flower:
    'M50 16 C58 4 74 8 74 22 C88 16 98 30 88 40 C100 48 96 66 82 66 C88 80 74 92 62 82 C58 96 42 96 38 82 C26 92 12 80 18 66 C4 66 0 48 12 40 C2 30 12 16 26 22 C26 8 42 4 50 16 Z',
  check: 'M16 52 L38 76 L86 24 L74 12 L38 52 L28 42 Z',
  drop: 'M50 6 C50 6 16 46 16 64 C16 84 31 96 50 96 C69 96 84 84 84 64 C84 46 50 6 50 6 Z',
}

export const STICKER_CHOICES: ReadonlyArray<{ id: StickerName; label: string }> = [
  { id: 'star', label: 'Звезда' },
  { id: 'burst', label: 'Вспышка' },
  { id: 'spark', label: 'Искра' },
  { id: 'heart', label: 'Сердце' },
  { id: 'arrow', label: 'Стрелка' },
  { id: 'bolt', label: 'Молния' },
  { id: 'ring', label: 'Кольцо' },
  { id: 'flower', label: 'Цветок' },
  { id: 'check', label: 'Галочка' },
  { id: 'drop', label: 'Капля' },
  { id: 'tape', label: 'Скотч' },
  { id: 'cross', label: 'Крест' },
]
