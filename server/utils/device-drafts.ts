import { createHash, createHmac } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { db } from '../../src/lib/db'
import { deviceReceipts, laporanRetribusi, notifications, users } from '../../src/lib/db/schema'

type Actor = NonNullable<Request['user']>
function scope(actor: Actor) {
  return JSON.stringify([actor.userId, actor.role, actor.opdId ?? null])
}
// Keep this key stable across login sessions. No client-provided account or OPD.
export function deviceKey(req: Request, res: Response) {
  const actor = req.user
  if (!actor || (actor.role === 'operator' && !actor.opdId)) return res.sendStatus(403)
  if (!actor.exp) return res.sendStatus(401)
  const root = process.env.DRAFT_SECRET ?? process.env.JWT_SECRET
  if (!root || Buffer.byteLength(root.trim()) < 32) return res.sendStatus(503)
  const derive = (purpose: string) =>
    createHmac('sha256', root)
      .update(`sisretda.device.v1/${purpose}/${scope(actor)}`)
      .digest()
  return res.set('Cache-Control', 'private, no-store').json({
    remainingMs: actor.exp * 1000 - Date.now(),
    scope: scope(actor),
    namespace: derive('index').toString('hex'),
    key: derive('fields').toString('base64'),
  })
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Report = typeof laporanRetribusi.$inferSelect
const options = z.object({
  deviceId: z.string().uuid(),
  intent: z.enum(['save', 'send']),
  baseVersion: z.string().regex(/^\d+$/).optional(),
})

export function deviceOptions(req: Request) {
  if (req.body.deviceId === undefined) return
  const input = options.parse(req.body)
  const actor = req.user!
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify([
        scope(actor),
        req.method,
        req.params.id ?? null,
        input.intent,
        input.baseVersion ?? null,
        ...['opdId', 'jenisRetribusiId', 'tanggalSetor', 'nominal', 'keterangan'].map(
          (k) => req.body[k] ?? ''
        ),
      ])
    )
    .update(req.file?.buffer ?? '')
    .digest('hex')
  return { ...input, fingerprint, userId: actor.userId }
}
type Options = ReturnType<typeof deviceOptions>
export async function previous(dbOrTx: typeof db | Tx, input: Options) {
  if (!input) return
  const [receipt] = await dbOrTx
    .select()
    .from(deviceReceipts)
    .where(eq(deviceReceipts.draftId, input.deviceId))
  if (!receipt) return
  if (receipt.userId !== input.userId || receipt.fingerprint !== input.fingerprint) return null
  return { id: receipt.reportId }
}

export function conflict(res: Response) {
  return res.status(409).json({
    success: false,
    message:
      'Versi server sudah berubah atau draf ini sudah diproses. Periksa daftar laporan. Isian perangkat tidak ditimpa.',
  })
}

// One atomic write for the report, explicit send, notifications and retry receipt.
// Advisory locks only span a transaction. Replays never persist a second upload.
export async function writeOnce(input: Options, write: (tx: Tx) => Promise<Report | undefined>) {
  return db.transaction(async (tx) => {
    if (input) {
      await tx.execute(sql`select pg_advisory_xact_lock(711, hashtext(${input.deviceId}))`)
      const replay = await previous(tx, input)
      if (replay !== undefined) return replay
    }
    const row = await write(tx)
    if (!row || !input) return row
    if (input.intent === 'send') {
      if (!row.fileBukti) throw new Error('Bukti tidak tersedia')
      const now = new Date()
      await tx
        .update(laporanRetribusi)
        .set({
          status: 'submitted',
          rejectionReason: null,
          verifiedAt: null,
          verifiedBy: null,
          submittedAt: now,
          updatedAt: now,
        })
        .where(eq(laporanRetribusi.id, row.id))
      const admins = await tx.select({ id: users.id }).from(users).where(eq(users.role, 'admin'))
      if (admins.length)
        await tx.insert(notifications).values(
          admins.map((admin) => ({
            userId: admin.id,
            type: 'info',
            title: 'Laporan Baru',
            message: `Laporan baru ${row.nomorLaporan} menunggu verifikasi.`,
            laporanId: row.id,
            isRead: false,
          }))
        )
    }
    await tx.insert(deviceReceipts).values({
      draftId: input.deviceId,
      userId: input.userId,
      reportId: row.id,
      fingerprint: input.fingerprint,
    })
    return { id: row.id }
  })
}
