import type {
  LaporanRetribusi as Report,
  LaporanRetribusiListParams as Params,
} from '../../lib/api/laporan-retribusi'

export const tabs = [
  { id: 'draft', status: 'draft', label: 'Draf' },
  { id: 'final', status: 'submitted', label: 'Verifikasi' },
  { id: 'ditolak', status: 'rejected', label: 'Ditolak' },
  { id: 'disetujui', status: 'verified', label: 'Final' },
] as const
export function tabFor(id: string | null) {
  return tabs.find((t) => t.id === id) ?? tabs[0]
}

export type Action = 'verify' | 'reject' | 'submit' | 'delete'
export function allowed(action: Action, r: Report, admin: boolean) {
  return action === 'submit' || action === 'delete'
    ? r.status === 'draft'
    : admin && r.status === 'submitted'
}
export function selectedRows(rows: Report[], ids: Set<number>, admin: boolean) {
  return rows.filter((r) => allowed('verify', r, admin) && ids.has(r.id))
}
export const sortLabels = {
  tanggalSetor: 'Tanggal setor',
  nominal: 'Nominal',
  nomorLaporan: 'Nomor laporan',
  opdNama: 'OPD',
  jenisRetribusiNama: 'Jenis retribusi',
  createdAt: 'Tanggal dibuat',
  status: 'Status',
}
export function criteria(p: Params) {
  const { search, status, opdId, jenisRetribusiId, startDate, endDate } = p
  return {
    search: search?.trim() || undefined,
    status,
    opdId,
    jenisRetribusiId,
    startDate,
    endDate,
  }
}
export function decisionMessage(processed: number, skipped: number) {
  return skipped
    ? `${processed} laporan diproses, ${skipped} dilewati.`
    : `${processed} laporan diproses.`
}

// Decimal(15,2). Accumulate cents exactly, even for multi-page-sized totals.
export function rupiah(rows: Pick<Report, 'nominal'>[]) {
  const cents = rows.reduce((acc, r) => {
    const [whole, fraction = ''] = String(r.nominal).split('.')
    return acc + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2))
  }, 0n)
  return (
    'Rp' +
    (cents / 100n).toLocaleString('id-ID') +
    (cents % 100n ? `,${String(cents % 100n).padStart(2, '0')}` : '')
  )
}

// Manual navigation cancels pending feedback in change(). A server-driven
// page correction belongs to the same operation, even across a refetch.
export function resultScope(owner: string, params: Params) {
  return JSON.stringify([owner, { ...params, page: undefined }])
}
