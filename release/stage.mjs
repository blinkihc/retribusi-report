import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// A fresh directory, never merge two releases or copy the entire working tree.
const destination = 'build/runtime'
if (existsSync(destination)) throw new Error('Gunakan direktori build baru.')
mkdirSync(destination, { recursive: true })
for (const name of [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'dist',
  'server/index.ts',
  'server/routes',
  'server/middleware',
  'server/utils',
  'src/lib/db',
  'src/lib/validation',
  'src/lib/business-time.ts',
  'src/lib/revenue.ts',
  'src/lib/auth/jwt.ts',
  'src/lib/auth/bcrypt.ts',
  'migrations/0004_insert_default_settings.sql',
  'migrations/0005_target_opd.sql',
  'migrations/0006_device_receipts.sql',
  'release/admin.ts',
  'release/contract.sql',
  'release/pg16.json',
  'release/annual.sql',
  'release/database.mjs',
  'release/inspect.mjs',
  'release/preflight.mjs',
]) {
  cpSync(name, join(destination, name), {
    recursive: true,
    filter(file) {
      if (file === 'server/routes/debug.ts') return false
      if (
        lstatSync(file).isSymbolicLink() ||
        /(^|\/)\.|\.(pem|key|dump|bak|log)$|(^|\/)uploads(\/|$)/i.test(file)
      )
        throw new Error('Isi build di luar daftar rilis.')
      return true
    },
  })
}

// Do not advertise development operations in the production package.
const manifest = join(destination, 'package.json')
const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
pkg.scripts = Object.fromEntries(
  ['start', 'db:check', 'db:migrate', 'db:admin', 'release:check'].map((name) => {
    if (!pkg.scripts[name]) throw new Error('Missing runtime script: ' + name)
    return [name, pkg.scripts[name]]
  })
)
writeFileSync(manifest, JSON.stringify(pkg, null, 2) + '\n')
console.log('Berkas runtime siap di build/runtime.')
