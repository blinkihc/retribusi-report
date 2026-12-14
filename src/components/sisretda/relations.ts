import type { Filters } from './Directory'
import type { OPDPelayanan } from '../../lib/api/opd-pelayanan'
// This endpoint returns the entire set of active links, ignoring page, sort and search.
export function relationPage(rows: OPDPelayanan[], f: Filters) {
  const key = (r: OPDPelayanan) =>
    f.sortBy === 'createdAt' ? r.createdAt : f.sortBy === 'jenis' ? r.jenisRetribusiNama : r.opdKode
  const term = f.search.trim().toLocaleLowerCase('id')
  const selected = rows.filter((r) =>
    [r.opdKode, r.opdNama, r.jenisRetribusiKode, r.jenisRetribusiNama, r.kategori, r.deskripsi]
      .join(' ')
      .toLocaleLowerCase('id')
      .includes(term)
  )
  selected.sort(
    (a, b) =>
      ((key(a) ?? '').localeCompare(key(b) ?? '', 'id', { numeric: true }) || a.id - b.id) *
      (f.sortOrder === 'asc' ? 1 : -1)
  )
  return {
    data: selected.slice((f.page - 1) * 10, f.page * 10),
    pagination: { total: selected.length, totalPages: Math.ceil(selected.length / 10) },
  }
}
