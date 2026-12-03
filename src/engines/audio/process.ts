export const timeStretch = (input: Float32Array, speed: number): Float32Array => {
  if (!Number.isFinite(speed) || speed <= 0) return input
  if (Math.abs(speed - 1) < 0.015) return input
  const windowSize = 1024
  const overlap = 512
  const search = 256
  const outputHop = overlap
  const inputHop = outputHop * speed
  const output = new Float32Array(Math.max(1, Math.floor(input.length / speed) + windowSize))
  const window = new Float32Array(windowSize)
  for (let i = 0; i < windowSize; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (windowSize - 1))
  }
  let inCursor = 0
  let outCursor = 0
  while (inCursor + windowSize < input.length && outCursor + windowSize < output.length) {
    let best = 0
    let bestScore = Number.NEGATIVE_INFINITY
    const base = Math.max(0, Math.floor(inCursor - search))
    const limit = Math.min(input.length - windowSize, Math.floor(inCursor + search))
    for (let candidate = base; candidate <= limit; candidate += 16) {
      let score = 0
      for (let i = 0; i < overlap; i += 32) {
        score += (input[candidate + i] ?? 0) * (output[outCursor + i] ?? 0)
      }
      if (score > bestScore) {
        bestScore = score
        best = candidate
      }
    }
    for (let i = 0; i < windowSize; i += 1) {
      output[outCursor + i] = (output[outCursor + i] ?? 0) + (input[best + i] ?? 0) * (window[i] ?? 0)
    }
    inCursor += inputHop
    outCursor += outputHop
  }
  return output.subarray(0, Math.max(1, outCursor))
}

const fft = (real: Float32Array, imag: Float32Array, inverse = false): void => {
  const n = real.length
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[real[i], real[j]] = [real[j]!, real[i]!]
      ;[imag[i], imag[j]] = [imag[j]!, imag[i]!]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const theta = ((inverse ? 2 : -2) * Math.PI) / size
    const wReal = Math.cos(theta)
    const wImag = Math.sin(theta)
    for (let start = 0; start < n; start += size) {
      let curReal = 1
      let curImag = 0
      for (let k = 0; k < half; k += 1) {
        const even = start + k
        const odd = even + half
        const tReal = curReal * real[odd]! - curImag * imag[odd]!
        const tImag = curReal * imag[odd]! + curImag * real[odd]!
        real[odd] = real[even]! - tReal
        imag[odd] = imag[even]! - tImag
        real[even] = real[even]! + tReal
        imag[even] = imag[even]! + tImag
        const nextReal = curReal * wReal - curImag * wImag
        curImag = curReal * wImag + curImag * wReal
        curReal = nextReal
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i += 1) {
      real[i] = real[i]! / n
      imag[i] = imag[i]! / n
    }
  }
}

export const reduceStationaryNoise = (input: Float32Array, amount: number): Float32Array => {
  if (amount <= 0.01) return input
  const size = 1024
  const hop = 256
  const window = new Float32Array(size)
  for (let i = 0; i < size; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1))
  const frames: { mag: Float32Array; phase: Float32Array; energy: number }[] = []
  for (let offset = 0; offset + size <= input.length; offset += hop) {
    const real = new Float32Array(size)
    const imag = new Float32Array(size)
    for (let i = 0; i < size; i += 1) real[i] = (input[offset + i] ?? 0) * (window[i] ?? 0)
    fft(real, imag)
    const mag = new Float32Array(size / 2)
    const phase = new Float32Array(size / 2)
    let energy = 0
    for (let i = 0; i < size / 2; i += 1) {
      mag[i] = Math.hypot(real[i] ?? 0, imag[i] ?? 0)
      phase[i] = Math.atan2(imag[i] ?? 0, real[i] ?? 0)
      energy += (mag[i] ?? 0) * (mag[i] ?? 0)
    }
    frames.push({ mag, phase, energy })
  }
  if (frames.length < 4) return input
  const sorted = [...frames].sort((a, b) => a.energy - b.energy)
  const noiseFrames = sorted.slice(0, Math.max(1, Math.floor(frames.length * 0.2)))
  const noise = new Float32Array(size / 2)
  for (const frame of noiseFrames) {
    for (let i = 0; i < noise.length; i += 1) noise[i] = (noise[i] ?? 0) + (frame.mag[i] ?? 0)
  }
  for (let i = 0; i < noise.length; i += 1) noise[i] = (noise[i] ?? 0) / noiseFrames.length
  const output = new Float32Array(input.length)
  frames.forEach((frame, index) => {
    const real = new Float32Array(size)
    const imag = new Float32Array(size)
    for (let i = 0; i < size / 2; i += 1) {
      const cleaned = Math.max((frame.mag[i] ?? 0) - amount * (noise[i] ?? 0), (frame.mag[i] ?? 0) * 0.12)
      const angle = frame.phase[i] ?? 0
      real[i] = cleaned * Math.cos(angle)
      imag[i] = cleaned * Math.sin(angle)
      if (i > 0 && i < size / 2) {
        real[size - i] = real[i]!
        imag[size - i] = -imag[i]!
      }
    }
    fft(real, imag, true)
    const offset = index * hop
    for (let i = 0; i < size && offset + i < output.length; i += 1) {
      output[offset + i] = (output[offset + i] ?? 0) + (real[i] ?? 0) * (window[i] ?? 0)
    }
  })
  return output
}
