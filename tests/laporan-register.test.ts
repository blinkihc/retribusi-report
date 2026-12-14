import assert from 'node:assert/strict'
import test from 'node:test'
import {
  allowed,
  criteria,
  decisionMessage,
  rupiah,
  resultScope,
  selectedRows,
  tabFor,
} from '../src/components/LaporanRetribusi/register'
import type { LaporanRetribusi as Report } from '../src/lib/api/laporan-retribusi'

const row = (id: number, status: Report['status']) => ({ id, status }) as Report
test('tautan lama dan tab bawaan', () => {
  assert.equal(tabFor('final').status, 'submitted')
  assert.equal(tabFor('disetujui').status, 'verified')
  assert.equal(tabFor('ditolak').status, 'rejected')
  assert.equal(tabFor(null).status, 'draft')
  assert.equal(tabFor('unknown').status, 'draft')
})
test('hanya ID terlihat, status submitted dan admin', () => {
  const rows = [
    row(1, 'submitted'),
    row(2, 'verified'),
    row(3, 'draft'),
    row(4, 'rejected'),
    row(6, 'submitted'),
  ]
  const ids = new Set([1, 2, 3, 4, 5])
  assert.deepEqual(selectedRows(rows, ids, true), [rows[0]])
  assert.deepEqual(selectedRows(rows, ids, false), [])
  assert.deepEqual(selectedRows(rows.slice(1), ids, true), [])
})
test('matriks tindakan admin dan operator', () => {
  for (const status of ['draft', 'submitted', 'verified', 'rejected'] as const)
    for (const admin of [true, false]) {
      const r = row(4, status)
      assert.equal(allowed('delete', r, admin), status === 'draft')
      assert.equal(allowed('submit', r, admin), status === 'draft')
      assert.equal(allowed('reject', r, admin), admin && status === 'submitted')
      assert.equal(allowed('verify', r, admin), admin && status === 'submitted')
    }
})
test('ekspor mempertahankan seluruh kriteria tanpa paginasi', () => {
  const q = {
    search: 'Pasar Utara',
    status: 'submitted' as const,
    startDate: '2026-12-01',
    endDate: '2026-12-12',
    jenisRetribusiId: 2,
    opdId: 7,
  }
  assert.deepEqual(
    criteria({ ...q, search: '  Pasar Utara ', page: 2, limit: 10, sortBy: 'nominal' }),
    q
  )
  assert.equal(criteria({ search: ' ' }).search, undefined)
})
test('nominal disimpan dalam sen, tanpa pembulatan pecahan', () => {
  assert.equal(rupiah([{ nominal: '12750000.00' }, { nominal: '4800000' }]), 'Rp17.550.000')
  assert.equal(rupiah([{ nominal: '0.10' }, { nominal: '0.2' }]), 'Rp0,30')
  assert.equal(rupiah(Array(50).fill({ nominal: '9999999999999.99' })), 'Rp499.999.999.999.999,50')
})
test('jumlah hasil sebagian dari server, tanpa menebak nomor', () => {
  assert.equal(decisionMessage(1, 2), '1 laporan diproses, 2 dilewati.')
  assert.equal(decisionMessage(0, 2), '0 laporan diproses, 2 dilewati.')
})

test('koreksi halaman mempertahankan konteks hasil, perubahan daftar memisahkannya', () => {
  const page2 = { page: 2, status: 'submitted', limit: 10 } as const
  const scope = resultScope('1:admin', page2)
  assert.equal(resultScope('1:admin', { ...page2, page: 1 }), scope)
  for (const diff of [
    { status: 'verified' as const },
    { opdId: 1 },
    { search: 'pasar' },
    { sortOrder: 'asc' as const },
    { limit: 25 },
  ]) assert.notEqual(resultScope('1:admin', { ...page2, ...diff }), scope)
  assert.notEqual(resultScope('2:operator', page2), scope)
  assert.equal(decisionMessage(6, 0), '6 laporan diproses.')
  assert.equal(decisionMessage(5, 1), '5 laporan diproses, 1 dilewati.')
})
