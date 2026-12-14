import ExcelJS from '@excel.js/exceljs'
import { targetTable } from './target-table'

export async function generateTargetRealisasiExcel(
  ...args: Parameters<typeof targetTable>
): Promise<Buffer> {
  const { matrix, title, headers, rows, total, pctIndex } = targetTable(...args)
  const book = new ExcelJS.Workbook()
  book.creator = 'Sistem Retribusi'
  const sheet = book.addWorksheet(matrix ? 'Realisasi Bulanan' : 'Rekap Penerimaan', {
    pageSetup: { orientation: 'landscape' },
  })
  sheet.mergeCells(matrix ? 'A1:Q1' : 'A1:H1')
  const heading = sheet.getCell('A1')
  heading.value = title
  heading.font = { bold: true, size: 13 }
  heading.alignment = { horizontal: 'center', vertical: 'middle' }
  sheet.getRow(1).height = 28
  headers.forEach((_, i) => {
    sheet.getColumn(i + 1).width = i === 0 ? 6 : i === 1 ? 38 : i === pctIndex ? 16 : 26
  })
  const lines = [headers, ...rows, total]
  lines.forEach((values, i) => {
    const row = sheet.getRow(i + 2)
    const header = i === 0
    const footer = i === lines.length - 1
    row.height = header ? 32 : Math.max(22, 16 * Math.ceil(String(values[1]).length / 30))
    values.forEach((value, j) => {
      const cell = row.getCell(j + 1)
      cell.value = value
      if (j >= 2 && j !== pctIndex) cell.numFmt = '#,##0.00'
      cell.alignment = {
        vertical: 'middle',
        horizontal: header || j === 0 ? 'center' : j === 1 ? 'left' : 'right',
        wrapText: header || j === 1,
      }
      cell.font = {
        bold: header || footer || j === pctIndex,
        color: { argb: header ? 'FFFFFFFF' : 'FF102550' },
      }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: header ? 'FF1A56DB' : footer ? 'FFDBEAFE' : i % 2 ? 'FFF1F5F9' : 'FFFFFFFF',
        },
      }
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } }
    })
  })
  return Buffer.from(await book.xlsx.writeBuffer())
}
