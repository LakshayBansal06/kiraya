/**
 * Turn whatever the reader drops in into plain text, entirely in the browser:
 * text-layer PDFs, scanned PDFs and photos (OCR), Word files and plain text.
 */
export type IngestStage = 'reading' | 'ocr' | 'done'
export type Progress = (stage: IngestStage, fraction: number, note?: string) => void

export const ACCEPT = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const MAX_BYTES = 25 * 1024 * 1024

export class IngestError extends Error {}

export interface Ingested {
  text: string
  title: string
  source: 'pdf' | 'pdf-ocr' | 'docx' | 'text' | 'image-ocr'
  pages?: number
}

const baseName = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()

export async function ingestFile(file: File, onProgress: Progress = () => {}): Promise<Ingested> {
  if (file.size > MAX_BYTES) throw new IngestError('That file is over 25 MB. Try a smaller scan or export the agreement as text.')
  const name = file.name.toLowerCase()
  const title = baseName(file.name)
  onProgress('reading', 0.05)

  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(file, title, onProgress)
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    onProgress('done', 1)
    return checked({ text: value, title, source: 'docx' })
  }
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(name)) {
    const text = await ocr([file], onProgress)
    return checked({ text, title, source: 'image-ocr' })
  }
  if (file.type.startsWith('text/') || /\.(txt|md)$/.test(name)) {
    const text = await file.text()
    onProgress('done', 1)
    return checked({ text, title, source: 'text' })
  }
  throw new IngestError('Kiraya reads PDF, Word (.docx), text and photo files.')
}

function checked(r: Ingested): Ingested {
  if (r.text.replace(/\s+/g, '').length < 80) {
    throw new IngestError('Very little text came out of that file. If it is a photo, try a sharper, well-lit image, or paste the text instead.')
  }
  return r
}

async function readPdf(file: File, title: string, onProgress: Progress): Promise<Ingested> {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  let doc
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  } catch (e) {
    const msg = (e as Error).name === 'PasswordException' ? 'That PDF is password-protected. Remove the password and try again.' : 'That PDF could not be opened. It may be damaged.'
    throw new IngestError(msg)
  }
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let out = ''
    for (const item of content.items) {
      if (!('str' in item)) continue
      out += item.str
      out += item.hasEOL ? '\n' : item.str.endsWith(' ') ? '' : ' '
    }
    pages.push(out.replace(/[ \t]+\n/g, '\n'))
    onProgress('reading', 0.1 + (0.5 * i) / doc.numPages)
  }
  const text = pages.join('\n\n')
  if (text.replace(/\s+/g, '').length >= 200) {
    onProgress('done', 1)
    return { text, title, source: 'pdf', pages: doc.numPages }
  }

  // No text layer: a scan. Render each page and OCR it.
  const canvases: HTMLCanvasElement[] = []
  const limit = Math.min(doc.numPages, 12)
  for (let i = 1; i <= limit; i += 1) {
    const page = await doc.getPage(i)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvas, viewport }).promise
    canvases.push(canvas)
  }
  const ocrText = await ocr(canvases, onProgress, doc.numPages > limit ? `First ${limit} of ${doc.numPages} pages` : undefined)
  return checked({ text: ocrText, title, source: 'pdf-ocr', pages: doc.numPages })
}

async function ocr(images: Array<File | HTMLCanvasElement>, onProgress: Progress, note?: string): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  let page = 0
  const worker = await createWorker('eng', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress('ocr', (page + m.progress) / images.length, note)
    },
  })
  try {
    const out: string[] = []
    for (const img of images) {
      const { data } = await worker.recognize(img)
      out.push(data.text)
      page += 1
    }
    onProgress('done', 1)
    return out.join('\n\n')
  } finally {
    await worker.terminate()
  }
}
