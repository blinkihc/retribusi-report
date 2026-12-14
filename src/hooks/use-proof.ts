import { useEffect, useState } from 'react'
import { apiClient } from '../lib/api/client'
import type { LaporanRetribusi } from '../lib/api/laporan-retribusi'

export function useProof(report?: LaporanRetribusi | null) {
  const id = report?.fileBukti ? report.id : undefined
  const [attempt, retry] = useState(0)
  const key = id ? [id, report?.fileBukti, attempt].join(':') : undefined
  const [file, setFile] = useState<{ key: string; url?: string; pdf?: boolean }>()
  useEffect(() => {
    if (!key || !id) return
    let url: string | undefined
    const controller = new AbortController()
    apiClient
      .get<Blob>(`/api/laporan-retribusi/${id}/bukti`, {
        responseType: 'blob',
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return
        if (!['image/png', 'image/jpeg', 'application/pdf'].includes(data.type)) throw Error()
        url = URL.createObjectURL(data)
        setFile({ key, url, pdf: data.type === 'application/pdf' })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFile({ key })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, key])
  const current = file?.key === key ? file : undefined
  return {
    url: current?.url,
    pdf: current?.pdf,
    failed: !!current && !current.url,
    reload: () => retry((n) => n + 1),
  }
}
