import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c
}

const crc32 = (buffer) => {
  let crc = 0xffffffff
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const chunk = (type, data) => {
  const typeBytes = Buffer.from(type)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])))
  return Buffer.concat([length, typeBytes, data, crc])
}

const png = (size, draw) => {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const pixels = Buffer.alloc(size * size * 4)
  draw(pixels, size)
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const set = (pixels, size, x, y, r, g, b, a = 255) => {
  if (x < 0 || y < 0 || x >= size || y >= size) return
  const index = (y * size + x) * 4
  pixels[index] = r
  pixels[index + 1] = g
  pixels[index + 2] = b
  pixels[index + 3] = a
}

const rect = (pixels, size, x, y, w, h, color) => {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) set(pixels, size, xx, yy, color[0], color[1], color[2])
  }
}

const draw = (pixels, size, inset = 0) => {
  rect(pixels, size, inset, inset, size - inset * 2, size - inset * 2, [20, 19, 17])
  const bar = Math.round(size * 0.08)
  rect(pixels, size, Math.round(size * 0.16), Math.round(size * 0.16), bar, Math.round(size * 0.68), [255, 59, 26])
  rect(pixels, size, Math.round(size * 0.32), Math.round(size * 0.62), Math.round(size * 0.42), Math.round(size * 0.1), [214, 255, 60])
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
writeFileSync(new URL('../public/icons/icon-192.png', import.meta.url), png(192, draw))
writeFileSync(new URL('../public/icons/icon-512.png', import.meta.url), png(512, draw))
writeFileSync(
  new URL('../public/icons/icon-maskable-512.png', import.meta.url),
  png(512, (pixels, size) => draw(pixels, size, Math.round(size * 0.08))),
)
console.log('icons written')
