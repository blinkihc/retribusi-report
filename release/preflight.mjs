import { execFileSync } from 'node:child_process'
import { timingSafeEqual } from 'node:crypto'
import { constants, promises as fs } from 'node:fs'
import { isIP } from 'node:net'
import path from 'node:path'
import postgres from 'postgres'
import { inspectSchema } from './inspect.mjs'

const e = process.env
const mode = process.argv[2] || 'app'
let failed = false
function check(label, valid) {
  if (!valid) failed = true
  console.log(valid ? 'OK' : 'TAHAN', label)
}
async function privatePath(file, directory) {
  if (!file || !path.isAbsolute(file) || path.resolve(file) !== (await fs.realpath(file)))
    return false
  const info = await fs.lstat(file)
  if (info.mode & 0o077) return false
  if (!directory) return info.isFile() && info.size <= 4096
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o777) !== 0o700)
    return false
  await fs.access(file, constants.R_OK | constants.W_OK | constants.X_OK)
  return true
}
async function local() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  check('Node 22.24+', major === 22 && minor >= 24)
  let npm = ''
  try {
    npm = execFileSync('npm', ['--version'], {
      cwd: '/',
      encoding: 'utf8',
      timeout: 8000,
      env: {
        PATH: e.PATH,
        HOME: '/nonexistent',
        npm_config_logs_max: '0',
        npm_config_offline: 'true',
        npm_config_update_notifier: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch {}
  check('npm 10', /^10\./.test(npm))
  let volume = false
  try {
    const dir = e.SISRETDA_STORAGE
    const cwd = await fs.realpath('.')
    volume =
      (await privatePath(dir, true)) &&
      dir !== cwd &&
      !dir.startsWith(`${cwd}/`) &&
      !cwd.startsWith(`${dir}/`)
    if (volume)
      for (const folder of ['logo', 'bukti-pembayaran']) {
        const child = path.join(dir, folder)
        try {
          await fs.lstat(child)
          if (!(await privatePath(child, true))) volume = false
        } catch (err) {
          if (err.code !== 'ENOENT') throw err
        }
      }
  } catch {
    volume = false
  }
  check('Volume privat dan izin proses', volume)
  const secret = e.DRAFT_SECRET || ''
  check(
    'Kunci draf dan sesi terpisah',
    Buffer.byteLength(secret.trim()) >= 32 &&
      Buffer.byteLength(e.JWT_SECRET?.trim() || '') >= 32 &&
      secret !== e.JWT_SECRET
  )
  let stable = false
  try {
    if (await privatePath(e.DRAFT_REFERENCE_FILE, false)) {
      const reference = await fs.readFile(e.DRAFT_REFERENCE_FILE)
      const candidate = Buffer.from(secret)
      stable = reference.length === candidate.length && timingSafeEqual(reference, candidate)
    }
  } catch {}
  check('Kunci draf cocok dengan referensi privat', stable)
  let same = false
  try {
    const origin = new URL(e.FRONTEND_URL)
    same =
      origin.protocol === 'https:' &&
      origin.origin === e.FRONTEND_URL &&
      origin.origin === e.EXPECTED_ORIGIN
  } catch {}
  check('Origin HTTPS tunggal cocok dengan acuan', same)
  check(
    'Node loopback dan proksi lokal',
    e.HOST === '127.0.0.1' &&
      isIP(e.TRUSTED_PROXY_IPS) === 4 &&
      e.TRUSTED_PROXY_IPS === '127.0.0.1' &&
      e.NODE_ENV === 'production'
  )
}
async function run() {
  if (!['app', 'migrator'].includes(mode)) throw Error()
  if (mode === 'app') await local()
  const url = new URL(e.DATABASE_URL)
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.pathname.length < 2) throw Error()
  const sql = postgres(e.DATABASE_URL, { max: 1, connect_timeout: 8, onnotice: () => {} })
  try {
    await sql.begin(async (tx) => {
      await tx`set transaction isolation level repeatable read read only`
      await tx`set local statement_timeout='10s'`
      const [server] = await tx`select current_setting('server_version_num')::int/10000=16
        and current_setting('server_encoding')='UTF8' and current_schema()='public'
        and current_setting('transaction_read_only')='on' as valid`
      check('PostgreSQL 16, UTF-8, public, transaksi baca saja', server.valid)
      if (!server.valid) return
      await tx`set local search_path=public`
      const { kind } = await inspectSchema(tx)
      check(
        `Skema ${kind}`,
        kind === 'tahunan' || (mode === 'migrator' && ['kosong', 'tahunan-lama'].includes(kind))
      )
      const [role] =
        await tx`select not (rolsuper or rolcreaterole or rolcreatedb or rolreplication or rolbypassrls)
        and has_schema_privilege('public','USAGE') as limited,
        has_schema_privilege('public','CREATE') as ddl,
        not exists (select from pg_class c where relnamespace='public'::regnamespace and
          relkind in ('r','S') and pg_has_role(c.relowner,'USAGE')) as separate
        from pg_roles where rolname=current_user`
      if (mode === 'migrator') {
        check('Akun migrasi dengan CREATE', role.limited && role.ddl)
        if (kind.startsWith('tahunan')) {
          const [access] = await tx`select has_table_privilege('settings','SELECT') and
            has_table_privilege('settings','INSERT') and has_sequence_privilege('settings_id_seq','USAGE')
            and has_table_privilege('target_retribusi','REFERENCES') and has_table_privilege('opd','REFERENCES')
            and has_table_privilege('users','REFERENCES') and has_table_privilege('laporan_retribusi','REFERENCES') as ok`
          check('Izin migrasi tabel tahunan', access.ok)
        }
      } else {
        check('Akun aplikasi terbatas', role.limited && !role.ddl && role.separate)
        if (kind !== 'tahunan') return
        const [access] =
          await tx`select not exists(select from pg_class c where relnamespace='public'::regnamespace and
          ((relkind='r' and (not has_table_privilege(c.oid,'SELECT') or not has_table_privilege(c.oid,'INSERT')
          or not has_table_privilege(c.oid,'UPDATE') or not has_table_privilege(c.oid,'DELETE')
          or has_table_privilege(c.oid,'TRUNCATE'))) or (relkind='S' and (not has_sequence_privilege(c.oid,'USAGE')
          or not has_sequence_privilege(c.oid,'SELECT'))))) as ok`
        check('Izin tabel dan sekuens', access.ok)
        if (access.ok) {
          const [setting] =
            await tx`select exists(select from settings where key='nomor_laporan_format'
            and value ~* '[{](nomor|nomor_urut)[}]') as ok`
          check('Format nomor tersedia', setting.ok)
        }
      }
    })
  } finally {
    await sql.end()
  }
}
try {
  await run()
} catch {
  check('Konfigurasi, koneksi atau izin belum sesuai', false)
}
if (failed) process.exitCode = 1
