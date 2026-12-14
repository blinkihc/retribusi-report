import PDFDocument from 'pdfkit'
import { moneyText } from '../../src/lib/revenue'
import { businessDay } from './business-time'
import { targetTable } from './target-table'

export async function generateTargetRealisasiPdf(
  ...args: Parameters<typeof targetTable>
): Promise<Buffer> {
  const { matrix, title, headers, rows, total } = targetTable(...args)
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ layout: 'landscape', size: matrix ? 'A3' : 'A4', margin: 30 })
    const chunks: Buffer[] = []
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    const width = doc.page.width - 60
    const widths = [
      26,
      148,
      ...Array(headers.length - 2).fill((width - 174) / (headers.length - 2)),
    ]
    let y = 0
    function draw(values: string[], height: number, background: string, header = false) {
      doc.rect(30, y, width, height).fill(background)
      doc.fill(header ? 'white' : '#102550')
      let x = 30
      for (const [i, text] of values.entries()) {
        const w = widths[i] - 6
        const size = matrix ? 8 : 9
        doc.fontSize(size)
        if (i !== 1 && !header)
          doc.fontSize(size * Math.min(1, (w - 1) / Math.max(1, doc.widthOfString(text))))
        doc.text(text, x + 3, y + 5, {
          width: w,
          align: header ? 'center' : i === 1 ? 'left' : 'right',
        })
        x += widths[i]
      }
      y += height
    }
    function heading() {
      doc
        .fill('#102550')
        .font('Helvetica-Bold')
        .fontSize(13)
        .text(title, 30, 30, { width, align: 'center' })
      y = 60
      draw(headers, 30, '#1a56db', true)
    }
    heading()
    for (const [i, row] of [...rows, total].entries()) {
      const footer = row === total
      const font = footer ? 'Helvetica-Bold' : 'Helvetica'
      const height =
        10 +
        Math.ceil(
          doc
            .font(font)
            .fontSize(matrix ? 8 : 9)
            .heightOfString(String(row[1]), { width: widths[1] - 6 })
        )
      if (y + height > doc.page.height - 48) {
        doc.addPage()
        heading()
        doc.font(font)
      }
      const values = row.map((v, j) => (j >= 2 && typeof v === 'number' ? moneyText(v) : String(v)))
      draw(values, height, footer ? '#dbeafe' : i % 2 ? '#ffffff' : '#f1f5f9')
    }
    doc
      .fontSize(7)
      .font('Helvetica')
      .fill('#475569')
      .text(`Dicetak pada ${businessDay()}`, 30, doc.page.height - 45, {
        width,
        align: 'right',
      })
    doc.end()
  })
}
