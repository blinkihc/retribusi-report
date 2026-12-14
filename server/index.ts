import 'dotenv/config'
import { constants, promises as fs } from 'node:fs'
import path from 'node:path'
import cors from 'cors'
import { eq, sql } from 'drizzle-orm'
import express from 'express'
import { validateDatabase } from '../release/database.mjs'
import { db } from '../src/lib/db'
import { settings } from '../src/lib/db/schema'
import { authMiddleware } from './middleware/auth'
import { captchaRouter } from './middleware/captcha'
import { errorHandler } from './middleware/errorHandler'
import { trustedProxies } from './middleware/rate-limiter'
import { logoPattern, readUpload, sendUpload } from './middleware/upload'
import { authRouter } from './routes/auth'
import { dashboardRouter } from './routes/dashboard'
import { jenisRetribusiRouter } from './routes/jenis-retribusi'
import { laporanRetribusiRouter } from './routes/laporan-retribusi'
import { laporanTargetRealisasiRouter } from './routes/laporan-target-realisasi'
import { notificationsRouter } from './routes/notifications'
import { opdRouter } from './routes/opd'
import { opdPelayananRouter } from './routes/opd-pelayanan'
import { reportsRouter } from './routes/reports'
import { settingsRouter } from './routes/settings'
import { targetRetribusiRouter } from './routes/target-retribusi'
import { usersRouter } from './routes/users'

const app = express()
const PORT = Number(process.env.PORT || 5000)
const HOST = process.env.HOST || '127.0.0.1'
const production = process.env.NODE_ENV === 'production'
if (!production) await import('./dev/seed')
const storage = process.env.SISRETDA_STORAGE || ''
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('PORT tidak valid')

async function checkStorage() {
  const info = await fs.stat(storage)
  if (
    !path.isAbsolute(storage) ||
    path.resolve(storage) !== (await fs.realpath(storage)) ||
    !info.isDirectory() ||
    (info.mode & 0o077) !== 0 ||
    path.resolve(storage) === process.cwd() ||
    path.resolve(storage).startsWith(process.cwd() + path.sep)
  )
    throw new Error('Perlu direktori lampiran privat di luar aplikasi.')
  await fs.access(storage, constants.R_OK | constants.W_OK | constants.X_OK)
}

if (production) {
  if (
    Buffer.byteLength(process.env.DRAFT_SECRET?.trim() || '') < 32 ||
    process.env.DRAFT_SECRET === process.env.JWT_SECRET
  )
    throw new Error('Perlu DRAFT_SECRET stabil minimal 32 byte, terpisah dari JWT_SECRET.')
  try {
    await checkStorage()
    await fs.access('dist/index.html', constants.R_OK)
    await validateDatabase('check')
  } catch {
    console.error('Startup dibatalkan. Periksa dist, penyimpanan privat dan npm run db:check.')
    process.exit(1)
  }
}

// CORS origins — production reads from env, development allows localhost
const getCorsOrigins = () => {
  if (process.env.NODE_ENV === 'production') {
    const frontendUrl = process.env.FRONTEND_URL
    return frontendUrl ? [frontendUrl] : false
  }
  return [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://localhost:3003',
    'http://localhost:3004',
    'http://localhost:3005',
  ]
}

app.disable('x-powered-by')
app.set('trust proxy', trustedProxies(process.env.TRUSTED_PROXY_IPS))
app.use(['/api', '/uploads', '/favicon.ico'], (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  res.set('X-Content-Type-Options', 'nosniff')
  next()
})
app.use(
  cors({
    origin: getCorsOrigins(),
    credentials: true,
  })
)
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Only the currently configured, validated image is public.
app.get('/uploads/logo/:name', async (req, res, next) => {
  try {
    const ref = `/uploads/logo/${req.params.name}`
    if (!logoPattern.test(ref)) return res.sendStatus(404)
    const [current] = await db.select().from(settings).where(eq(settings.key, 'logo_kabupaten'))
    if (current?.value !== ref) return res.sendStatus(404)
    return sendUpload(res, await readUpload('logo', ref))
  } catch (err) {
    next(err)
  }
})
app.use('/uploads', (_req, res) => res.sendStatus(404))

// Request logging
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`)
  next()
})

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  })
})

let draining = false
app.get('/ready', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    if (draining) return res.sendStatus(503)
    if (production) {
      await checkStorage()
      await fs.access('dist/index.html', constants.R_OK)
    }
    await db.execute(
      sql`select session_id, draft_id, target_id from login_sessions, device_receipts, target_opd limit 0`
    )
    return res.json({ status: 'ready' })
  } catch {
    return res.sendStatus(503)
  }
})

// Dynamic Favicon Route
app.get('/favicon.ico', async (_req, res, next) => {
  try {
    const [logoSetting] = await db.select().from(settings).where(eq(settings.key, 'logo_kabupaten'))
    if (logoSetting?.value && logoPattern.test(logoSetting.value)) {
      return res.redirect(logoSetting.value)
    }
  } catch (_error) {
    // Ignore db errors, just fallback to static favicon
  }
  next() // Let static middleware or frontend handle it
})

// API Routes
app.use('/api/auth', authRouter)
app.use('/api/dashboard', authMiddleware, dashboardRouter) // Protected
app.use('/api/opd', opdRouter) // Protected (auth inside routes)
app.use('/api/jenis-retribusi', jenisRetribusiRouter) // Protected (auth inside routes)
app.use('/api/opd-pelayanan', opdPelayananRouter) // Protected (auth inside routes)
app.use('/api/laporan-retribusi', laporanRetribusiRouter) // Protected (auth inside routes)
app.use('/api/settings', settingsRouter) // Protected (auth inside routes)
app.use('/api/reports', authMiddleware, reportsRouter) // Protected
app.use('/api/users', authMiddleware, usersRouter) // Protected
app.use('/api/target-retribusi', authMiddleware, targetRetribusiRouter) // Protected - Admin CRUD
app.use('/api/target-realisasi', authMiddleware, laporanTargetRealisasiRouter) // Protected - Data & Export
app.use('/api/captcha', captchaRouter) // Public - CAPTCHA matematis
app.use('/api/notifications', authMiddleware, notificationsRouter) // Protected

// Unknown API paths must not fall through to the application HTML.
app.use('/api', (_req, res) =>
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' })
)

// Production: serve React build as static files + SPA fallback
if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(process.cwd(), 'dist')
  app.use(express.static(distPath))
  // SPA fallback — semua route non-API diarahkan ke index.html
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'))
  })
} else {
  // 404 handler (dev only — production handled by SPA fallback above)
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: 'Endpoint tidak ditemukan',
      path: req.path,
    })
  })
}

// Error handler
app.use(errorHandler)

const server = app.listen(PORT, HOST, () => {
  console.log('Server siap menerima permintaan.')
})
function shutdown() {
  if (draining) return
  draining = true
  server.close((err) => process.exit(err ? 1 : 0))
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
