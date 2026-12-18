export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'error'

const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 22,
  success: [12, 42, 18],
  error: [36, 50, 36],
}

const reducedMotion = (): boolean => {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const isAppleTouch = (): boolean => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

export const canHaptic = (): boolean => {
  if (typeof window === 'undefined' || reducedMotion()) return false
  if (isAppleTouch()) return true
  return typeof navigator.vibrate === 'function'
}

/** iOS Safari: Taptic via the switch control (no Vibration API). */
const tapticPulse = () => {
  const label = document.createElement('label')
  label.ariaHidden = 'true'
  label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  label.append(input)
  document.documentElement.append(label)
  label.click()
  label.remove()
}

const pulsesFor = (kind: HapticKind): number => {
  if (kind === 'success') return 2
  if (kind === 'error') return 3
  return 1
}

/**
 * Short tactile feedback: Taptic Engine on iPhone (switch trick),
 * Vibration API elsewhere. No-op when reduced motion is on or unsupported.
 */
export const haptic = (kind: HapticKind = 'selection'): void => {
  if (!canHaptic()) return
  try {
    if (isAppleTouch()) {
      const count = pulsesFor(kind)
      for (let index = 0; index < count; index += 1) {
        window.setTimeout(() => {
          try {
            tapticPulse()
          } catch {
            /* ignore */
          }
        }, index * 110)
      }
      return
    }
    navigator.vibrate(PATTERNS[kind])
  } catch {
    /* ignore */
  }
}
