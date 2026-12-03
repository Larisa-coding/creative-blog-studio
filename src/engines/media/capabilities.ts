export type PerformanceMode = 'performance' | 'balanced' | 'compatibility'

export type DeviceCapabilities = {
  webgpu: boolean
  webcodecs: boolean
  workers: boolean
  sharedArrayBuffer: boolean
  audio: boolean
  offscreenCanvas: boolean
  videoEncoders: string[]
  mode: PerformanceMode
}

export const chooseMode = (flags: { webcodecs: boolean; webgpu: boolean }): PerformanceMode => {
  if (!flags.webcodecs) return 'compatibility'
  if (flags.webgpu) return 'performance'
  return 'balanced'
}

const encoderSupported = async (codec: string): Promise<boolean> => {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    const result = await VideoEncoder.isConfigSupported({
      codec,
      width: 320,
      height: 180,
      bitrate: 500_000,
      framerate: 30,
    })
    return Boolean(result.supported)
  } catch {
    return false
  }
}

export const detectCapabilities = async (): Promise<DeviceCapabilities> => {
  const webcodecs = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined'
  const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator
  const candidates = ['avc1.42001f', 'avc1.4d001f', 'vp8', 'vp09.00.10.08']
  const videoEncoders: string[] = []
  if (webcodecs) {
    for (const codec of candidates) {
      if (await encoderSupported(codec)) videoEncoders.push(codec)
    }
  }
  return {
    webgpu,
    webcodecs,
    workers: typeof Worker !== 'undefined',
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    audio: typeof AudioContext !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    videoEncoders,
    mode: chooseMode({ webcodecs, webgpu }),
  }
}

export const exportSizeFor = (
  aspect: '9:16' | '1:1' | '16:9',
  mode: PerformanceMode,
): { width: number; height: number } => {
  const long = mode === 'compatibility' ? 720 : 1080
  if (aspect === '1:1') return { width: long, height: long }
  if (aspect === '16:9') return { width: mode === 'compatibility' ? 1280 : 1920, height: mode === 'compatibility' ? 720 : 1080 }
  return { width: mode === 'compatibility' ? 720 : 1080, height: mode === 'compatibility' ? 1280 : 1920 }
}
