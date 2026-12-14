/**
 * Authentication Routes
 *
 * Handles user authentication (login, logout)
 *
 * Endpoints:
 * - POST /api/auth/login - User login with Remember Me
 *   Body: { username, password, rememberMe }
 *   Returns: { token, user }
 *
 * - POST /api/auth/logout - User logout
 *
 * Features:
 * - Password verification dengan bcrypt
 * - JWT token generation (8h default, 7d with Remember Me)
 * - Audit logging untuk login events
 * - Input validation dengan Zod schema
 *
 * Auth: Not required for login, required for logout
 * Last Updated: 2025-11-13
 */

import crypto from 'node:crypto'
import { and, eq, ne } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { comparePassword, hashPassword } from '../../src/lib/auth/bcrypt'
import { generateToken } from '../../src/lib/auth/jwt'
import { db } from '../../src/lib/db'
import { auditLog, loginSessions, users } from '../../src/lib/db/schema'
import { loginSchema } from '../../src/lib/validation/user'
import { authMiddleware } from '../middleware/auth'
import { validateCaptcha } from '../middleware/captcha'
import { loginRateLimiter, recordFailedAttempt, resetAttempts } from '../middleware/rate-limiter'

export const authRouter = Router()

/**
 * POST /api/auth/login
 * User login — dilindungi rate limiter + CAPTCHA
 */
authRouter.post('/login', loginRateLimiter, validateCaptcha, async (req, res, next) => {
  try {
    // Validate request body
    const validationResult = loginSchema.safeParse(req.body)

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        message: 'Data tidak valid',
        errors: validationResult.error.issues.map((e) => e.message),
      })
    }

    const { username, password } = validationResult.data
    const rememberMe = req.body.rememberMe === true

    // Find user
    const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1)

    const ip = req.ip || req.socket?.remoteAddress || 'unknown'
    // A failed sign-in consumes one slot regardless of account state.
    if (
      !user ||
      !(await comparePassword(password, user.password)) ||
      !user.isActive ||
      user.deletedAt
    ) {
      const { remainingAttempts, blocked, blockMinutes } = recordFailedAttempt(ip)
      return res.status(401).json({
        success: false,
        message: blocked
          ? `Terlalu banyak percobaan gagal. Coba lagi dalam ${blockMinutes} menit.`
          : `Nama pengguna atau kata sandi salah. Sisa percobaan: ${remainingAttempts}`,
        remainingAttempts,
      })
    }

    // Generate session ID
    const sessionId = crypto.randomUUID()

    // Generate JWT token (7 days if rememberMe, 8 hours default)
    const token = generateToken(
      {
        userId: user.id,
        username: user.username,
        role: user.role,
        opdId: user.opdId || undefined,
        sessionId,
      },
      rememberMe
    )

    // Serialize sign-in with a concurrent account reset or reassignment.
    const created = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(users).where(eq(users.id, user.id)).for('update')
      if (
        !current?.isActive ||
        current.deletedAt ||
        current.password !== user.password ||
        current.role !== user.role ||
        current.opdId !== user.opdId ||
        current.username !== user.username
      )
        return false
      // Insert login session record
      await tx.insert(loginSessions).values({
        sessionId,
        userId: user.id,
        ipAddress: ip,
        userAgent: req.get('user-agent') || 'unknown',
      })

      // Update user lastLogin
      await tx.update(users).set({ lastLogin: new Date() }).where(eq(users.id, user.id))

      // Log successful login
      await tx.insert(auditLog).values({
        userId: user.id,
        action: 'login',
        tableName: 'users',
        recordId: user.id,
        newValues: JSON.stringify({ username: user.username }),
        ipAddress: ip,
        userAgent: req.get('user-agent') || 'unknown',
      })

      return true
    })
    if (!created)
      return res
        .status(401)
        .json({ success: false, message: 'Akun berubah. Silakan masuk kembali.' })
    resetAttempts(ip)
    res.setHeader('Cache-Control', 'no-store')
    // Return success with token and user data
    res.json({
      success: true,
      message: 'Login berhasil',
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        opdId: user.opdId,
        avatar: user.avatar,
        lastLogin: new Date().toISOString(),
      },
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/auth/logout
 * Revoke exactly the caller's session. Never accept the identity from the body.
 */
authRouter.post('/logout', authMiddleware, async (req, res, next) => {
  try {
    if (!req.user?.sessionId) return res.sendStatus(401)
    const { userId, sessionId } = req.user
    await db.transaction(async (tx) => {
      await tx
        .delete(loginSessions)
        .where(and(eq(loginSessions.userId, userId), eq(loginSessions.sessionId, sessionId)))
      await tx.insert(auditLog).values({
        userId,
        action: 'logout',
        tableName: 'users',
        recordId: userId,
        ipAddress: req.ip || 'unknown',
        userAgent: req.get('user-agent') || 'unknown',
      })
    })
    res.json({ success: true, message: 'Logout berhasil' })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/auth/me
 * Get current user info (requires auth token)
 */
authRouter.get('/me', authMiddleware, async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User tidak ditemukan',
      })
    }

    // Get full user data from database
    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        opdId: users.opdId,
        avatar: users.avatar,
        isActive: users.isActive,
        lastLogin: users.lastLogin,
      })
      .from(users)
      .where(eq(users.id, req.user.userId))
      .limit(1)

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan',
      })
    }

    res.json({
      success: true,
      user,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * PUT /api/auth/profile
 * Update own profile (authenticated user)
 */
const updateProfileSchema = z.object({
  fullName: z.string().optional(),
  email: z.string().email('Format email tidak valid').or(z.literal('')).optional(),
  avatar: z.string().optional(),
})

authRouter.put('/profile', authMiddleware, async (req, res, next) => {
  try {
    const validationResult = updateProfileSchema.safeParse(req.body)

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        message: 'Data tidak valid',
        errors: validationResult.error.issues.map((e) => e.message),
      })
    }

    const validatedData = validationResult.data

    // Get current user
    if (!req.user?.sessionId) return res.sendStatus(401)
    const [user] = await db.select().from(users).where(eq(users.id, req.user.userId))

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan',
      })
    }

    // Check if email is being changed and if it's already taken
    if (validatedData.email && validatedData.email !== '' && validatedData.email !== user.email) {
      const [emailExists] = await db
        .select()
        .from(users)
        .where(eq(users.email, validatedData.email))

      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email sudah terdaftar. Silakan gunakan email lain.',
        })
      }
    }

    // Prepare update data (only include non-empty fields)
    const updateData: any = {}
    if (validatedData.fullName && validatedData.fullName !== '') {
      updateData.fullName = validatedData.fullName
    }
    if (validatedData.email && validatedData.email !== '') {
      updateData.email = validatedData.email
    }
    if (validatedData.avatar && validatedData.avatar !== '') {
      updateData.avatar = validatedData.avatar
    }

    // Update user
    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, user.id))
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        opdId: users.opdId,
        avatar: users.avatar,
        isActive: users.isActive,
        lastLogin: users.lastLogin,
      })

    // Log audit
    await db.insert(auditLog).values({
      userId: user.id,
      action: 'update',
      tableName: 'users',
      recordId: user.id,
      details: `User ${user.username} updated profile`,
    })

    res.json({
      success: true,
      message: 'Profil berhasil diperbarui',
      data: updated,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/auth/change-password
 * Change user password
 */
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password saat ini harus diisi'),
  newPassword: z.string().min(6, 'Password baru minimal 6 karakter'),
})

authRouter.post('/change-password', authMiddleware, async (req, res, next) => {
  try {
    const validationResult = changePasswordSchema.safeParse(req.body)

    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        message: 'Data tidak valid',
        errors: validationResult.error.issues.map((e) => e.message),
      })
    }

    const { currentPassword, newPassword } = validationResult.data

    // Get user
    if (!req.user?.sessionId) return res.sendStatus(401)
    const [user] = await db.select().from(users).where(eq(users.id, req.user.userId))

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User tidak ditemukan',
      })
    }

    // Verify current password
    const isPasswordValid = await comparePassword(currentPassword, user.password)

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'Password saat ini salah',
      })
    }

    // Hash new password
    const hashedPassword = await hashPassword(newPassword)

    const sessionId = req.user.sessionId
    const changed = await db.transaction(async (tx) => {
      const [record] = await tx
        .update(users)
        .set({ password: hashedPassword })
        .where(and(eq(users.id, user.id), eq(users.password, user.password)))
        .returning({ id: users.id })
      if (!record) return false
      await tx
        .delete(loginSessions)
        .where(and(eq(loginSessions.userId, user.id), ne(loginSessions.sessionId, sessionId)))
      await tx.insert(auditLog).values({
        userId: user.id,
        action: 'update',
        tableName: 'users',
        recordId: user.id,
        details: 'Kata sandi diubah',
      })
      return true
    })
    if (!changed) return res.status(409).json({ success: false, message: 'Silakan masuk kembali.' })
    res.json({
      success: true,
      message: 'Password berhasil diubah',
    })
  } catch (error) {
    next(error)
  }
})
