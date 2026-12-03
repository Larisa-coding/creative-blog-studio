import { expose } from 'comlink'
import { reduceStationaryNoise, timeStretch } from '@/engines/audio/process'
import { detectSpeech } from '@/engines/audio/vad'

expose({
  detectSpeech,
  reduceStationaryNoise,
  timeStretch,
})
