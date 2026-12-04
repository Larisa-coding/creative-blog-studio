export type AspectId = '9:16' | '1:1' | '16:9'

export type Intensity = 'gentle' | 'dynamic' | 'fast'

export type GradeId =
  | 'off'
  | 'natural'
  | 'warm'
  | 'cool'
  | 'cinematic'
  | 'clean'
  | 'contrast'
  | 'soft'
  | 'vintage'

export type ThemeId =
  | 'business'
  | 'work'
  | 'city'
  | 'tech'
  | 'nature'
  | 'travel'
  | 'study'
  | 'creative'
  | 'daily'
  | 'abstract'
  | 'money'
  | 'food'
  | 'heart'
  | 'sport'
  | 'question'
  | 'alert'
  | 'clock'
  | 'home'
  | 'music'
  | 'health'
  | 'shop'
  | 'laugh'

export type WordTiming = 'word' | 'estimated' | 'manual'

export type TimedWord = {
  text: string
  start: number
  end: number
  timing: WordTiming
}

export type TranscriptSegment = {
  id: string
  start: number
  end: number
  text: string
  words: TimedWord[]
  timing: WordTiming
}

export type Transcript = {
  model: string | null
  language: string
  text: string
  timing: WordTiming | 'none'
  segments: TranscriptSegment[]
}

export type BrollInsert = {
  offset: number
  duration: number
  theme: ThemeId
}

export type EditSegment = {
  id: string
  sourceId: string
  start: number
  end: number
  text: string
  words: TimedWord[]
  kind: 'speech' | 'manual'
  status: 'keep' | 'cut'
  insert: BrollInsert | null
  timing: WordTiming | 'energy'
}

export type VoiceSettings = {
  normalize: boolean
  compress: boolean
  limiter: boolean
  highpass: boolean
  denoise: boolean
  intensity: number
}

export type MusicSettings = {
  assetId: string
  volume: number
  fadeIn: number
  fadeOut: number
  offset: number
  duck: boolean
}

export type ReelSource = {
  id: string
  name: string
  mime: string
  duration: number
  width: number
  height: number
  videoCodec: string | null
  audioCodec: string | null
  hasAudio: boolean
  canDecodeVideo: boolean
  canDecodeAudio: boolean
  size: number
  trimStart: number
  trimEnd: number
}

export type ReelLookId = 'karaoke' | 'classic' | 'plate' | 'poster'

export type ReelDocument = {
  version: 1
  aspect: AspectId
  width: number
  height: number
  fps: number
  sources: ReelSource[]
  intensity: Intensity
  grade: GradeId
  subtitleStyle: string
  subtitlePosition: 'bottom' | 'center' | 'top'
  maxLines: number
  speed: number
  inserts: boolean
  voice: VoiceSettings
  music: MusicSettings | null
  transcript: Transcript | null
  segments: EditSegment[]
  notes: string
  hook: string
  endLine: string
  look: ReelLookId
  retouch: number
  subtitles: boolean
}

export const defaultVoice = (): VoiceSettings => ({
  normalize: true,
  compress: true,
  limiter: true,
  highpass: true,
  denoise: false,
  intensity: 45,
})
