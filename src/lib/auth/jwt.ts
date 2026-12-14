/**
 * JWT Utilities
 *
 * Functions untuk generate dan verify JWT tokens
 *
 * Features:
 * - Generate JWT dengan custom expiration (8h default, 7d with Remember Me)
 * - Verify JWT dan extract payload
 * - Secure secret dari environment variable
 *
 * Token Payload:
 * - userId: number
 * - username: string
 * - role: 'admin' | 'operator'
 * - opdId?: number (optional, for operators)
 *
 * Last Updated: 2025-11-13
 */

import jwt from 'jsonwebtoken'

function signingKey() {
  const value = process.env.JWT_SECRET
  if (!value || Buffer.byteLength(value.trim()) < 32) throw new Error('JWT_SECRET minimal 32 byte')
  return value
}
const JWT_SECRET = signingKey()
const ttl = /^(\d+)(s|m|h|d)$/.exec(process.env.JWT_EXPIRES_IN || '8h')
const seconds = ttl ? Number(ttl[1]) * ({ s: 1, m: 60, h: 3600, d: 86400 }[ttl[2]] ?? 0) : 0
if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > 604800)
  throw new Error('JWT_EXPIRES_IN harus berdurasi 1 detik sampai 7 hari, contoh 8h')

export interface JWTPayload {
  userId: number
  username: string
  role: 'admin' | 'operator'
  opdId?: number
  sessionId?: string
}

/**
 * Generate JWT token
 */
export function generateToken(payload: JWTPayload, rememberMe = false): string {
  const expiresIn = rememberMe ? 604800 : seconds
  return jwt.sign({ ...payload }, JWT_SECRET, {
    expiresIn,
    algorithm: 'HS256',
  })
}

/**
 * Verify and decode JWT token
 */
export function verifyToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      maxAge: '7d',
    }) as JWTPayload & jwt.JwtPayload
    if (
      !Number.isSafeInteger(decoded.exp) ||
      typeof decoded.sessionId !== 'string' ||
      !decoded.sessionId
    )
      return null
    return decoded
  } catch {
    return null
  }
}

/**
 * Decode JWT token without verification (for debugging)
 */
export function decodeToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.decode(token) as JWTPayload
    return decoded
  } catch (error) {
    console.error('JWT decode failed:', error)
    return null
  }
}

/**
 * Extract token from Authorization header
 */
export function extractTokenFromHeader(authHeader: string | null): string | null {
  if (!authHeader) return null

  // Expected format: "Bearer <token>"
  const parts = authHeader.split(' ')
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null
  }

  return parts[1]
}
