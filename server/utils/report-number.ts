const months = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const defaultFormat = 'LR/{kode_opd}/{bulan_romawi}/{tahun}/{nomor_urut}'

export class ReportNumberError extends Error {}

export function reportSeries(format: string | undefined | null, code: string, date: string) {
  const [year, month] = date.split('-')
  const parts = (format || defaultFormat).split(/{(?:nomor_urut|nomor)}/gi).map((part) =>
    part.replace(/{(bulan_romawi|bulan|kode_opd|tahun)}/gi, (_, key: string) => {
      switch (key.toLowerCase()) {
        case 'kode_opd':
          return code
        case 'tahun':
          return year
        default:
          return months[Number(month) - 1]
      }
    })
  )
  const slots = parts.length - 1
  const fixed = parts.join('').length
  if (!slots)
    throw new ReportNumberError('Format nomor laporan perlu memuat {nomor_urut}. Hubungi admin.')
  function render(sequence: bigint) {
    const value = parts.join(sequence.toString().padStart(3, '0'))
    if (Array.from(value).length > 50)
      throw new ReportNumberError(
        'Nomor laporan melebihi 50 karakter. Hubungi admin untuk memeriksa format.'
      )
    return value
  }
  render(1n)
  function next(rows: Iterable<{ number: string }>) {
    let largest = 0n
    for (const { number } of rows) {
      // Repeated slots must contain the exact same digits. Never interpret codes as regex.
      const width = (number.length - fixed) / slots
      if (!Number.isInteger(width) || width < 1) continue
      const digits = number.slice(parts[0].length, parts[0].length + width)
      if (!/^[0-9]+$/.test(digits) || parts.join(digits) !== number) continue
      const sequence = BigInt(digits)
      if (sequence > largest) largest = sequence
    }
    return largest + 1n
  }
  return { prefix: parts[0], suffix: parts[slots], next, render }
}
