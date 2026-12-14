// Parse in a short-lived child. No credentials, external links or rendering.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib'

const parts = []
for await (const part of process.stdin) parts.push(part)
const bytes = Buffer.concat(parts)
const doc = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false })
const pages = doc.getPages()
if (!pages.length || pages.length > 200 || pages.length !== doc.getPageCount()) process.exit(1)
for (const page of pages) {
  const { width, height } = page.getSize()
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) process.exit(1)
}
const unsupported = new Set([
  'JavaScript',
  'JS',
  'Launch',
  'OpenAction',
  'AA',
  'EmbeddedFiles',
  'EmbeddedFile',
  'RichMedia',
  'XFA',
  'SubmitForm',
  'ImportData',
  'GoToR',
  'URI',
  'FileAttachment',
])
const seen = new Set()
function inspect(obj) {
  if (seen.has(obj)) return
  seen.add(obj)
  if (obj instanceof PDFName && unsupported.has(obj.decodeText())) process.exit(1)
  if (obj instanceof PDFDict)
    for (const [k, v] of obj.entries()) {
      inspect(k)
      inspect(v)
    }
  if (obj instanceof PDFArray) for (const v of obj.asArray()) inspect(v)
  if (obj instanceof PDFStream) inspect(obj.dict)
}
for (const [, obj] of doc.context.enumerateIndirectObjects()) inspect(obj)
process.stdout.write('valid')
