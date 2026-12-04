import type { ReelDocument, ReelSource } from '@/types/reel'
import { defaultVoice } from '@/types/reel'
import { ASPECTS } from '@/features/carousel/formats'

export const emptyReel = (): ReelDocument => ({
  version: 1,
  aspect: '9:16',
  width: ASPECTS['9:16'].width,
  height: ASPECTS['9:16'].height,
  fps: 30,
  sources: [],
  intensity: 'dynamic',
  grade: 'natural',
  subtitleStyle: 'karaoke-pop',
  subtitlePosition: 'bottom',
  maxLines: 2,
  speed: 1,
  inserts: false,
  voice: defaultVoice(),
  music: null,
  transcript: null,
  segments: [],
  notes: '',
  hook: '',
  endLine: '',
  look: 'karaoke',
  retouch: 0.22,
  subtitles: true,
})

export const normalizeReel = (document: ReelDocument): ReelDocument => ({
  ...emptyReel(),
  ...document,
  voice: { ...defaultVoice(), ...document.voice },
  hook: document.hook ?? '',
  endLine: document.endLine ?? '',
  look: document.look ?? 'karaoke',
  retouch: Math.min(1, Math.max(0, document.retouch ?? 0.22)),
  subtitles: document.subtitles !== false,
})

export const sourceDuration = (source: ReelSource): number => Math.max(0, source.trimEnd - source.trimStart)
