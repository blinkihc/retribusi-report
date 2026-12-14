import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { constants, promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Request, RequestHandler, Response } from 'express'
import multer from 'multer'
import sharp from 'sharp'

type Kind = 'logo' | 'fileBukti'
const limit = (kind: Kind) => (kind === 'logo' ? 2 : 5) * 1024 * 1024
const root = path.resolve(process.env.SISRETDA_STORAGE || '../sisretda-private')
if (!process.env.SISRETDA_STORAGE?.trim() && process.env.SISRETDA_STORAGE !== undefined)
  throw new Error('SISRETDA_STORAGE tidak boleh kosong')
for (const relative of ['dist', 'public', 'server/public']) {
  const banned = path.resolve(relative)
  if (root === banned || root.startsWith(banned + path.sep))
    throw new Error('Lokasi unggahan harus privat')
}
const folder = (kind: Kind) => (kind === 'logo' ? 'logo' : 'bukti-pembayaran')
const script = fileURLToPath(new URL('./check-pdf.mjs', import.meta.url))
function checkPdf(bytes: Buffer) {
  const tail = bytes
    .subarray(-1024)
    .toString('latin1')
    .match(/startxref\s+(\d+)\s+%%EOF\s*$/)
  if (!/^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0, 12).toString('latin1')) || !tail)
    return false
  const offset = Number(tail[1])
  if (!/^(xref\s|\d+\s+\d+\s+obj\b)/.test(bytes.subarray(offset, offset + 40).toString('latin1')))
    return false
  return new Promise<boolean>((resolve) => {
    const child = execFile(
      process.execPath,
      [...(process.versions.bun ? [] : ['--max-old-space-size=128']), script],
      { env: {}, timeout: 5000, maxBuffer: 8192, killSignal: 'SIGKILL' },
      (err, stdout) => resolve(!err && stdout === 'valid')
    )
    child.stdin?.on('error', () => resolve(false))
    child.stdin?.end(bytes)
  })
}

async function validate(bytes: Buffer, kind: Kind, name: string, mime: string) {
  if (!bytes.length || bytes.length > limit(kind)) return
  const ext = path.extname(name).toLowerCase()
  if (ext === '.pdf' && kind === 'fileBukti' && mime === 'application/pdf') {
    if (await checkPdf(bytes)) return { bytes, ext }
    return
  }
  const png = ext === '.png' && mime === 'image/png'
  const jpg = ['.jpg', '.jpeg'].includes(ext) && ['image/jpeg', 'image/jpg'].includes(mime)
  if (!png && !jpg) return
  if (png && bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return
  if (jpg && bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') return
  if (png && bytes.subarray(-12).toString('hex') !== '0000000049454e44ae426082') return
  if (jpg && bytes.subarray(-2).toString('hex') !== 'ffd9') return
  const image = sharp(bytes, {
    limitInputPixels: kind === 'logo' ? 16000000 : 40000000,
    failOn: 'warning',
  })
  const info = await image.metadata()
  if (info.format !== (png ? 'png' : 'jpeg') || (info.pages ?? 1) !== 1) return
  // Decode all pixels. Keep original evidence. Public logos are re-encoded without metadata.
  const clean = await image.autoOrient().toBuffer()
  if (kind === 'logo' && clean.length > limit(kind)) return
  return { bytes: kind === 'logo' ? clean : bytes, ext: png ? '.png' : '.jpg' }
}
export function upload(kind: Kind): RequestHandler {
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: { files: 1, fileSize: limit(kind) + 1, fields: 12, parts: 14, fieldSize: 64 * 1024 },
  }).single(kind)
  return (req, res, next) => {
    parse(req, res, async (err: unknown) => {
      const bad = (message = 'Format file tidak didukung atau isi berkas tidak valid.') =>
        res.status(400).json({ success: false, message })
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE')
        return bad(`Ukuran file terlalu besar. Maksimal ${kind === 'logo' ? 2 : 5}MB.`)
      if (err) return bad()
      const file = req.file
      if (!file) return next()
      const result = await validate(file.buffer, kind, file.originalname, file.mimetype).catch(
        () => undefined
      )
      if (!result) return bad()
      file.buffer = result.bytes
      file.filename = randomUUID() + result.ext
      next()
    })
  }
}

// Only persist after permission and record checks. Keep the public identifier for old clients.
export async function saveUpload(req: Request) {
  const file = req.file
  if (!file) return null
  const dir = folder(file.fieldname === 'logo' ? 'logo' : 'fileBukti')
  const dest = path.join(root, dir)
  await fs.mkdir(dest, { recursive: true, mode: 0o700 })
  if ((await fs.realpath(dest)) !== dest) throw new Error('Lokasi unggahan tidak sesuai')
  const filename = path.join(dest, file.filename)
  const handle = await fs.open(filename, 'wx', 0o600)
  file.path = filename
  try {
    await handle.writeFile(file.buffer)
  } finally {
    await handle.close()
  }
  return `/uploads/${dir}/${file.filename}`
}

export async function discardUpload(req: Request) {
  if (req.file?.path)
    await fs
      .unlink(req.file.path)
      .catch(() => console.error('Pembersihan unggahan perlu diperiksa'))
}

export const logoPattern = /^\/uploads\/logo\/([^/\\\p{Cc}]+\.(?:png|jpe?g))$/iu
const proofPattern = /^\/uploads\/bukti-pembayaran\/([^/\\\p{Cc}]+\.(?:png|jpe?g|pdf))$/iu
export async function readUpload(kind: Kind, reference?: string | null) {
  const name = reference?.match(kind === 'logo' ? logoPattern : proofPattern)?.[1]
  if (!name || name.startsWith('.')) return
  const contentType = /\.png$/i.test(name)
    ? 'image/png'
    : /\.pdf$/i.test(name)
      ? 'application/pdf'
      : 'image/jpeg'
  for (const location of [root, path.resolve('server/public/uploads')]) {
    const file = path.join(location, folder(kind), name)
    try {
      if ((await fs.realpath(file)) !== file) return
      const fd = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
      try {
        const st = await fd.stat()
        if (!st.isFile() || st.size > limit(kind)) return
        const bytes = await fd.readFile()
        if (location !== root) {
          const checked = await validate(bytes, kind, name, contentType).catch(() => undefined)
          if (!checked) return
          return { bytes: checked.bytes, contentType }
        }
        return { bytes, contentType }
      } finally {
        await fd.close()
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    }
  }
}
export function sendUpload(res: Response, file: Awaited<ReturnType<typeof readUpload>>) {
  if (!file) return res.sendStatus(404)
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
  return res.type(file.contentType).send(file.bytes)
}
