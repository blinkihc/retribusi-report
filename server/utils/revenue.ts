import { eq, sql } from 'drizzle-orm'
import { laporanRetribusi as report } from '../../src/lib/db/schema'

export const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

// tanggal_setor is a timestamp without time zone. Bind calendar dates directly,
// never convert local midnight to UTC. Capture now once per request.
export function revenueScope(now: Date, year?: number, month?: number) {
  const date = report.tanggalSetor
  const filters = [
    eq(report.status, 'verified'),
    sql`${report.deletedAt} IS NULL`,
    sql`${date} < ${ymd(addDays(now, 1))}::timestamp`,
  ]
  if (year !== undefined) {
    const start = ymd(new Date(year, (month ?? 1) - 1, 1))
    const end = ymd(new Date(year, month ?? 12, 1))
    filters.push(sql`${date} >= ${start}::timestamp`, sql`${date} < ${end}::timestamp`)
  }
  return filters
}

export const category = sql<string>`COALESCE(NULLIF(BTRIM(${report.kategori}), ''), 'Tanpa kategori')`
export const service = sql<string>`COALESCE(NULLIF(BTRIM(${report.deskripsi}), ''), 'Tanpa jenis pelayanan')`
