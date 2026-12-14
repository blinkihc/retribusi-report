import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import express from 'express'
import {
  loginRateLimiter,
  recordFailedAttempt,
  resetAttempts,
  trustedProxies,
} from '../server/middleware/rate-limiter'
import { draftFor } from '../src/lib/auth/drafts'

test('Pembatas IP pada sambungan langsung dan proksi simulasi, tanpa login', async () => {
  assert.throws(() => trustedProxies('true'))
  assert.throws(() => trustedProxies('0.0.0.0/0'))
  for (const proxied of [false, true]) {
    const app = express()
    app.set('trust proxy', trustedProxies(proxied ? '127.0.0.1' : undefined))
    app.get('/check', loginRateLimiter, (_req, res) => res.sendStatus(204))
    const server = app.listen(0, '127.0.0.1')
    await new Promise<void>((r) => server.once('listening', r))
    const addr = server.address()
    assert(addr && typeof addr !== 'string')
    const now = Date.now
    let time = now()
    Date.now = () => time
    const ip = proxied ? '192.0.2.2' : '127.0.0.1'
    const read = (n = 2) =>
      fetch(`http://127.0.0.1:${addr.port}/check`, {
        headers: { 'X-Forwarded-For': `192.0.2.${n}` },
      })
    try {
      for (let i = 1; i <= 4; i++) assert.equal(recordFailedAttempt(ip).remainingAttempts, 5 - i)
      assert.equal((await read()).status, 204)
      assert.equal(recordFailedAttempt(ip).blocked, true)
      const blocked = await read()
      assert.equal(blocked.status, 429)
      assert.equal(blocked.headers.get('retry-after'), '900')
      assert.equal((await read(3)).status, proxied ? 204 : 429)
      time += 899999
      assert.equal((await read()).status, 429)
      time++
      assert.equal((await read()).status, 204)
      assert.equal(recordFailedAttempt(ip).remainingAttempts, 4)
      resetAttempts(ip)
      assert.equal(recordFailedAttempt(ip).remainingAttempts, 4)
    } finally {
      Date.now = now
      resetAttempts(ip)
      server.close()
    }
  }
})

test('Draf antar akun, OPD, tab, sesi dan panggilan tertunda', () => {
  function store() {
    const data = new Map<string, string>()
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    }
  }
  const local = store(),
    tab = store()
  const bind = (name: string, value: unknown) =>
    Object.defineProperty(globalThis, name, { configurable: true, value })
  bind('localStorage', local)
  bind('sessionStorage', tab)
  const user = { id: 1, opdId: 1, role: 'operator' as const }
  const enter = (u: typeof user) => {
    const id = randomBytes(32).toString('hex')
    local.setItem('auth_user', JSON.stringify(u))
    local.setItem('auth_token', id)
    return draftFor(u, id)
  }
  const d = enter(user)
  assert(d.write('data'))
  assert.equal(local.getItem('laporan-retribusi-draft:1:1'), null)
  assert.equal(d.read(), 'data')
  bind('sessionStorage', store())
  assert.equal(d.read(), null)
  bind('sessionStorage', tab)
  for (const other of [
    { ...user, id: 2 },
    { ...user, opdId: 2 },
  ]) {
    assert.equal(enter(other).read(), null)
    assert.equal(d.read(), null)
    assert.equal(d.write('terlambat'), false)
    d.clear()
  }
  const again = enter(user)
  assert.equal(d.read(), null)
  assert.equal(again.read(), 'data')
  again.clear()
  assert.equal(again.read(), null)
})

test('Konfigurasi sesi menolak kunci pendek, durasi ambigu dan masa di atas tujuh hari', async () => {
  const { spawnSync } = await import('node:child_process')
  const run = (size: number, duration: string) => {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', "await import('./src/lib/auth/jwt.ts')"],
      {
        env: {
          PATH: process.env.PATH,
          JWT_SECRET: randomBytes(size).toString('hex'),
          JWT_EXPIRES_IN: duration,
        },
      }
    )
    return result.status
  }
  assert.equal(run(32, '8h'), 0)
  assert.equal(run(8, '8h'), 1)
  assert.equal(run(32, '8'), 1)
  assert.equal(run(32, '8d'), 1)
})
