/**
 * Error Handler Middleware
 *
 * Central error handling untuk Express
 */

import type { NextFunction, Request, Response } from 'express'

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) return res.destroy()
  const status =
    err instanceof Error &&
    'status' in err &&
    typeof err.status === 'number' &&
    [400, 413, 415].includes(err.status)
      ? err.status
      : 500
  if (status === 500) console.error('Kesalahan internal permintaan', _req.method)
  res.status(status).json({
    success: false,
    message:
      status === 500
        ? 'Permintaan gagal diproses. Silakan coba lagi.'
        : 'Format atau ukuran permintaan tidak sesuai.',
  })
}
