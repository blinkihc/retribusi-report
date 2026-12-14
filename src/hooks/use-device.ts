import { useEffect, useState } from 'react'
import { unlock, type Vault } from '../lib/auth/device'
export function useDevice() {
  const [vault, setVault] = useState<Vault>()
  const [failed, setFailed] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true

    async function start() {
      try {
        const next = await unlock()
        if (!live) return
        next.check()
        setVault(next)
        setFailed(false)
      } catch (error) {
        if (!live) return
        if ((error as { response?: { status: number } }).response?.status === 403)
          setVault(undefined)
        setFailed(true)
      }
    }
    start()
    const connection = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) setAttempt((n) => n + 1)
    }
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    return () => {
      live = false
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
    }
  }, [attempt])
  useEffect(() => {
    if (!vault) return
    const lock = () => {
      document.body.hidden = true
      window.location.replace('/login')
    }
    const timer = window.setTimeout(lock, Math.max(0, vault.expires - Date.now()))
    const onFocus = () => {
      try {
        vault.check()
      } catch {
        lock()
      }
    }
    const sessionChanged = (e: StorageEvent) => {
      if (!e.key || e.key === 'auth_token' || e.key === 'auth_user') onFocus()
    }
    const resume = (e: PageTransitionEvent) => {
      if (e.persisted) onFocus()
    }
    window.addEventListener('storage', sessionChanged)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', onFocus)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('storage', sessionChanged)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('focus', onFocus)
    }
  }, [vault])
  return { vault, online, failed, retry: () => setAttempt((n) => n + 1) }
}
