import { and, eq, sql } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../../src/lib/db'
import {
  jenisRetribusi,
  opd,
  opdPelayanan,
  targetRetribusi as plan,
  laporanRetribusi as report,
  type TargetRealisasiMatrix,
  type TargetRealisasiRekap,
  targetOpd,
} from '../../src/lib/db/schema'
import { achievement, sumMoney } from '../../src/lib/revenue'
import { businessNow } from '../utils/business-time'
import { revenueScope, ymd } from '../utils/revenue'
import { generateTargetRealisasiExcel } from '../utils/target-realisasi-excel-generator'
import { generateTargetRealisasiPdf } from '../utils/target-realisasi-pdf-generator'

export const laporanTargetRealisasiRouter = Router()

// Keep the plan even when no qualifying report exists. The revenue predicates
// belong on the join, not on the target rows. Both views share this snapshot.
async function readTargets(tahun: number, now: Date, unit?: number) {
  const bulanSekarang =
    tahun < now.getFullYear() ? 12 : tahun > now.getFullYear() ? 1 : now.getMonth() + 1
  const namaBulan = new Date(tahun, bulanSekarang - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
  })
  const month = sql<number | null>`extract(month from ${report.tanggalSetor})::int`
  // One active service link per OPD and type, one allocation per plan and OPD.
  // Joining only this OPD prevents multiplying the global admin figures.
  const assigned = unit ? targetOpd.nominal : plan.targetNominal
  const source = await db
    .select({
      id: plan.jenisRetribusiId,
      name: jenisRetribusi.nama,
      target: assigned,
      month,
      value: sql<string>`coalesce(sum(${report.nominal}),0)::text`,
    })
    .from(plan)
    .innerJoin(jenisRetribusi, eq(plan.jenisRetribusiId, jenisRetribusi.id))
    .leftJoin(
      targetOpd,
      and(eq(targetOpd.targetId, plan.id), unit ? eq(targetOpd.opdId, unit) : sql`false`)
    )
    .leftJoin(opd, unit ? eq(opd.id, unit) : sql`false`)
    .leftJoin(
      opdPelayanan,
      and(
        eq(opdPelayanan.kodeOpd, opd.kode),
        eq(opdPelayanan.namaJenisRetribusi, jenisRetribusi.nama)
      )
    )
    .leftJoin(
      report,
      and(
        eq(report.jenisRetribusiId, plan.jenisRetribusiId),
        unit ? eq(report.opdId, unit) : undefined,
        ...revenueScope(now, tahun)
      )
    )
    .where(
      and(
        eq(plan.tahun, tahun),
        unit
          ? and(
              eq(opdPelayanan.isActive, true),
              eq(opd.isActive, true),
              sql`${opd.deletedAt} is null`,
              eq(jenisRetribusi.isActive, true),
              sql`${jenisRetribusi.deletedAt} is null`
            )
          : undefined
      )
    )
    .groupBy(plan.jenisRetribusiId, jenisRetribusi.nama, assigned, month)
    .orderBy(jenisRetribusi.nama, plan.jenisRetribusiId)

  const grouped = new Map<number, TargetRealisasiMatrix>()
  for (const item of source) {
    const row = grouped.get(item.id) ?? {
      jenisRetribusiId: item.id,
      namaRetribusi: item.name?.trim() || 'Tanpa jenis retribusi',
      target: item.target === null ? null : Number(item.target),
      bulanan: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, 0])),
      total: 0,
      persentase: 0,
    }
    if (item.month) row.bulanan[item.month] = sumMoney([item.value])
    grouped.set(item.id, row)
  }
  const matrix = Array.from(grouped.values())
  const rekap: TargetRealisasiRekap[] = matrix.map((row) => {
    const { bulanan, jenisRetribusiId, namaRetribusi, target } = row
    const total = sumMoney(Object.values(bulanan))
    const persentase = target === null ? null : achievement(total, target)
    row.total = total
    row.persentase = persentase
    const current = bulanan[bulanSekarang]
    return {
      jenisRetribusiId,
      namaRetribusi,
      target,
      persentase,
      realisasiBulanLalu: sumMoney([total, -current]),
      realisasiBulanIni: current,
      realisasiTotal: total,
      sisaTarget: target === null ? null : sumMoney([target, -total]),
    }
  })
  return { matrix, rekap, bulanSekarang, namaBulan, hariServer: ymd(now) }
}

for (const path of ['matrix', 'rekap', 'export/excel', 'export/pdf']) {
  laporanTargetRealisasiRouter.get(`/${path}`, async (req, res, next) => {
    try {
      const unit = req.user?.role === 'admin' ? undefined : req.user?.opdId
      if (!req.user || (req.user.role !== 'admin' && !unit))
        return res.status(403).json({ success: false, message: 'OPD aktif diperlukan.' })
      const [office] = unit
        ? await db.select({ name: opd.nama, code: opd.kode }).from(opd).where(eq(opd.id, unit))
        : []
      if (unit && !office) return res.sendStatus(403)
      const cakupan = office?.name ?? 'Semua OPD'
      const now = businessNow()
      const year = req.query.tahun ?? String(now.getFullYear())
      const tabel = path.startsWith('export/') ? (req.query.tabel ?? 'rekap') : path
      if (
        typeof year !== 'string' ||
        !/^[1-9][0-9]{3}$/.test(year) ||
        (tabel !== 'matrix' && tabel !== 'rekap')
      ) {
        return res.status(400).json({ success: false, message: 'Periksa tabel dan tahun.' })
      }
      const tahun = Number(year)
      const { matrix, rekap, bulanSekarang, namaBulan, hariServer } = await readTargets(
        tahun,
        now,
        unit
      )
      const data = tabel === 'matrix' ? matrix : rekap
      if (path === tabel)
        return res.json({
          success: true,
          data,
          cakupan,
          tahun,
          bulanSekarang,
          namaBulan,
          hariServer,
        })
      const excel = path === 'export/excel'
      const generate = excel ? generateTargetRealisasiExcel : generateTargetRealisasiPdf
      const buffer = await generate(data, tabel, tahun, namaBulan, hariServer, office?.code)
      res.setHeader(
        'Content-Type',
        excel
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf'
      )
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="target-realisasi-${tabel}-${tahun}.${excel ? 'xlsx' : 'pdf'}"`
      )
      res.send(buffer)
    } catch (error) {
      next(error)
    }
  })
}
