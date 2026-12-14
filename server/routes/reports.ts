import { businessNow } from '../utils/business-time'
/**
 * Reports Routes
 *
 * Aggregate reports and statistics
 */

import { and, eq, type SQL, sql } from 'drizzle-orm'
import { Router } from 'express'
import { db } from '../../src/lib/db'
import { laporanRetribusi, opd } from '../../src/lib/db/schema'
import { moneyText } from '../../src/lib/revenue'
import { authMiddleware, requireAdmin } from '../middleware/auth'
import {
  generateRekapJenisPelayananExcel,
  generateRekapKategoriExcel,
  generateRekapOPDExcel,
} from '../utils/excel-generator'
import {
  generateRekapJenisPelayananPDF,
  generateRekapKategoriPDF,
  generateRekapOPDPDF,
} from '../utils/rekap-pdf-generator'
import { category, revenueScope, service } from '../utils/revenue'

export const reportsRouter = Router()
reportsRouter.use(authMiddleware, requireAdmin)

function scope(query: Record<string, unknown>) {
  const { year, month, opdId } = query
  if (year !== undefined && (typeof year !== 'string' || !/^[1-9][0-9]{3}$/.test(year))) return
  if (
    month !== undefined &&
    (!year || typeof month !== 'string' || !/^(0?[1-9]|1[0-2])$/.test(month))
  )
    return
  if (
    opdId !== undefined &&
    (typeof opdId !== 'string' || !/^[1-9][0-9]*$/.test(opdId) || Number(opdId) > 2147483647)
  )
    return
  const filters = revenueScope(
    businessNow(),
    year ? Number(year) : undefined,
    month ? Number(month) : undefined
  )
  if (opdId) filters.push(eq(laporanRetribusi.opdId, Number(opdId)))
  return filters
}

const totals = {
  jumlahLaporan: sql<number>`count(*)::int`,
  totalNominal: sql<string>`coalesce(sum(${laporanRetribusi.nominal}),0)::text`,
}
const highest = sql`sum(${laporanRetribusi.nominal}) desc`
const byOPD = (filters: SQL[]) =>
  db
    .select({
      opdId: laporanRetribusi.opdId,
      opdKode: opd.kode,
      opdNama: opd.nama,
      ...totals,
    })
    .from(laporanRetribusi)
    .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
    .where(and(...filters))
    .groupBy(laporanRetribusi.opdId, opd.kode, opd.nama)
    .orderBy(highest, laporanRetribusi.opdId)
const byCategory = (filters: SQL[]) =>
  db
    .select({ kategori: category, ...totals })
    .from(laporanRetribusi)
    .where(and(...filters))
    .groupBy(category)
    .orderBy(highest, category)
const byService = (filters: SQL[]) =>
  db
    .select({ kategori: category, jenisPelayanan: service, ...totals })
    .from(laporanRetribusi)
    .where(and(...filters))
    .groupBy(category, service)
    .orderBy(highest, category, service)

async function summary(filters: SQL[]) {
  const [row] = await db
    .select({
      totalLaporan: totals.jumlahLaporan,
      totalNominal: totals.totalNominal,
      jumlahOPD: sql<number>`count(distinct ${laporanRetribusi.opdId})::int`,
    })
    .from(laporanRetribusi)
    .where(and(...filters))
  return row
}

const invalid = { success: false, message: 'Periksa periode, OPD dan jenis rekap.' }
const queries = {
  summary,
  'by-opd': byOPD,
  'by-kategori': byCategory,
  'by-jenis-pelayanan': byService,
}
for (const [name, query] of Object.entries(queries)) {
  reportsRouter.get(`/${name}`, async (req, res, next) => {
    try {
      const filters = scope(req.query)
      if (!filters) return res.status(400).json(invalid)
      res.json({ success: true, data: await query(filters) })
    } catch (error) {
      next(error)
    }
  })
}

const rupiah = (value: string | number) => `Rp ${moneyText(value)}`
function metadata(
  title: string,
  period: string,
  rows: { jumlahLaporan: number; totalNominal: string }[],
  jumlahOPD = 0
) {
  return {
    title,
    period,
    jumlahOPD,
    totalPendapatan: `Rp ${moneyText(rows.map((r) => r.totalNominal))}`,
    totalLaporan: rows.reduce((n, r) => n + r.jumlahLaporan, 0),
  }
}

// Derive the header from the exact rows being printed, even during concurrent updates.
for (const format of ['excel', 'pdf']) {
  reportsRouter.get(`/export/${format}`, async (req, res, next) => {
    try {
      const { type, month, year } = req.query
      const filters = scope(req.query)
      if (!filters || !year || !month) return res.status(400).json(invalid)
      const excel = format === 'excel'
      const period = `${new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
      })} · Final`
      let buffer: Buffer
      let label: string
      if (type === 'opd') {
        const rows = await byOPD(filters)
        const data = rows.map((r) => ({
          kodeOpd: r.opdKode ?? '-',
          namaOpd: r.opdNama ?? 'Tanpa OPD',
          jumlahLaporan: r.jumlahLaporan,
          totalNominal: rupiah(r.totalNominal),
        }))
        const generate = excel ? generateRekapOPDExcel : generateRekapOPDPDF
        buffer = await generate(data, metadata('Laporan Rekap per OPD', period, rows, rows.length))
        label = 'OPD'
      } else if (type === 'kategori') {
        const rows = await byCategory(filters)
        const generate = excel ? generateRekapKategoriExcel : generateRekapKategoriPDF
        buffer = await generate(
          rows.map((r) => ({ ...r, totalNominal: rupiah(r.totalNominal) })),
          metadata('Laporan Rekap per Kategori Retribusi', period, rows)
        )
        label = 'Kategori'
      } else if (type === 'jenis-pelayanan') {
        const rows = await byService(filters)
        const generate = excel ? generateRekapJenisPelayananExcel : generateRekapJenisPelayananPDF
        buffer = await generate(
          rows.map((r) => ({ ...r, totalNominal: rupiah(r.totalNominal) })),
          metadata('Laporan Rekap per Jenis Pelayanan', period, rows)
        )
        label = 'Jenis_Pelayanan'
      } else return res.status(400).json(invalid)
      res.setHeader(
        'Content-Type',
        excel
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf'
      )
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Rekap_${label}_${month}_${year}.${excel ? 'xlsx' : 'pdf'}"`
      )
      res.send(buffer)
    } catch (error) {
      next(error)
    }
  })
}
