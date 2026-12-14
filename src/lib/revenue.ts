// PostgreSQL numeric(15,2). Keep integer cents until the numeric API/UI boundary.
function cents(value: number | string) {
  const raw = String(value)
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(raw)) throw new RangeError('Nominal tidak valid')
  const [unit, fraction = ''] = raw.replace(/^-/, '').split('.')
  return BigInt(unit + fraction.padEnd(2, '0')) * (Number(value) < 0 ? -1n : 1n)
}

export function sumMoney(values: (number | string)[]) {
  const total = values.reduce<bigint>((acc, n) => acc + cents(n), 0n)
  const amount = Number(total) / 100
  if (!Number.isSafeInteger(Number(total)) || cents(amount) !== total) {
    throw new RangeError('Nominal melampaui ketelitian angka dalam sen')
  }
  return amount
}

export function achievement(total: number, target: number) {
  const plan = cents(target)
  return plan > 0n ? Number((cents(total) * 10000n + plan / 2n) / plan) / 100 : 0
}

export function moneyText(input: number | string | (number | string)[]) {
  const values = Array.isArray(input) ? input : [input]
  const n = values.reduce<bigint>((acc, v) => acc + cents(v), 0n)
  const abs = n < 0n ? -n : n
  return `${n < 0n ? '-' : ''}${(abs / 100n).toLocaleString('id-ID')},${String(abs % 100n).padStart(2, '0')}`
}
