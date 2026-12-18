import { afterEach, describe, expect, it, vi } from 'vitest'
import { canHaptic, haptic, isAppleTouch } from '@/utils/haptics'

const stubEnv = (input: {
  userAgent: string
  platform?: string
  maxTouchPoints?: number
  vibrate?: ((pattern: number | number[]) => boolean) | undefined
  reducedMotion?: boolean
}) => {
  const vibrate = input.vibrate ?? vi.fn(() => true)
  vi.stubGlobal('navigator', {
    userAgent: input.userAgent,
    platform: input.platform ?? 'Linux',
    maxTouchPoints: input.maxTouchPoints ?? 5,
    vibrate,
  })
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({
      matches: Boolean(input.reducedMotion) && query.includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }),
    setTimeout: globalThis.setTimeout.bind(globalThis),
  })
  return vibrate
}

describe('haptics', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('detects iPhone user agents as Apple touch', () => {
    stubEnv({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone' })
    expect(isAppleTouch()).toBe(true)
  })

  it('vibrates on Android-like browsers', () => {
    const vibrate = stubEnv({ userAgent: 'Android', vibrate: vi.fn(() => true) })
    expect(canHaptic()).toBe(true)
    haptic('light')
    expect(vibrate).toHaveBeenCalledWith(12)
  })

  it('stays quiet when reduced motion is preferred', () => {
    const vibrate = stubEnv({ userAgent: 'Android', reducedMotion: true, vibrate: vi.fn(() => true) })
    expect(canHaptic()).toBe(false)
    haptic('success')
    expect(vibrate).not.toHaveBeenCalled()
  })
})
