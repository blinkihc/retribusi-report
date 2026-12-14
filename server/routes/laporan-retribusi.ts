import { businessDay } from '../utils/business-time'
import { conflict, deviceKey, deviceOptions, previous, writeOnce } from '../utils/device-drafts'
import { ReportNumberError, reportSeries } from '../utils/report-number'
/**
 * Laporan Retribusi Routes
 *
 * Handles CRUD operations for Laporan Retribusi with permission-based access
 *
 * Endpoints:
 * - GET /api/laporan-retribusi - List all with pagination, search, filter
 * - GET /api/laporan-retribusi/:id - Get detail by ID
 * - POST /api/laporan-retribusi - Create new
 * - PUT /api/laporan-retribusi/:id - Update
 * - DELETE /api/laporan-retribusi/:id - Soft delete
 * - POST /api/laporan-retribusi/:id/submit - Submit laporan (draft → submitted)
 * - POST /api/laporan-retribusi/:id/reject - Reject laporan (admin only, submitted → rejected)
 *
 * Status Flow:
 * - draft: User sedang input data
 * - submitted: Data sudah dikirim, siap dicetak
 * - rejected: Admin tolak karena ada kesalahan, user bisa memperbaiki dan mengirim ulang
 *
 * Permission Rules:
 * - Admin: Full access to all laporan
 * - OPD User: Only access laporan for their assigned OPD and jenis retribusi
 *
 * Auth: Required (JWT)
 * Last Updated: 2025-11-14
 */

import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { type NextFunction, type Request, type Response, Router } from 'express'
import { z } from 'zod'
import { db } from '../../src/lib/db'
import {
  jenisRetribusi,
  laporanRetribusi,
  notifications,
  opd,
  opdPelayanan,
  settings,
  users,
} from '../../src/lib/db/schema'
import { moneyText } from '../../src/lib/revenue'
import { authMiddleware } from '../middleware/auth'
import { discardUpload, readUpload, saveUpload, sendUpload, upload } from '../middleware/upload'
import { generateLaporanListExcel } from '../utils/laporan-list-excel-generator'
import { generateLaporanListPDF } from '../utils/laporan-list-pdf-generator'
import { generateLaporanPDF } from '../utils/pdf-generator'
import { category, service } from '../utils/revenue'

export const laporanRetribusiRouter = Router()
laporanRetribusiRouter.get('/device-key', authMiddleware, deviceKey)

// Validation schemas
const laporanRetribusiCreateSchema = z.object({
  opdId: z.coerce.number().int().positive(),
  jenisRetribusiId: z.coerce.number().int().positive(),
  tanggalSetor: z
    .string()
    .refine((v) => {
      const date = new Date(`${v.slice(0, 10)}T00:00:00Z`)
      return (
        /^\d{4}-\d{2}-\d{2}(?:T.+)?$/.test(v) &&
        Number.isFinite(Date.parse(v)) &&
        Number.isFinite(+date) &&
        date.toISOString().slice(0, 10) === v.slice(0, 10)
      )
    }, 'Tanggal setor tidak valid')
    .transform((v) => v.slice(0, 10)),
  nominal: z.string().regex(/^\d+(\.\d{1,2})?$/),
  keterangan: z.string().optional(),
  fileBukti: z.never().optional(),
  // nomorLaporan will be auto-generated
})

const laporanRetribusiUpdateSchema = laporanRetribusiCreateSchema.partial()

const laporanRetribusiQuerySchema = z.object({
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(5000).optional().default(10),
  search: z.string().optional(),
  opdId: z.coerce.number().int().positive().optional(),
  jenisRetribusiId: z.coerce.number().int().positive().optional(),
  status: z.enum(['draft', 'submitted', 'verified', 'rejected', 'all']).optional().default('all'),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  sortBy: z
    .enum([
      'nomorLaporan',
      'opdNama',
      'jenisRetribusiNama',
      'tanggalSetor',
      'nominal',
      'status',
      'createdAt',
    ])
    .optional()
    .default('tanggalSetor'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
})

// Count, list and both exports must use exactly the same scope and filters.
function reportScope(
  {
    search,
    opdId,
    jenisRetribusiId,
    status,
    startDate,
    endDate,
  }: z.infer<typeof laporanRetribusiQuerySchema>,
  user: Request['user']
) {
  const pattern = search?.trim() ? `%${search.trim()}%` : undefined
  return and(
    sql`${laporanRetribusi.deletedAt} IS NULL`,
    user?.role === 'admin'
      ? undefined
      : user?.userId
        ? eq(laporanRetribusi.submittedBy, user.userId)
        : sql`false`,
    opdId ? eq(laporanRetribusi.opdId, opdId) : undefined,
    jenisRetribusiId ? eq(laporanRetribusi.jenisRetribusiId, jenisRetribusiId) : undefined,
    status !== 'all' ? eq(laporanRetribusi.status, status) : undefined,
    startDate ? sql`${laporanRetribusi.tanggalSetor} >= ${startDate}` : undefined,
    endDate ? sql`${laporanRetribusi.tanggalSetor} < (${endDate}::date + 1)` : undefined,
    pattern
      ? or(
          ilike(laporanRetribusi.nomorLaporan, pattern),
          ilike(laporanRetribusi.keterangan, pattern),
          ilike(opd.nama, pattern),
          ilike(jenisRetribusi.nama, pattern)
        )
      : undefined
  )
}

/**
 * GET /api/laporan-retribusi
 * List all laporan with pagination, search, and filter
 * Permission: Admin sees all, OPD user sees only their assigned laporan
 */
laporanRetribusiRouter.get('/', authMiddleware, async (req, res, next) => {
  try {
    const query = laporanRetribusiQuerySchema.parse(req.query)
    const { page, limit, sortBy, sortOrder } = query
    const whereClause = reportScope(query, req.user)

    // Get total count
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(laporanRetribusi)
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .where(whereClause)

    // Map sortBy to actual table columns
    const sortColumnMap: Record<string, any> = {
      nomorLaporan: laporanRetribusi.nomorLaporan,
      opdNama: opd.nama,
      jenisRetribusiNama: jenisRetribusi.nama,
      tanggalSetor: laporanRetribusi.tanggalSetor,
      nominal: laporanRetribusi.nominal,
      status: laporanRetribusi.status,
      createdAt: laporanRetribusi.createdAt,
    }

    // Get the actual column to sort by, default to tanggalSetor if not found
    const sortColumn = sortColumnMap[sortBy] || laporanRetribusi.tanggalSetor

    // Get paginated data with joins
    const data = await db
      .select({
        id: laporanRetribusi.id,
        nomorLaporan: laporanRetribusi.nomorLaporan,
        opdId: laporanRetribusi.opdId,
        opdKode: opd.kode,
        opdNama: opd.nama,
        jenisRetribusiId: laporanRetribusi.jenisRetribusiId,
        jenisRetribusiKode: jenisRetribusi.kode,
        jenisRetribusiNama: jenisRetribusi.nama,
        tanggalSetor: laporanRetribusi.tanggalSetor,
        nominal: laporanRetribusi.nominal,
        keterangan: laporanRetribusi.keterangan,
        fileBukti: laporanRetribusi.fileBukti,
        status: laporanRetribusi.status,
        submittedBy: laporanRetribusi.submittedBy,
        submittedByName: users.fullName,
        submittedAt: laporanRetribusi.submittedAt,
        verifiedBy: laporanRetribusi.verifiedBy,
        verifiedAt: laporanRetribusi.verifiedAt,
        rejectionReason: laporanRetribusi.rejectionReason,
        createdAt: laporanRetribusi.createdAt,
        updatedAt: laporanRetribusi.updatedAt,
      })
      .from(laporanRetribusi)
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .leftJoin(users, eq(laporanRetribusi.submittedBy, users.id))
      .where(whereClause)
      .orderBy(sortOrder === 'desc' ? desc(sortColumn) : sortColumn, desc(laporanRetribusi.id))
      .limit(limit)
      .offset((page - 1) * limit)

    res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query parameters',
        errors: error.issues,
      })
    }
    next(error)
  }
})

// Both formats use the work-list filters. This is a register, not a revenue summary.
async function registerExport(
  params: z.infer<typeof laporanRetribusiQuerySchema>,
  user: Request['user']
) {
  const { status, startDate, endDate, search, opdId, jenisRetribusiId } = params

  // Fetch data
  const data = await db
    .select({
      nomorLaporan: laporanRetribusi.nomorLaporan,
      opdNama: opd.nama,
      jenisRetribusiNama: jenisRetribusi.nama,
      kategori: category,
      deskripsi: service,
      jenisPelayanan: service,
      tanggalSetor: laporanRetribusi.tanggalSetor,
      nominal: laporanRetribusi.nominal,
      keterangan: laporanRetribusi.keterangan,
      status: laporanRetribusi.status,
      submittedByName: users.fullName,
      createdAt: laporanRetribusi.createdAt,
    })
    .from(laporanRetribusi)
    .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
    .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
    .leftJoin(users, eq(laporanRetribusi.submittedBy, users.id))
    .where(reportScope(params, user))
    .orderBy(laporanRetribusi.tanggalSetor)

  // Convert nominal from string to number (decimal from DB returns as string)
  const processedData = data.map((item) => ({
    ...item,
    nominal: Number(item.nominal),
    opdNama: item.opdNama || '',
    jenisRetribusiNama: item.jenisRetribusiNama?.trim() || 'Tanpa jenis retribusi',
    jenisPelayanan: item.jenisPelayanan || '',
    keterangan: item.keterangan || '',
  }))

  // Calculate total
  const totalNominal = `Rp ${moneyText(data.map((row) => row.nominal))}`

  // Build filter description
  const filterParts = []
  if (search?.trim()) filterParts.push(`Pencarian: ${search.trim()}`)
  if (opdId) filterParts.push(`OPD: ${opdId}`)
  if (jenisRetribusiId) filterParts.push(`Jenis: ${jenisRetribusiId}`)
  if (status && status !== 'all')
    filterParts.push(
      `Status: ${{ draft: 'Draf', submitted: 'Verifikasi', verified: 'Final', rejected: 'Ditolak' }[status]}`
    )
  if (startDate && endDate) filterParts.push(`Periode: ${startDate} s/d ${endDate}`)
  else if (startDate) filterParts.push(`Dari: ${startDate}`)
  else if (endDate) filterParts.push(`Sampai: ${endDate}`)

  return {
    rows: processedData,
    metadata: {
      title: 'DAFTAR LAPORAN RETRIBUSI DAERAH',
      filters: filterParts.join(' | ') || undefined,
      totalNominal,
      totalLaporan: data.length,
    },
  }
}

for (const format of ['excel', 'pdf']) {
  laporanRetribusiRouter.get(`/export/${format}`, authMiddleware, async (req, res, next) => {
    try {
      const parsed = laporanRetribusiQuerySchema.safeParse(req.query)
      if (!parsed.success)
        return res.status(400).json({ success: false, message: 'Filter tidak valid' })
      const { rows, metadata } = await registerExport(parsed.data, req.user)
      if (format === 'pdf') return await generateLaporanListPDF(rows, metadata, res)
      const buffer = await generateLaporanListExcel(rows, metadata)
      // Send file
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Laporan-Retribusi-${businessDay()}.xlsx"`
      )
      res.send(buffer)
    } catch (error) {
      next(error)
    }
  })
}

/**
 * GET /api/laporan-retribusi/check-duplicate
 * Check for duplicate laporan
 * Returns { exists: boolean, data?: Laporan }
 */
laporanRetribusiRouter.get('/check-duplicate', authMiddleware, async (req, res, next) => {
  try {
    const { opdId, jenisRetribusiId, tanggalSetor, nominal, excludeId } = req.query

    if (!opdId || !jenisRetribusiId || !tanggalSetor || !nominal) {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameters',
      })
    }

    const conditions = [
      eq(laporanRetribusi.opdId, Number(opdId)),
      eq(laporanRetribusi.jenisRetribusiId, Number(jenisRetribusiId)),
      sql`DATE(${laporanRetribusi.tanggalSetor}) = DATE(${tanggalSetor})`,
      eq(laporanRetribusi.nominal, String(nominal)),
      sql`${laporanRetribusi.deletedAt} IS NULL`,
      sql`${laporanRetribusi.status} != 'rejected'`,
    ]

    if (req.user?.role !== 'admin') {
      if (!req.user?.opdId || Number(opdId) !== req.user.opdId) return res.sendStatus(403)
      conditions.push(eq(laporanRetribusi.submittedBy, req.user.userId))
    }
    if (excludeId) {
      conditions.push(sql`${laporanRetribusi.id} != ${Number(excludeId)}`)
    }

    const [existing] = await db
      .select({
        id: laporanRetribusi.id,
        nomorLaporan: laporanRetribusi.nomorLaporan,
        status: laporanRetribusi.status,
        submittedByName: users.fullName,
      })
      .from(laporanRetribusi)
      .leftJoin(users, eq(laporanRetribusi.submittedBy, users.id))
      .where(and(...conditions))
      .limit(1)

    res.json({
      success: true,
      exists: !!existing,
      data: existing || null,
    })
  } catch (error) {
    next(error)
  }
})

// Resolve an attachment from the authorized record, never a path from the caller.
laporanRetribusiRouter.get('/:id/bukti', authMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.sendStatus(400)
    if (!req.user) return res.sendStatus(401)
    const [row] = await db
      .select({ file: laporanRetribusi.fileBukti })
      .from(laporanRetribusi)
      .where(
        and(
          eq(laporanRetribusi.id, id),
          sql`${laporanRetribusi.deletedAt} is null`,
          req.user.role === 'admin' ? undefined : eq(laporanRetribusi.submittedBy, req.user.userId)
        )
      )
    return sendUpload(res, await readUpload('fileBukti', row?.file))
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/laporan-retribusi/:id
 * Get laporan detail by ID
 * Permission: Admin sees all, OPD user sees only their assigned laporan
 */
laporanRetribusiRouter.get('/:id', authMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id)

    const [laporan] = await db
      .select({
        id: laporanRetribusi.id,
        nomorLaporan: laporanRetribusi.nomorLaporan,
        opdId: laporanRetribusi.opdId,
        opdKode: opd.kode,
        opdNama: opd.nama,
        jenisRetribusiId: laporanRetribusi.jenisRetribusiId,
        jenisRetribusiKode: jenisRetribusi.kode,
        jenisRetribusiNama: jenisRetribusi.nama,
        tanggalSetor: laporanRetribusi.tanggalSetor,
        nominal: laporanRetribusi.nominal,
        keterangan: laporanRetribusi.keterangan,
        fileBukti: laporanRetribusi.fileBukti,
        status: laporanRetribusi.status,
        submittedBy: laporanRetribusi.submittedBy,
        submittedByName: users.fullName,
        submittedAt: laporanRetribusi.submittedAt,
        verifiedBy: laporanRetribusi.verifiedBy,
        verifiedAt: laporanRetribusi.verifiedAt,
        rejectionReason: laporanRetribusi.rejectionReason,
        createdAt: laporanRetribusi.createdAt,
        version: sql<string>`laporan_retribusi.xmin::text`,
        updatedAt: laporanRetribusi.updatedAt,
      })
      .from(laporanRetribusi)
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .leftJoin(users, eq(laporanRetribusi.submittedBy, users.id))
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan',
      })
    }

    // Permission check: Operator can only see their own laporan
    if (req.user?.role !== 'admin' && req.user?.userId !== laporan.submittedBy) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Anda hanya dapat melihat laporan yang Anda buat.',
      })
    }

    res.json({
      success: true,
      data: laporan,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/laporan-retribusi
 * Create new laporan
 * Permission: Admin can create for any OPD, OPD user can only create for their assigned OPD and jenis retribusi
 */
laporanRetribusiRouter.post(
  '/',
  authMiddleware,
  upload('fileBukti'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Check if user is authenticated
      if (!req.user?.userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized. User not authenticated.',
        })
      }

      const validatedData = laporanRetribusiCreateSchema.parse(req.body)

      // Permission check: OPD user can only create for their OPD
      if (req.user?.role !== 'admin') {
        if (!req.user?.opdId) {
          return res.status(403).json({
            success: false,
            message: 'Akses ditolak. Anda belum di-assign ke OPD.',
          })
        }

        if (validatedData.opdId !== req.user.opdId) {
          return res.status(403).json({
            success: false,
            message: 'Akses ditolak. Anda hanya dapat membuat laporan untuk OPD Anda.',
          })
        }

        // Check if OPD user has access to this jenis retribusi
        const [opdPelayananRelation] = await db
          .select()
          .from(opdPelayanan)
          .leftJoin(opd, eq(opdPelayanan.kodeOpd, opd.kode))
          .leftJoin(jenisRetribusi, eq(opdPelayanan.namaJenisRetribusi, jenisRetribusi.nama))
          .where(
            and(
              eq(opd.id, validatedData.opdId),
              eq(jenisRetribusi.id, validatedData.jenisRetribusiId),
              eq(opdPelayanan.isActive, true)
            )
          )

        if (!opdPelayananRelation) {
          return res.status(403).json({
            success: false,
            message: 'Akses ditolak. Jenis retribusi ini tidak di-assign ke OPD Anda.',
          })
        }
      }

      // Check if OPD exists
      const [opdData] = await db.select().from(opd).where(eq(opd.id, validatedData.opdId))
      if (!opdData) {
        return res.status(404).json({
          success: false,
          message: 'OPD tidak ditemukan',
        })
      }

      // Check if jenis retribusi exists and get kategori & deskripsi
      const [jenisRetribusiData] = await db
        .select({
          jenisRetribusiId: jenisRetribusi.id,
          jenisRetribusiNama: jenisRetribusi.nama,
          kategori: jenisRetribusi.kategori,
          deskripsi: jenisRetribusi.deskripsi,
        })
        .from(jenisRetribusi)
        .where(eq(jenisRetribusi.id, validatedData.jenisRetribusiId))

      if (!jenisRetribusiData) {
        return res.status(404).json({
          success: false,
          message: 'Jenis retribusi tidak ditemukan',
        })
      }

      const input = deviceOptions(req)
      if (input && !req.file)
        return res.status(400).json({ success: false, message: 'Pilih bukti pembayaran.' })
      const userId = req.user.userId
      const saved = await writeOnce(input, async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(712, ${validatedData.opdId}::int)`)
        const [setting] = await tx
          .select({ value: settings.value })
          .from(settings)
          .where(eq(settings.key, 'nomor_laporan_format'))
        const series = reportSeries(setting?.value, opdData.kode, validatedData.tanggalSetor)
        // Unique numbers survive soft deletion, changes to deposit dates and OPD reassignment.
        const issued = await tx
          .select({ number: laporanRetribusi.nomorLaporan })
          .from(laporanRetribusi)
          .where(
            and(
              sql`starts_with(${laporanRetribusi.nomorLaporan}, ${series.prefix})`,
              sql`right(${laporanRetribusi.nomorLaporan}, char_length(${series.suffix}::text)) = ${series.suffix}`
            )
          )
        const first = series.next(issued)
        const fileBukti = await saveUpload(req)
        // A writer outside this OPD lock may still take a number. Reuse just this upload.
        for (let offset = 0n; offset < 8n; offset++) {
          const nomorLaporan = series.render(first + offset)
          const [newLaporan] = await tx
            .insert(laporanRetribusi)
            .values({
              opdId: validatedData.opdId,
              jenisRetribusiId: validatedData.jenisRetribusiId,
              kategori: jenisRetribusiData.kategori,
              deskripsi: jenisRetribusiData.deskripsi,
              createdAt: new Date(),
              updatedAt: new Date(),
              tanggalSetor: new Date(validatedData.tanggalSetor),
              nominal: validatedData.nominal,
              keterangan: validatedData.keterangan || null,
              fileBukti,
              nomorLaporan,
              submittedBy: userId,
              status: 'draft',
            })
            .onConflictDoNothing({ target: laporanRetribusi.nomorLaporan })
            .returning()
          if (newLaporan) return newLaporan
        }
        throw new ReportNumberError('Nomor laporan sedang dipakai. Coba lagi pada draf yang sama.')
      })
      if (!saved) return conflict(res)
      if (req.file) req.file.path = ''
      res.status(201).json({
        success: true,
        message: 'Laporan berhasil dibuat',
        data: saved,
      })
    } catch (error) {
      await discardUpload(req)
      if (error instanceof ReportNumberError)
        return res.status(409).json({ success: false, message: error.message })
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          message: 'Data tidak valid',
          errors: error.issues,
        })
      }
      next(error)
    }
  }
)

/**
 * PUT /api/laporan-retribusi/:id
 * Update laporan
 * Permission: Admin can update any, OPD user can only update their own draft/rejected laporan
 */
laporanRetribusiRouter.put(
  '/:id',
  authMiddleware,
  upload('fileBukti'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Check if user is authenticated
      if (!req.user?.userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized. User not authenticated.',
        })
      }

      const id = Number(req.params.id)
      const validatedData = laporanRetribusiUpdateSchema.parse(req.body)
      const input = deviceOptions(req)
      if (input && !input.baseVersion) return conflict(res)

      // Check if laporan exists
      const [existing] = await db
        .select()
        .from(laporanRetribusi)
        .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Laporan tidak ditemukan',
        })
      }

      // Permission check
      if (req.user?.role !== 'admin') {
        if (
          !req.user?.opdId ||
          existing.opdId !== req.user.opdId ||
          (validatedData.opdId !== undefined && validatedData.opdId !== req.user.opdId)
        )
          return res.status(403).json({ success: false, message: 'OPD tidak sesuai dengan akun.' })
        // Operator can only update their own laporan
        if (req.user?.userId !== existing.submittedBy) {
          return res.status(403).json({
            success: false,
            message: 'Akses ditolak. Anda hanya dapat mengubah laporan yang Anda buat.',
          })
        }
      }
      // Authenticate and check ownership before acknowledging an earlier successful send.
      if (input) {
        const replay = await previous(db, input)
        if (replay !== undefined)
          return replay ? res.json({ success: true, data: replay }) : conflict(res)
        if (!req.file && !existing.fileBukti)
          return res.status(400).json({ success: false, message: 'Pilih bukti pembayaran.' })
        if (
          req.user.role === 'operator' &&
          validatedData.jenisRetribusiId !== undefined &&
          validatedData.jenisRetribusiId !== existing.jenisRetribusiId
        ) {
          const [allowed] = await db
            .select({ id: opdPelayanan.id })
            .from(opdPelayanan)
            .innerJoin(opd, eq(opdPelayanan.kodeOpd, opd.kode))
            .innerJoin(jenisRetribusi, eq(opdPelayanan.namaJenisRetribusi, jenisRetribusi.nama))
            .where(
              and(
                eq(opd.id, existing.opdId),
                eq(jenisRetribusi.id, validatedData.jenisRetribusiId),
                eq(opdPelayanan.isActive, true)
              )
            )
          if (!allowed)
            return res
              .status(403)
              .json({ success: false, message: 'Jenis retribusi tidak sesuai dengan OPD.' })
        }
      }
      if (input || req.user.role !== 'admin') {
        // Device saves can never modify a submitted or final report.
        if (existing.status !== 'draft' && existing.status !== 'rejected') {
          return res.status(403).json({
            success: false,
            message:
              'Akses ditolak. Hanya laporan dengan status draft atau rejected yang dapat diubah.',
          })
        }
      }

      // If jenisRetribusiId changed, fetch new kategori & deskripsi
      let kategoriData = null
      let deskripsiData = null
      if (validatedData.jenisRetribusiId) {
        const [jenisRetribusiData] = await db
          .select({
            kategori: jenisRetribusi.kategori,
            deskripsi: jenisRetribusi.deskripsi,
          })
          .from(jenisRetribusi)
          .where(eq(jenisRetribusi.id, validatedData.jenisRetribusiId))

        if (jenisRetribusiData) {
          kategoriData = jenisRetribusiData.kategori
          deskripsiData = jenisRetribusiData.deskripsi
        }
      }

      // Update laporan
      const updateData: any = {
        updatedAt: new Date(),
      }
      if (validatedData.opdId) updateData.opdId = validatedData.opdId
      if (validatedData.jenisRetribusiId) {
        updateData.jenisRetribusiId = validatedData.jenisRetribusiId
        if (kategoriData) updateData.kategori = kategoriData
        if (deskripsiData) updateData.deskripsi = deskripsiData
      }
      if (
        validatedData.tanggalSetor &&
        validatedData.tanggalSetor !== existing.tanggalSetor.toISOString().slice(0, 10)
      )
        updateData.tanggalSetor = new Date(validatedData.tanggalSetor)
      if (validatedData.nominal) updateData.nominal = validatedData.nominal
      if (validatedData.keterangan !== undefined) updateData.keterangan = validatedData.keterangan
      const saved = await writeOnce(input, async (tx) => {
        const fileBukti = await saveUpload(req)
        if (fileBukti) updateData.fileBukti = fileBukti

        const [updated] = await tx
          .update(laporanRetribusi)
          .set(updateData)
          .where(
            and(
              eq(laporanRetribusi.id, id),
              input ? sql`xmin::text = ${input.baseVersion}` : undefined,
              eq(laporanRetribusi.status, existing.status),
              sql`${laporanRetribusi.deletedAt} IS NULL`
            )
          )
          .returning()
        return updated
      })
      if (!saved) {
        await discardUpload(req)
        return conflict(res)
      }
      if (req.file) req.file.path = ''
      res.json({
        success: true,
        message: 'Laporan berhasil diperbarui',
        data: saved,
      })
    } catch (error) {
      await discardUpload(req)
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          message: 'Data tidak valid',
          errors: error.issues,
        })
      }
      next(error)
    }
  }
)

/**
 * DELETE /api/laporan-retribusi/:id
 * Soft delete laporan
 * Permission: Admin can delete any, OPD user can only delete their own draft laporan
 */
laporanRetribusiRouter.delete('/:id', authMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id)

    // Check if laporan exists
    const [existing] = await db
      .select()
      .from(laporanRetribusi)
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan',
      })
    }

    // Permission check
    if (req.user?.role !== 'admin') {
      // Operator can only delete their own laporan
      if (req.user?.userId !== existing.submittedBy) {
        return res.status(403).json({
          success: false,
          message: 'Akses ditolak. Anda hanya dapat menghapus laporan yang Anda buat.',
        })
      }
    }

    // Only draft laporan can be deleted
    if (existing.status !== 'draft') {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Hanya laporan dengan status draft yang dapat dihapus.',
      })
    }

    // Soft delete
    const [changed] = await db
      .update(laporanRetribusi)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(laporanRetribusi.id, id),
          eq(laporanRetribusi.status, 'draft'),
          sql`${laporanRetribusi.deletedAt} IS NULL`
        )
      )
      .returning({ id: laporanRetribusi.id })
    if (!changed)
      return res
        .status(409)
        .json({ success: false, message: 'Status laporan sudah berubah. Muat ulang daftar.' })

    res.json({
      success: true,
      message: 'Laporan berhasil dihapus',
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/laporan-retribusi/:id/submit
 * Submit laporan (draft → submitted)
 * Permission: Owner of laporan can submit
 */
laporanRetribusiRouter.post('/:id/submit', authMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id)

    // Check if laporan exists
    const [existing] = await db
      .select()
      .from(laporanRetribusi)
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan',
      })
    }

    // Permission check
    if (
      req.user?.role !== 'admin' &&
      (req.user?.opdId !== existing.opdId || req.user?.userId !== existing.submittedBy)
    ) {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak.',
      })
    }

    // Can only submit draft or rejected laporan
    if (existing.status !== 'draft' && existing.status !== 'rejected') {
      return res.status(400).json({
        success: false,
        message: 'Hanya laporan dengan status draft atau rejected yang dapat disubmit.',
      })
    }

    // Update status to submitted
    const [changed] = await db
      .update(laporanRetribusi)
      .set({
        status: 'submitted',
        rejectionReason: null,
        verifiedAt: null,
        verifiedBy: null,
        submittedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(laporanRetribusi.id, id),
          inArray(laporanRetribusi.status, ['draft', 'rejected']),
          sql`${laporanRetribusi.deletedAt} IS NULL`
        )
      )
      .returning({ id: laporanRetribusi.id })
    if (!changed)
      return res
        .status(409)
        .json({ success: false, message: 'Status laporan sudah berubah. Muat ulang daftar.' })

    // ── Buat notifikasi untuk semua admin ──
    try {
      const adminUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'admin'))

      if (adminUsers.length > 0) {
        const notifValues = adminUsers.map((admin) => ({
          userId: admin.id,
          type: 'info',
          title: 'Laporan Baru',
          message: `Laporan baru ${existing.nomorLaporan} menunggu verifikasi.`,
          laporanId: id,
          isRead: false,
        }))

        await db
          .insert(notifications)
          .values(notifValues)
          .catch(() => {})
      }
    } catch (_e) {
      // Abaikan jika notifikasi gagal
    }

    res.json({
      success: true,
      message: 'Laporan berhasil disubmit',
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/laporan-retribusi/:id/reject
 * Reject laporan (admin only, submitted → rejected)
 */
laporanRetribusiRouter.post('/:id/reject', authMiddleware, async (req, res, next) => {
  try {
    // Admin only
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Hanya admin yang dapat menolak laporan.',
      })
    }

    const id = Number(req.params.id)
    const { rejectionReason } = req.body

    if (typeof rejectionReason !== 'string' || !rejectionReason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Alasan penolakan wajib diisi',
      })
    }

    // Check if laporan exists
    const [existing] = await db
      .select()
      .from(laporanRetribusi)
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan',
      })
    }

    // Can only reject submitted laporan
    if (existing.status !== 'submitted') {
      return res.status(400).json({
        success: false,
        message: 'Hanya laporan dengan status submitted yang dapat ditolak.',
      })
    }

    // Update status to rejected
    const [changed] = await db
      .update(laporanRetribusi)
      .set({
        status: 'rejected',
        rejectionReason: rejectionReason.trim(),
        verifiedBy: req.user.userId,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(laporanRetribusi.id, id),
          eq(laporanRetribusi.status, 'submitted'),
          sql`${laporanRetribusi.deletedAt} IS NULL`
        )
      )
      .returning({ id: laporanRetribusi.id })
    if (!changed)
      return res
        .status(409)
        .json({ success: false, message: 'Status laporan sudah berubah. Muat ulang daftar.' })

    // ── Buat notifikasi untuk operator pemilik laporan ──
    await db
      .insert(notifications)
      .values({
        userId: existing.submittedBy,
        type: 'rejected',
        title: 'Laporan Ditolak',
        message: `Laporan ${existing.nomorLaporan} ditolak. Alasan: ${rejectionReason}`,
        laporanId: id,
        isRead: false,
      })
      .catch(() => {
        /* Notif gagal tidak block response */
      })

    res.json({
      success: true,
      message: 'Laporan berhasil ditolak',
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/laporan-retribusi/:id/verify
 * Verify laporan (admin only, submitted → verified)
 */
laporanRetribusiRouter.post('/:id/verify', authMiddleware, async (req, res, next) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Hanya admin yang dapat menyetujui laporan.',
      })
    }

    const id = Number(req.params.id)

    const [existing] = await db
      .select()
      .from(laporanRetribusi)
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan' })
    }

    if (existing.status !== 'submitted') {
      return res.status(400).json({
        success: false,
        message: 'Hanya laporan dengan status submitted yang dapat diverifikasi.',
      })
    }

    const [changed] = await db
      .update(laporanRetribusi)
      .set({
        status: 'verified',
        verifiedBy: req.user.userId,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(laporanRetribusi.id, id),
          eq(laporanRetribusi.status, 'submitted'),
          sql`${laporanRetribusi.deletedAt} IS NULL`
        )
      )
      .returning({ id: laporanRetribusi.id })
    if (!changed)
      return res
        .status(409)
        .json({ success: false, message: 'Status laporan sudah berubah. Muat ulang daftar.' })

    // ── Buat notifikasi untuk operator ──
    await db
      .insert(notifications)
      .values({
        userId: existing.submittedBy,
        type: 'approved',
        title: 'Laporan Disetujui',
        message: `Laporan ${existing.nomorLaporan} telah diverifikasi dan disetujui.`,
        laporanId: id,
        isRead: false,
      })
      .catch(() => {
        /* Notif gagal tidak block response */
      })

    res.json({ success: true, message: 'Laporan berhasil diverifikasi' })
  } catch (error) {
    next(error)
  }
})

/**
 * PATCH /api/laporan-retribusi/bulk-status
 * Bulk approve atau reject laporan (admin only)
 * Body: { ids: number[], action: 'verify' | 'reject', rejectionReason?: string }
 */
laporanRetribusiRouter.patch('/bulk-status', authMiddleware, async (req, res, next) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Akses ditolak.' })
    }

    const { ids, action, rejectionReason } = req.body

    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.some((id) => !Number.isSafeInteger(id) || id <= 0)
    ) {
      return res
        .status(400)
        .json({ success: false, message: 'ids wajib berupa array tidak kosong' })
    }
    if (!['verify', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'action harus verify atau reject' })
    }
    if (action === 'reject' && (typeof rejectionReason !== 'string' || !rejectionReason.trim())) {
      return res
        .status(400)
        .json({ success: false, message: 'rejectionReason wajib diisi untuk reject' })
    }

    const idList = [...new Set<number>(ids.map(Number))]
    // Test eligibility at write time, including concurrent decisions.
    const validRows = await db
      .update(laporanRetribusi)
      .set({
        status: action === 'verify' ? 'verified' : 'rejected',
        verifiedBy: req.user.userId,
        verifiedAt: new Date(),
        updatedAt: new Date(),
        rejectionReason: action === 'reject' ? rejectionReason.trim() : null,
      })
      .where(
        and(
          inArray(laporanRetribusi.id, idList),
          eq(laporanRetribusi.status, 'submitted'),
          sql`${laporanRetribusi.deletedAt} IS NULL`
        )
      )
      .returning({
        id: laporanRetribusi.id,
        submittedBy: laporanRetribusi.submittedBy,
        nomorLaporan: laporanRetribusi.nomorLaporan,
      })

    if (!validRows.length) {
      return res.json({
        success: true,
        message: 'Status laporan sudah berubah.',
        processed: 0,
        skipped: idList.length,
      })
    }

    // Buat notifikasi untuk setiap operator
    const notifValues = validRows.map((r) => ({
      userId: r.submittedBy,
      type: action === 'verify' ? 'approved' : 'rejected',
      title: action === 'verify' ? 'Laporan Disetujui' : 'Laporan Ditolak',
      message:
        action === 'verify'
          ? `Laporan ${r.nomorLaporan} telah diverifikasi dan disetujui.`
          : `Laporan ${r.nomorLaporan} ditolak. Alasan: ${rejectionReason}`,
      laporanId: r.id,
      isRead: false,
    }))
    await db
      .insert(notifications)
      .values(notifValues)
      .catch(() => {})

    res.json({
      success: true,
      message: `${validRows.length} laporan berhasil di-${action === 'verify' ? 'verifikasi' : 'tolak'}`,
      processed: validRows.length,
      skipped: idList.length - validRows.length,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/laporan-retribusi/:id/pdf
 * Generate and download PDF for laporan
 * Permission: Admin can download any, OPD user can only download their own
 */
laporanRetribusiRouter.get('/:id/pdf', authMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id)

    // Get laporan with joins
    const [laporan] = await db
      .select({
        id: laporanRetribusi.id,
        nomorLaporan: laporanRetribusi.nomorLaporan,
        opdNama: opd.nama,
        opdAlamat: opd.alamat,
        opdTelepon: opd.telepon,
        opdEmail: opd.email,
        opdKepala: opd.kepala,
        opdNipKepala: opd.nipKepala,
        jenisRetribusiNama: jenisRetribusi.nama,
        jenisRetribusiKode: jenisRetribusi.kode,
        kategori: category,
        deskripsi: service,
        tanggalSetor: laporanRetribusi.tanggalSetor,
        nominal: laporanRetribusi.nominal,
        keterangan: laporanRetribusi.keterangan,
        fileBukti: laporanRetribusi.fileBukti,
        status: laporanRetribusi.status,
        submittedBy: laporanRetribusi.submittedBy,
        submittedByName: users.fullName,
        submittedAt: laporanRetribusi.submittedAt,
        createdAt: laporanRetribusi.createdAt,
      })
      .from(laporanRetribusi)
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .leftJoin(users, eq(laporanRetribusi.submittedBy, users.id))
      .where(and(eq(laporanRetribusi.id, id), sql`${laporanRetribusi.deletedAt} IS NULL`))

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan',
      })
    }

    // Permission check: Operator can only download their own laporan
    if (req.user?.role !== 'admin') {
      // Get submittedBy for this laporan
      const [laporanUser] = await db
        .select({ submittedBy: laporanRetribusi.submittedBy })
        .from(laporanRetribusi)
        .where(eq(laporanRetribusi.id, id))

      if (laporanUser && laporanUser.submittedBy !== req.user?.userId) {
        return res.status(403).json({
          success: false,
          message: 'Akses ditolak. Anda hanya dapat mengunduh laporan yang Anda buat.',
        })
      }
    }

    // Generate PDF
    await generateLaporanPDF(
      {
        ...laporan,
        opdNama: laporan.opdNama ?? '-',
        jenisRetribusiNama: laporan.jenisRetribusiNama ?? '-',
      },
      res
    )
  } catch (error) {
    next(error)
  }
})
