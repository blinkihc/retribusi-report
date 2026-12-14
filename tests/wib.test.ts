import assert from 'node:assert/strict'
import test from 'node:test'
import { businessDay, businessStamp, businessZone } from '../src/lib/business-time'

test('WIB berlaku pada batas bulan dan tahun tanpa mengikuti zona mesin', () => {
  assert.equal(businessZone, 'Asia/Jakarta')
  for (const [instant, expected] of [
    ['2026-05-31T16:59:59.999Z', '2026-05-31'],
    ['2026-05-31T17:00:00.000Z', '2026-06-01'],
    ['2026-12-31T16:59:59.999Z', '2026-12-31'],
    ['2026-12-31T17:00:00.000Z', '2027-01-01'],
  ])
    assert.equal(businessDay(new Date(instant)), expected)
  assert.match(businessStamp('2026-12-31T17:00:00Z'), /01 Januari 2027.*00[.:]00 WIB/)
})
