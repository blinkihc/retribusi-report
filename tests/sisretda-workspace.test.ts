import assert from 'node:assert/strict'
import { test } from 'node:test'
import { relationPage } from '../src/components/sisretda/relations'
import type { OPDPelayanan } from '../src/lib/api/opd-pelayanan'
const rows: OPDPelayanan[] = Array.from({ length: 21 }, (_, i) => ({
  id: i + 1,
  opdKode: `A${i + 1}`,
  opdNama: i === 20 ? 'Dinas Pasar' : 'Dinas',
  jenisRetribusiKode: `J${i}`,
  jenisRetribusiNama: `Pelayanan ${i}`,
  kategori: 'Umum',
  isActive: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}))
const filter = { page: 1, sortBy: 'kode', sortOrder: 'asc', search: '', isActive: 'all' } as const
test('Relasi dicari di seluruh hasil sebelum pembagian halaman', () => {
  assert.deepEqual(
    relationPage(rows, { ...filter, search: ' PASAR ' }).data.map((r) => r.id),
    [21]
  )
  assert.equal(relationPage(rows, { ...filter, search: 'tidak ada' }).pagination.total, 0)
})
test('Urutan kode numerik, balik urutan dan batas halaman tanpa mutasi sumber', () => {
  assert.equal(relationPage(rows, { ...filter, page: 2 }).data[0].opdKode, 'A11')
  assert.deepEqual(relationPage(rows, { ...filter, page: 3 }).pagination, {
    total: 21,
    totalPages: 3,
  })
  assert.equal(relationPage(rows, { ...filter, sortBy: 'jenis', sortOrder: 'desc' }).data[0].id, 21)
  assert.equal(rows[0].id, 1)
})
