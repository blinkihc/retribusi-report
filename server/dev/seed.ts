// Development-only handlers. Type-checked during the build, never staged for release.
import { eq } from 'drizzle-orm'
import { db } from '../../src/lib/db'
import { jenisRetribusi, opd } from '../../src/lib/db/schema'
import { authMiddleware } from '../middleware/auth'
import { jenisRetribusiRouter } from '../routes/jenis-retribusi'
import { opdRouter } from '../routes/opd'

/**
 * POST /api/opd/seed
 * Seed OPD data from JSON file (admin only)
 */
opdRouter.post('/seed', authMiddleware, async (req, res, next) => {
  try {
    // Check if user is admin
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Hanya admin yang dapat seed data.',
      })
    }

    // Import JSON data
    const opdData = await import('../../docs/RBS_M_DINAS.json')
    const data = opdData.default || opdData

    let successCount = 0
    let errorCount = 0
    const errors: string[] = []

    for (const item of data) {
      try {
        // Transform data
        const transformedData = {
          kode: item.CPM_KODE,
          nama: item.CPM_DINAS,
          alamat: item.CPM_ALAMAT || null,
          isActive: true,
        }

        // Check if exists
        const [existing] = await db.select().from(opd).where(eq(opd.kode, transformedData.kode))

        if (existing) {
          // Update existing
          await db
            .update(opd)
            .set({
              ...transformedData,
              updatedAt: new Date(),
            })
            .where(eq(opd.kode, transformedData.kode))
        } else {
          // Insert new
          await db.insert(opd).values(transformedData)
        }

        successCount++
      } catch (error) {
        errorCount++
        errors.push(`Error processing ${item.CPM_KODE}: ${error}`)
      }
    }

    res.json({
      success: true,
      message: `Seeding selesai. Berhasil: ${successCount}, Gagal: ${errorCount}`,
      details: {
        successCount,
        errorCount,
        errors: errors.length > 0 ? errors : undefined,
      },
    })
  } catch (error) {
    next(error)
  }
})

/**
 * POST /api/jenis-retribusi/seed
 * Seed jenis retribusi data from JSON file (admin only)
 */
jenisRetribusiRouter.post('/seed', authMiddleware, async (req, res, next) => {
  try {
    // Check if user is admin
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak. Hanya admin yang dapat seed data.',
      })
    }

    // Import JSON data
    const retribusiData = await import('../../docs/Jenis-Retribusi-RETRIBUSI.json')
    const data = retribusiData.default || retribusiData

    let successCount = 0
    let errorCount = 0
    const errors: string[] = []

    for (const item of data) {
      try {
        // Transform data
        const transformedData = {
          kode: item.kode_rekening,
          nama: item.nama_rekening,
          kategori: item.jenis_retribusi,
          deskripsi: item.jenis_pelayanan,
          isActive: true,
        }

        // Check if exists by kode
        const [existing] = await db
          .select()
          .from(jenisRetribusi)
          .where(eq(jenisRetribusi.kode, transformedData.kode))

        if (existing) {
          // Update existing
          await db
            .update(jenisRetribusi)
            .set({
              ...transformedData,
              updatedAt: new Date(),
            })
            .where(eq(jenisRetribusi.kode, transformedData.kode))
        } else {
          // Insert new
          await db.insert(jenisRetribusi).values(transformedData)
        }

        successCount++
      } catch (error) {
        errorCount++
        errors.push(`Error processing ${item.kode_rekening}: ${error}`)
      }
    }

    res.json({
      success: true,
      message: `Seeding selesai. Berhasil: ${successCount}, Gagal: ${errorCount}`,
      details: {
        successCount,
        errorCount,
        errors: errors.length > 0 ? errors : undefined,
      },
    })
  } catch (error) {
    next(error)
  }
})
