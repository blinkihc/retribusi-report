import { fileURLToPath, pathToFileURL } from 'node:url'
import postgres from 'postgres'
import { inspectSchema } from './inspect.mjs'

const root = new URL('./', import.meta.url)
const scripts = {
  annual: 'annual.sql',
  settings: '../migrations/0004_insert_default_settings.sql',
  target_opd: '../migrations/0005_target_opd.sql',
  device_receipts: '../migrations/0006_device_receipts.sql',
}
const problem = (message) => {
  throw new Error(message, { cause: 'contract' })
}

export async function validateDatabase(mode) {
  if (!['check', 'migrate'].includes(mode)) problem('Pilih check atau migrate.')
  if (
    !['postgres://', 'postgresql://'].some((prefix) => process.env.DATABASE_URL?.startsWith(prefix))
  )
    problem('DATABASE_URL diperlukan.')
  const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 8, onnotice: () => {} })
  try {
    await sql
      .begin(async (tx) => {
        if (mode === 'check') await tx`set transaction read only`
        await tx`set local lock_timeout='5s'`
        await tx`set local statement_timeout='30s'`
        const [info] = await tx`select current_setting('server_version_num')::int / 10000 as major,
        current_schema() as name`
        if (info.major !== 16 || info.name !== 'public')
          problem('Perlu PostgreSQL 16 dengan skema public.')
        await tx`set local search_path=public`
        if (mode === 'migrate') await tx`select pg_advisory_xact_lock(1731,13)`
        const apply = async (step) => {
          await tx.file(fileURLToPath(new URL(scripts[step], root)))
        }
        const { kind, pending } = await inspectSchema(tx)
        const empty = kind === 'kosong'
        if (kind === 'berbeda' || kind === 'bulanan') problem(`Tahan migrasi. Skema ${kind}.`)
        if (mode === 'migrate') {
          if (empty) await apply('annual')
          await apply('settings')
          for (const step of pending) await apply(step)
          if ((await inspectSchema(tx)).kind !== 'tahunan') problem('Kontrak akhir belum cocok.')
        } else if (kind !== 'tahunan') problem('Migrasi belum lengkap.')
        const [row] =
          await tx`select count(*)::int as n from settings where key='nomor_laporan_format'`
        if (row.n !== 1) problem('Format nomor belum tersedia.')
        return mode === 'migrate'
          ? [...(empty ? ['dasar tahunan'] : []), '0004 (tanpa menimpa)', ...pending]
          : []
      })
      .then((steps) => {
        if (steps.length) console.log('Transaksi selesai:', steps.join(', '))
      })
  } finally {
    await sql.end()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    await validateDatabase(process.argv[2])
    console.log('Skema tahunan, alokasi dan tanda terima cocok.')
  } catch (err) {
    console.error(
      err.cause === 'contract' ? err.message : 'Pemeriksaan basis gagal. Periksa koneksi dan izin.'
    )
    process.exitCode = 1
  }
}
