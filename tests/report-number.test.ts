import assert from 'node:assert/strict'
import test from 'node:test'
import { ReportNumberError, reportSeries } from '../server/utils/report-number'

const rows = (...values: string[]) => values.map((number) => ({ number }))
test('DAG Desember, celah nomor dan kode lama', () => {
  const s = reportSeries(undefined, 'DAG', '2026-12-09')
  const next = s.next(
    rows(
      ...['013', '015', '019', 'F07', 'D10', 'R11', '020x', '0002'].map(
        (x) => `LR/DAG/XII/2026/${x}`
      ),
      'LR/DAG/XI/2026/777',
      'LR/HUB/XII/2026/888'
    )
  )
  assert.equal(s.render(next), 'LR/DAG/XII/2026/020')
})
test('Format admin, kode literal dan urutan lebih dari 999', () => {
  const s = reportSeries('{NOMOR}/{Bulan}/{Kode_OPD}/{tahun}', 'U.$&_%', '2027-01-01')
  assert.equal(
    s.render(s.next(rows('999/I/U.$&_%/2027', '2000/I/U.XX/2027'))),
    '1000/I/U.$&_%/2027'
  )
})
test('Slot berulang dan presisi bilangan panjang', () => {
  const s = reportSeries('{nomor_urut}={nomor}', 'DAG', '2026-12-01')
  assert.equal(
    s.render(
      s.next(rows('9007199254740993=9007199254740993', '9999999999999999=1234567890123456'))
    ),
    '9007199254740994=9007199254740994'
  )
})
test('Format tanpa urutan atau terlalu panjang ditolak', () => {
  assert.throws(() => reportSeries('tetap', 'DAG', '2026-12-09'), ReportNumberError)
  assert.throws(
    () => reportSeries(`${'a'.repeat(48)}{nomor}`, 'DAG', '2026-12-09'),
    ReportNumberError
  )
})
