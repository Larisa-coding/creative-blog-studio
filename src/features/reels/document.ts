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
})

export const sourceDuration = (source: ReelSource): number => Math.max(0, source.trimEnd - source.trimStart)
