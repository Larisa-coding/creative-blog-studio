import { inflateSync } from 'node:zlib'

const paeth = (left: number, up: number, upLeft: number): number => {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const diagonalDistance = Math.abs(estimate - upLeft)
  if (leftDistance <= upDistance && leftDistance <= diagonalDistance) return left
  if (upDistance <= diagonalDistance) return up
  return upLeft
}

export const decodePng = (
  buffer: Buffer,
): { width: number; height: number; pixels: Uint8Array } => {
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Это не PNG')
  let offset = 8
  let width = 0
  let height = 0
  let colorType = 0
  const chunks: Buffer[] = []
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const data = buffer.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      colorType = data[9]!
      if (data[8] !== 8 || data[10] !== 0) throw new Error('PNG с этим форматом не читаем')
    } else if (type === 'IDAT') chunks.push(Buffer.from(data))
    else if (type === 'IEND') break
    offset += 12 + length
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0
  if (!channels || !width || !height) throw new Error('PNG без пикселей')
  const raw = inflateSync(Buffer.concat(chunks))
  const stride = width * channels
  const pixels = new Uint8Array(width * height * 4)
  let pos = 0
  let previous = Buffer.alloc(stride)
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos++]
    const row = Buffer.alloc(stride)
    for (let index = 0; index < stride; index += 1) {
      const left = index >= channels ? row[index - channels]! : 0
      const up = previous[index]!
      const upLeft = index >= channels ? previous[index - channels]! : 0
      const value = raw[pos++]!
      if (filter === 1) row[index] = (value + left) & 255
      else if (filter === 2) row[index] = (value + up) & 255
      else if (filter === 3) row[index] = (value + Math.floor((left + up) / 2)) & 255
      else if (filter === 4) row[index] = (value + paeth(left, up, upLeft)) & 255
      else row[index] = value
    }
    previous = row
    for (let x = 0; x < width; x += 1) {
      const source = x * channels
      const target = (y * width + x) * 4
      pixels[target] = row[source]!
      pixels[target + 1] = row[source + 1]!
      pixels[target + 2] = row[source + 2]!
      pixels[target + 3] = channels === 4 ? row[source + 3]! : 255
    }
  }
  return { width, height, pixels }
}

export const rgbAt = (
  image: { width: number; pixels: Uint8Array },
  x: number,
  y: number,
): [number, number, number] => {
  const index = (Math.round(y) * image.width + Math.round(x)) * 4
  return [image.pixels[index] ?? 0, image.pixels[index + 1] ?? 0, image.pixels[index + 2] ?? 0]
}
