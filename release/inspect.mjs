import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('./', import.meta.url)
const contract = JSON.parse(readFileSync(new URL('pg16.json', root), 'utf8'))
const optional = ['target_opd', 'device_receipts']

// Only schema facts leave PostgreSQL here. Ignore constraint names, never their definitions.
export async function inspectSchema(tx) {
  const rows = await tx.file(fileURLToPath(new URL('contract.sql', root)))
  const actual = Object.fromEntries(rows.map(({ name, facts }) => [name, facts]))
  const keys = Object.keys(actual)
  const monthly = actual.target_retribusi?.some((v) => v.startsWith('column bulan '))
  const [extras] = await tx`select
    exists(select from pg_class c where relnamespace='public'::regnamespace and
      (relkind in ('v','m','p','f') or relrowsecurity or
      (relkind='S' and not exists(select from pg_depend d where d.objid=c.oid
       and d.classid='pg_class'::regclass and d.deptype in ('a','i'))))) or
    exists(select from pg_trigger t join pg_class c on c.oid=t.tgrelid
      where c.relnamespace='public'::regnamespace and not t.tgisinternal)
    as unknown`
  const pending = optional.filter((key) => !Object.hasOwn(actual, key))
  const incompatible =
    keys.some((key) => JSON.stringify(actual[key]) !== JSON.stringify(contract[key])) ||
    Object.keys(contract).some((key) => !optional.includes(key) && !Object.hasOwn(actual, key))
  let kind = 'tahunan'
  if (monthly) kind = 'bulanan'
  else if (extras.unknown) kind = 'berbeda'
  else if (!keys.length) kind = 'kosong'
  else if (incompatible) kind = 'berbeda'
  else if (pending.length) kind = 'tahunan-lama'
  return { kind, pending }
}
