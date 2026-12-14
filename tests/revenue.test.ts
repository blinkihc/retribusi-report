import assert from 'node:assert/strict'
import test from 'node:test'
import { targetTable } from '../server/utils/target-table'
import { achievement, moneyText, sumMoney } from '../src/lib/revenue'

test('sen, rupiah penuh, negatif dan batas desimal', () => {
  assert.equal(sumMoney([0.1, 0.2]), 0.3)
  assert.equal(sumMoney([0.1, -0.11]), -0.01)
  assert.equal(moneyText(-0.01), '-0,01')
  assert.equal(moneyText(['9999999999999.99', 0.01]), '10.000.000.000.000,00')
  assert.equal(moneyText(Array(50).fill('9999999999999.99')), '499.999.999.999.999,50')
})
test('persentase dibulatkan sekaligus dari sen, termasuk tepat separuh', () => {
  assert.equal(achievement(1, 32), 3.13)
  assert.equal(achievement(0.01, 0), 0)
  assert.equal(achievement(120, 100), 120)
})
test('header, sisa negatif, total dan rasio gabungan kedua ekspor', () => {
  const rows = [0.1, 0.2].map((target, i) => ({
    jenisRetribusiId: i + 1,
    namaRetribusi: 'Uji',
    target,
    realisasiBulanLalu: 0.1,
    realisasiBulanIni: 0.1,
    realisasiTotal: 0.2,
    sisaTarget: i ? 0 : -0.1,
    persentase: i ? 100 : 200,
  }))
  const table = targetTable(rows, 'rekap', 2025, 'Desember', '2026-06-15')
  assert.equal(table.headers[4], 'Desember')
  assert.deepEqual(table.total, ['', 'TOTAL', 0.3, 0.2, 0.2, 0.4, '133.33%', -0.1])
})
