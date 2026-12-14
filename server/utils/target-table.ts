import type { TargetRealisasiMatrix, TargetRealisasiRekap } from '../../src/lib/db/schema'
import { achievement, sumMoney } from '../../src/lib/revenue'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const percent = (n: number | null) => (n === null ? '-' : `${n.toFixed(2)}%`)

// Monetary columns remain numeric for Excel. Both formats use the very same rows.
export function targetTable(
  data: TargetRealisasiMatrix[] | TargetRealisasiRekap[],
  tabel: 'matrix' | 'rekap',
  tahun: number,
  month: string,
  today: string,
  code?: string
) {
  const matrix = tabel === 'matrix'
  const pending = data.some((r) => r.target === null)
  const title = `${matrix ? 'REALISASI PENERIMAAN BULANAN' : 'REKAP REALISASI PENERIMAAN RETRIBUSI'} TAHUN ${tahun} · Final per ${today} (Rp)${code ? ` · ${code}` : ''}${pending ? ' · - belum dialokasikan' : ''}`
  const headers = [
    'No',
    'Nama Retribusi',
    'Target',
    ...(matrix
      ? [...months, 'Total', '% Capai']
      : [`Sebelum ${month}`, month, `Total s/d ${month}`, '% Capai', 'Sisa Target']),
  ]
  const rows = data.map((row, i) => {
    const start = [i + 1, row.namaRetribusi, row.target ?? '-']
    return 'bulanan' in row
      ? [...start, ...months.map((_, b) => row.bulanan[b + 1]), row.total, percent(row.persentase)]
      : [
          ...start,
          row.realisasiBulanLalu,
          row.realisasiBulanIni,
          row.realisasiTotal,
          percent(row.persentase),
          row.sisaTarget ?? '-',
        ]
  })
  const pctIndex = matrix ? 16 : 6
  const total = headers.map((_, index) => {
    if (index === 0) return ''
    if (index === 1) return 'TOTAL'
    if (pending && (index === 2 || index === pctIndex || (!matrix && index === 7))) return '-'
    if (index === pctIndex)
      return percent(
        achievement(sumMoney(rows.map((r) => r[index - 1])), sumMoney(rows.map((r) => r[2])))
      )
    return sumMoney(rows.map((r) => r[index]))
  })
  return { matrix, title, headers, rows, total, pctIndex }
}
