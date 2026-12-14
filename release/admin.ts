import { readFileSync } from 'node:fs'
import postgres from 'postgres'
import { hashPassword } from '../src/lib/auth/bcrypt'
import { registerUserSchema } from '../src/lib/validation/user'
import { validateDatabase } from './database.mjs'

// One initial administrator. Read from a private pipe, never flags, logs or seed data.
try {
  if (process.stdin.isTTY) throw new Error()
  const user = registerUserSchema.parse({
    ...JSON.parse(readFileSync(0, 'utf8')),
    role: 'admin',
  })
  if (Buffer.byteLength(user.password) > 72 || user.password.length < 14) throw new Error()
  await validateDatabase('check')
  const password = await hashPassword(user.password)
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, connect_timeout: 8 })
  try {
    await sql.begin(async (tx) => {
      await tx`set local lock_timeout='5s'`
      await tx`lock table users in share row exclusive mode`
      if ((await tx`select 1 from users limit 1`).length) throw new Error()
      await tx`insert into users(username,email,password,full_name,role)
        values(${user.username},${user.email},${password},${user.fullName},'admin')`
    })
    console.log('Admin pertama dibuat.')
  } finally {
    await sql.end()
  }
} catch {
  console.error(
    'Admin tidak dibuat. Periksa format masukan, skema, izin dan apakah pengguna sudah ada.'
  )
  process.exitCode = 1
}
