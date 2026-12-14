import { apiClient } from '../api/client'
import type { LaporanRetribusiCreateData as Fields } from '../api/laporan-retribusi'
import { getStoredToken, getStoredUser } from './storage'

export type Snapshot = {
  fields: Fields
  step: number
  category: string
  service: string
  reportId?: number
  version?: string
  label: string
  missing?: boolean
}
type Info = Snapshot & {
  at: number
  proof?: { id: string; name: string; type: string; modified: number }
}
type Cipher = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer }
type Row = { rev: string; data: Cipher }
export type Item = { id: string; rev: string; info: Info }
export class Changed extends Error {}
const enc = new TextEncoder()
const prefix = 'sisretda.device.v1:'
const dbName = 'sisretda-device-v1'
export const changedEvent = 'device-drafts-changed'

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('fields')
      req.result.createObjectStore('files')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('Database blocked'))
  })
}
async function read<T>(store: string, key: string) {
  const db = await database()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(store)
      const request = tx.objectStore(store).get(key)
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
// Compare and replace in a single serialized IndexedDB transaction, including proof changes.
async function commit(
  key: string,
  rev: string | undefined,
  check: () => void,
  row?: Row,
  blob?: Cipher | null
) {
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['fields', 'files'], 'readwrite', { durability: 'strict' })
      const fields = tx.objectStore('fields')
      const request = fields.get(key)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Changed())
      request.onsuccess = () => {
        try {
          check()
          if (request.result?.rev !== rev) throw new Changed()
          if (row) fields.put(row, key)
          else fields.delete(key)
          if (blob) tx.objectStore('files').put(blob, key)
          else if (!row || blob === null) tx.objectStore('files').delete(key)
        } catch (e) {
          tx.abort()
          reject(e)
        }
      }
    })
  } finally {
    db.close()
  }
}

function identity() {
  const u = getStoredUser()
  return u && JSON.stringify([u.id, u.role, u.opdId ?? null])
}
export async function unlock() {
  const token = getStoredToken()
  const owner = identity()
  if (!owner || !token) throw new Error('Session')
  const started = Date.now()
  const { data } = await apiClient.get<{
    scope: string
    namespace: string
    key: string
    remainingMs: number
  }>('/api/laporan-retribusi/device-key', { timeout: 8000 })
  const expires = started + data.remainingMs
  const check = () => {
    if (
      !Number.isFinite(expires) ||
      Date.now() >= expires ||
      token !== getStoredToken() ||
      owner !== identity()
    )
      throw new Error('Session')
  }
  check()
  if (data.scope !== owner) {
    window.location.replace('/login')
    throw new Error('Session')
  }
  const key = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(atob(data.key), (c) => c.charCodeAt(0)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt']
  )
  const space = `${prefix + data.namespace}:`
  data.key = ''
  const seal = async (aad: string, plain: ArrayBuffer | Uint8Array<ArrayBuffer>) => {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    return {
      iv,
      bytes: await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode(aad) },
        key,
        plain
      ),
    }
  }
  const open = (aad: string, value: Cipher) =>
    crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: value.iv, additionalData: enc.encode(aad) },
      key,
      value.bytes
    )
  async function decode(id: string, row: Row): Promise<Item> {
    const plain = await open(`${space + id}:${row.rev}`, row.data)
    check()
    return { id, rev: row.rev, info: JSON.parse(new TextDecoder().decode(plain)) }
  }
  function signal(id: string, rev?: string) {
    try {
      if (rev) localStorage.setItem(space + id, rev)
      else localStorage.removeItem(space + id)
    } catch {
      // The opaque cross-tab index is recoverable. IndexedDB is authoritative.
    }
    window.dispatchEvent(new Event(changedEvent))
  }
  async function list() {
    check()
    const db = await database()
    const rows: { id: string; row: Row }[] = []
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('fields')
        const cursor = tx
          .objectStore('fields')
          .openCursor(IDBKeyRange.bound(space, `${space}\uffff`))
        cursor.onsuccess = () => {
          const entry = cursor.result
          if (!entry) return
          const id = String(entry.key).slice(space.length)
          const value = entry.value
          rows.push({ id, row: value })
          entry.continue()
        }
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    } finally {
      db.close()
    }
    const items = await Promise.all(rows.map(({ id, row }) => decode(id, row)))
    check()
    return items.sort((a, b) => b.info.at - a.info.at)
  }
  async function assertCurrent(item: Item) {
    const row = await read<Row>('fields', space + item.id)
    check()
    if (!row || row.rev !== item.rev) throw new Changed()
  }
  async function load(id: string) {
    const row = await read<Row>('fields', space + id)
    if (!row) throw new Changed()
    const item = await decode(id, row)
    const proof = item.info.proof
    let file: File | null = null
    if (proof) {
      try {
        const blob = await read<Cipher>('files', space + id)
        if (!blob) throw new Error('Missing proof')
        file = new File([await open(`${space + id}:file:${proof.id}`, blob)], proof.name, {
          type: proof.type,
          lastModified: proof.modified,
        })
      } catch {
        item.info.missing = true
      }
    }
    check()
    return { item, file }
  }
  async function save(
    id: string,
    rev: string | undefined,
    snapshot: Snapshot,
    file: File | null,
    reuse?: Info['proof']
  ) {
    check()
    const next = crypto.randomUUID()
    const info: Info = { ...snapshot, at: Date.now() }
    const store = async (blob?: Cipher | null) => {
      const data = await seal(`${space + id}:${next}`, enc.encode(JSON.stringify(info)))
      await commit(space + id, rev, check, { rev: next, data }, blob)
    }
    if (file && reuse) {
      info.proof = reuse
      await store()
    } else if (file) {
      try {
        const proof = {
          id: crypto.randomUUID(),
          name: file.name,
          type: file.type,
          modified: file.lastModified,
        }
        info.proof = proof
        await store(await seal(`${space + id}:file:${proof.id}`, await file.arrayBuffer()))
      } catch (e) {
        if (e instanceof Changed) throw e
        delete info.proof
        info.missing = true
        await store(null)
      }
    } else await store(null)
    signal(id, next)
    return { id, rev: next, info }
  }
  async function remove(item: Item) {
    await commit(space + item.id, item.rev, check)
    signal(item.id)
  }
  return { list, load, save, remove, check, assertCurrent, expires, space }
}
export type Vault = Awaited<ReturnType<typeof unlock>>
