import { tr } from '@/i18n/locale'

type PdfPage = { jpeg: Uint8Array; width: number; height: number }

const encoder = new TextEncoder()

const concat = (parts: Uint8Array[]): Uint8Array => {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export const buildPdf = (pages: PdfPage[]): Uint8Array => {
  if (!pages.length) throw new Error(tr('Нет страниц для PDF', 'There are no pages for the PDF'))
  const chunks: Uint8Array[] = []
  let length = 0
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.length
  }
  const offsets: number[] = [0]
  push('%PDF-1.4\n')
  pages.forEach((page, index) => {
    const imageId = 3 + index * 3
    const contentId = imageId + 1
    const pageId = imageId + 2
    offsets[imageId] = length
    push(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    )
    push(page.jpeg)
    push('\nendstream\nendobj\n')
    const content = `q\n${page.width} 0 0 ${page.height} 0 0 cm\n/Im${index} Do\nQ\n`
    offsets[contentId] = length
    push(`${contentId} 0 obj\n<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream\nendobj\n`)
    offsets[pageId] = length
    push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    )
  })
  const pageIds = pages.map((_, index) => 5 + index * 3)
  offsets[2] = length
  push(`2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map((pageId) => `${pageId} 0 R`).join(' ')}] >>\nendobj\n`)
  offsets[1] = length
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  const xref = length
  const maxId = 2 + pages.length * 3
  let xrefBody = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`
  for (let objectId = 1; objectId <= maxId; objectId += 1) {
    xrefBody += `${String(offsets[objectId] ?? 0).padStart(10, '0')} 00000 n \n`
  }
  push(xrefBody)
  push(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return concat(chunks)
}
