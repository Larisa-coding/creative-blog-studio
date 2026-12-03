export type SniffKind = 'png' | 'jpeg' | 'gif' | 'webp' | 'mp4' | 'webm' | 'ttf' | 'otf' | 'woff' | 'woff2' | 'unknown'

export const sniffBytes = (bytes: Uint8Array): SniffKind => {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif'
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'webm'
  }
  if (bytes.length >= 12) {
    const brand = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7])
    if (brand === 'ftyp') return 'mp4'
  }
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00) {
    return 'ttf'
  }
  if (bytes.length >= 4 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'OTTO') return 'otf'
  if (bytes.length >= 4 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'wOFF') return 'woff'
  if (bytes.length >= 4 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'wOF2') return 'woff2'
  if (bytes.length >= 4 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'true') return 'ttf'
  return 'unknown'
}

export const isImageKind = (kind: SniffKind): boolean =>
  kind === 'png' || kind === 'jpeg' || kind === 'gif' || kind === 'webp'

export const isVideoKind = (kind: SniffKind): boolean => kind === 'mp4' || kind === 'webm'

export const isFontKind = (kind: SniffKind): boolean =>
  kind === 'ttf' || kind === 'otf' || kind === 'woff' || kind === 'woff2'

const readU32 = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!

const readU16 = (bytes: Uint8Array, offset: number): number => (bytes[offset]! << 8) | bytes[offset + 1]!

const cmapHasCyrillic = (table: Uint8Array): boolean => {
  if (table.length < 4) return false
  const subtables = readU16(table, 2)
  for (let i = 0; i < subtables; i += 1) {
    const base = 4 + i * 8
    if (base + 8 > table.length) break
    const offset = readU32(table, base + 4)
    if (offset + 2 > table.length) continue
    const format = readU16(table, offset)
    if (format === 4 && offset + 14 < table.length) {
      const segCount = readU16(table, offset + 6) / 2
      const endCount = offset + 14
      const startCount = endCount + segCount * 2 + 2
      for (let s = 0; s < segCount; s += 1) {
        const end = readU16(table, endCount + s * 2)
        const start = readU16(table, startCount + s * 2)
        if (start <= 0x0430 && end >= 0x0430) return true
        if (start <= 0x0416 && end >= 0x0416) return true
      }
    }
    if (format === 12 && offset + 16 < table.length) {
      const groups = readU32(table, offset + 12)
      for (let g = 0; g < groups; g += 1) {
        const pos = offset + 16 + g * 12
        if (pos + 8 > table.length) break
        const start = readU32(table, pos)
        const end = readU32(table, pos + 4)
        if (start <= 0x0430 && end >= 0x0430) return true
      }
    }
  }
  return false
}

const sfntCmap = (bytes: Uint8Array): Uint8Array | null => {
  if (bytes.length < 12) return null
  const numTables = readU16(bytes, 4)
  for (let i = 0; i < numTables; i += 1) {
    const rec = 12 + i * 16
    if (rec + 16 > bytes.length) return null
    const tag = String.fromCharCode(bytes[rec]!, bytes[rec + 1]!, bytes[rec + 2]!, bytes[rec + 3]!)
    if (tag !== 'cmap') continue
    const offset = readU32(bytes, rec + 8)
    const length = readU32(bytes, rec + 12)
    if (offset + length > bytes.length) return null
    return bytes.subarray(offset, offset + length)
  }
  return null
}

export const fontHasCyrillic = (bytes: Uint8Array): 'yes' | 'no' | 'unknown' => {
  const kind = sniffBytes(bytes)
  if (kind === 'woff2') return 'unknown'
  if (kind === 'ttf' || kind === 'otf') {
    const table = sfntCmap(bytes)
    if (!table) return 'unknown'
    return cmapHasCyrillic(table) ? 'yes' : 'no'
  }
  if (kind === 'woff') {
    if (bytes.length < 44) return 'unknown'
    const numTables = readU16(bytes, 12)
    for (let i = 0; i < numTables; i += 1) {
      const rec = 44 + i * 20
      if (rec + 20 > bytes.length) return 'unknown'
      const tag = String.fromCharCode(bytes[rec]!, bytes[rec + 1]!, bytes[rec + 2]!, bytes[rec + 3]!)
      if (tag !== 'cmap') continue
      const offset = readU32(bytes, rec + 4)
      const comp = readU32(bytes, rec + 8)
      const orig = readU32(bytes, rec + 12)
      const slice = bytes.subarray(offset, offset + comp)
      const raw = comp < orig ? new Uint8Array(globalThis.DecompressionStream ? slice : slice) : slice
      if (comp < orig && typeof globalThis.DecompressionStream === 'undefined') {
        return 'unknown'
      }
      if (comp < orig) {
        return 'unknown'
      }
      return cmapHasCyrillic(raw) ? 'yes' : 'no'
    }
  }
  return 'unknown'
}
