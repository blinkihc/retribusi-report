import { businessNow } from '../utils/business-time'
/**
 * Target Retribusi Routes — Admin Only
 *
 * CRUD untuk mengelola target penerimaan per Jenis Retribusi per Tahun.
 * Target bersifat tahunan (bukan per bulan/OPD).
 *
 * Endpoints:
 * GET    /api/target-retribusi?tahun=2026        List target tahun tertentu
 * POST   /api/target-retribusi                   Buat 1 target
 * PUT    /api/target-retribusi/:id               Update nominal target
 * DELETE /api/target-retribusi/:id               Hapus target
 * POST   /api/target-retribusi/bulk              Simpan banyak sekaligus
 *
 * Auth: Admin only
 */

import { and, eq, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { db } from '../../src/lib/db'
import {
  jenisRetribusi,
  opd,
  opdPelayanan,
  targetOpd,
  targetRetribusi,
} from '../../src/lib/db/schema'
import { sumMoney } from '../../src/lib/revenue'

import { requireAdmin } from '../middleware/auth'
export const targetRetribusiRouter = Router()

targetRetribusiRouter.use(requireAdmin)

const eligible = (
  cx: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  tahun: number
) =>
  cx
    .select({
      targetId: targetRetribusi.id,
      opdId: opd.id,
      nama: opd.nama,
      nominal: targetOpd.nominal,
    })
    .from(targetRetribusi)
    .innerJoin(jenisRetribusi, eq(jenisRetribusi.id, targetRetribusi.jenisRetribusiId))
    .innerJoin(opdPelayanan, eq(opdPelayanan.namaJenisRetribusi, jenisRetribusi.nama))
    .innerJoin(opd, eq(opd.kode, opdPelayanan.kodeOpd))
    .leftJoin(
      targetOpd,
      and(eq(targetOpd.targetId, targetRetribusi.id), eq(targetOpd.opdId, opd.id))
    )
    .where(
      and(
        eq(targetRetribusi.tahun, tahun),
        eq(opdPelayanan.isActive, true),
        eq(opd.isActive, true),
        sql`${opd.deletedAt} IS NULL`,
        eq(jenisRetribusi.isActive, true),
        sql`${jenisRetribusi.deletedAt} IS NULL`
      )
    )
    .orderBy(opd.nama, opd.id)

const money = z
  .union([z.number(), z.string()])
  .transform(String)
  .refine((v) => /^\d{1,13}(?:\.\d{1,2})?$/.test(v))
const allocation = z.object({
  alokasi: z.array(z.object({ opdId: z.number().int().positive(), nominal: money })).min(1),
  targetNominal: money.optional(),
})
targetRetribusiRouter.put('/:id/alokasi', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = allocation.safeParse(req.body)
    if (!Number.isSafeInteger(id) || id <= 0 || !body.success)
      return res.status(400).json({ success: false, message: 'Cek nominal dan OPD.' })
    const { alokasi, targetNominal } = body.data
    const saved = await db.transaction(async (tx) => {
      const [plan] = await tx
        .select()
        .from(targetRetribusi)
        .where(eq(targetRetribusi.id, id))
        .for('update')
      if (!plan) return false
      const units = (await eligible(tx, plan.tahun)).filter((r) => r.targetId === id)
      if (
        units.length !== alokasi.length ||
        units.some((u) => !alokasi.some((a) => a.opdId === u.opdId))
      )
        return false
      const total = targetNominal ?? plan.targetNominal
      if (alokasi.some((a) => Number(a.nominal) > Number(total))) return false
      try {
        if (sumMoney(alokasi.map((a) => a.nominal)) !== Number(total)) return false
      } catch {
        return false
      }
      await tx.delete(targetOpd).where(eq(targetOpd.targetId, id))
      await tx.insert(targetOpd).values(alokasi.map((a) => ({ ...a, targetId: id })))
      await tx
        .update(targetRetribusi)
        .set({ targetNominal: total, updatedAt: new Date() })
        .where(eq(targetRetribusi.id, id))
      return true
    })
    if (!saved)
      return res
        .status(400)
        .json({ success: false, message: 'Periksa semua OPD aktif dan jumlah alokasi.' })
    res.json({ success: true })
  } catch (error) {
    next(error)
  }
})

class Allocated extends Error {}
const conflict = { success: false, message: 'Perbarui nominal beserta alokasi per OPD.' }

/**
 * GET /api/target-retribusi?tahun=2026
 * List semua target untuk tahun tertentu (join dengan jenis retribusi)
 */
targetRetribusiRouter.get('/', async (req, res, next) => {
  try {
    const tahun = Number(req.query.tahun) || businessNow().getFullYear()

    const targets = await db
      .select({
        id: targetRetribusi.id,
        tahun: targetRetribusi.tahun,
        targetNominal: targetRetribusi.targetNominal,
        jenisRetribusiId: targetRetribusi.jenisRetribusiId,
        namaRetribusi: jenisRetribusi.nama,
        kategori: jenisRetribusi.kategori,
        kodeRetribusi: jenisRetribusi.kode,
      })
      .from(targetRetribusi)
      .leftJoin(jenisRetribusi, eq(targetRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .where(eq(targetRetribusi.tahun, tahun))
      .orderBy(jenisRetribusi.nama)

    const options = await eligible(db, tahun)
    const existing = await db
      .select({ id: targetOpd.targetId, unit: targetOpd.opdId })
      .from(targetOpd)
      .innerJoin(targetRetribusi, eq(targetOpd.targetId, targetRetribusi.id))
      .where(eq(targetRetribusi.tahun, tahun))
    res.json({
      success: true,
      data: targets.map((t) => ({
        ...t,
        alokasi: options.filter((r) => r.targetId === t.id),
        allocated: existing.some((r) => r.id === t.id),
        stale: existing.some(
          (r) => r.id === t.id && !options.some((o) => o.targetId === t.id && o.opdId === r.unit)
        ),
        targetNominal: Number(t.targetNominal),
      })),
    })
  } catch (error) {
    if (error instanceof Allocated) return res.status(409).json(conflict)
    next(error)
  }
})

/**
 * POST /api/target-retribusi
 * Buat target baru (1 jenis retribusi)
 */
targetRetribusiRouter.post('/', async (req, res, next) => {
  try {
    const { jenisRetribusiId, tahun, targetNominal } = req.body

    if (!jenisRetribusiId || !tahun || !money.safeParse(targetNominal).success) {
      return res.status(400).json({
        success: false,
        message: 'jenisRetribusiId, tahun, dan targetNominal wajib diisi',
      })
    }

    // Check jika sudah ada target untuk jenis+tahun ini
    const existing = await db
      .select()
      .from(targetRetribusi)
      .where(
        and(
          eq(targetRetribusi.jenisRetribusiId, jenisRetribusiId),
          eq(targetRetribusi.tahun, tahun)
        )
      )
      .limit(1)

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Target untuk jenis retribusi dan tahun ini sudah ada. Gunakan PUT untuk update.',
      })
    }

    const [created] = await db
      .insert(targetRetribusi)
      .values({
        jenisRetribusiId,
        tahun,
        targetNominal: String(targetNominal),
      })
      .returning()

    res.status(201).json({ success: true, data: created })
  } catch (error) {
    if (error instanceof Allocated) return res.status(409).json(conflict)
    next(error)
  }
})

/**
 * PUT /api/target-retribusi/:id
 * Update target nominal
 */
targetRetribusiRouter.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const { targetNominal } = req.body

    if (!money.safeParse(targetNominal).success) {
      return res.status(400).json({ success: false, message: 'targetNominal wajib diisi' })
    }

    const [updated] = await db.transaction(async (tx) => {
      await tx.select().from(targetRetribusi).where(eq(targetRetribusi.id, id)).for('update')
      if ((await tx.select().from(targetOpd).where(eq(targetOpd.targetId, id))).length)
        throw new Allocated()
      return tx
        .update(targetRetribusi)
        .set({ targetNominal: String(targetNominal), updatedAt: new Date() })
        .where(eq(targetRetribusi.id, id))
        .returning()
    })

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Target tidak ditemukan' })
    }

    res.json({ success: true, data: updated })
  } catch (error) {
    if (error instanceof Allocated) return res.status(409).json(conflict)
    next(error)
  }
})

/**
 * DELETE /api/target-retribusi/:id
 */
targetRetribusiRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)

    const [deleted] = await db.delete(targetRetribusi).where(eq(targetRetribusi.id, id)).returning()

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Target tidak ditemukan' })
    }

    res.json({ success: true, message: 'Target berhasil dihapus' })
  } catch (error) {
    if (error instanceof Allocated) return res.status(409).json(conflict)
    next(error)
  }
})

/**
 * POST /api/target-retribusi/bulk
 * Simpan/update banyak target sekaligus untuk 1 tahun
 * Body: { tahun: number, targets: [{ jenisRetribusiId, targetNominal }] }
 */
targetRetribusiRouter.post('/bulk', async (req, res, next) => {
  try {
    const { tahun, targets } = req.body as {
      tahun: number
      targets: { jenisRetribusiId: number; targetNominal: number }[]
    }

    if (!tahun || !Array.isArray(targets) || targets.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'tahun dan targets (array) wajib diisi',
      })
    }

    if (
      targets.some(
        (t) =>
          !money.safeParse(t?.targetNominal).success || !Number.isSafeInteger(t.jenisRetribusiId)
      )
    )
      return res.status(400).json({ success: false, message: 'Periksa target.' })
    const results = await db.transaction(async (tx) => {
      const saved = []

      for (const t of targets) {
        // Upsert: update jika ada, insert jika belum
        const existing = await tx
          .select({ id: targetRetribusi.id })
          .from(targetRetribusi)
          .where(
            and(
              eq(targetRetribusi.jenisRetribusiId, t.jenisRetribusiId),
              eq(targetRetribusi.tahun, tahun)
            )
          )
          .limit(1)
          .for('update')

        if (existing.length > 0) {
          if (
            (await tx.select().from(targetOpd).where(eq(targetOpd.targetId, existing[0].id))).length
          )
            throw new Allocated()
          const [updated] = await tx
            .update(targetRetribusi)
            .set({ targetNominal: String(t.targetNominal), updatedAt: new Date() })
            .where(eq(targetRetribusi.id, existing[0].id))
            .returning()
          saved.push(updated)
        } else {
          const [created] = await tx
            .insert(targetRetribusi)
            .values({
              jenisRetribusiId: t.jenisRetribusiId,
              tahun,
              targetNominal: String(t.targetNominal),
            })
            .returning()
          saved.push(created)
        }
      }

      return saved
    })
    res.json({ success: true, data: results, saved: results.length })
  } catch (error) {
    if (error instanceof Allocated) return res.status(409).json(conflict)
    next(error)
  }
})
