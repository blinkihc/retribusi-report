import { businessNow } from '../utils/business-time'
/**
 * Dashboard Routes
 *
 * Handles dashboard statistics and summary data
 *
 * Scope (applies to EVERY endpoint below):
 * - Only active (deleted_at IS NULL) reports with status 'verified' (Final).
 * - Counted by tanggal_setor, up to and including today. Future-dated reports are ignored.
 * - Operators only see their own reports; admins see all.
 *
 * Endpoints:
 * - GET /api/dashboard/stats - daily, weekly, monthly, year-to-date revenue, year-to-date report count and growth
 *   (stats and recent-reports share finalScope, so both use the same server day boundary)
 * - GET /api/dashboard/recent-reports - latest Final reports
 * - GET /api/dashboard/revenue-trend - monthly Final revenue
 * - GET /api/dashboard/revenue-trend-daily - daily Final revenue, today included
 * - GET /api/dashboard/opd-revenue, category-revenue, top-retribusi - Final rankings (all years up to today)
 *
 * Auth: Required (JWT)
 */

import { and, eq, sql } from 'drizzle-orm'
import { type Request, Router } from 'express'
import { db } from '../../src/lib/db'
import { jenisRetribusi, laporanRetribusi, opd } from '../../src/lib/db/schema'
import { sumMoney } from '../../src/lib/revenue'

import { addDays, category, pad, revenueScope, ymd } from '../utils/revenue'
export const dashboardRouter = Router()
dashboardRouter.get('/calendar', (_req, res) => {
  res.json({ today: ymd(businessNow()) })
})

const tanggal = laporanRetribusi.tanggalSetor
const nominal = laporanRetribusi.nominal
const sum = sql<string>`COALESCE(SUM(${nominal}), 0)::numeric`

/**
 * Shared scope of the dashboard: active Final reports, deposited up to today,
 * limited to the caller's own reports for operators.
 */
function finalScope(req: Request, now: Date) {
  const conditions = revenueScope(now)
  if (req.user?.role !== 'admin') {
    conditions.push(
      req.user?.userId ? eq(laporanRetribusi.submittedBy, req.user.userId) : sql`false`
    )
  }
  return conditions
}

/** Percentage change, same rule as before: no previous value means 100% (or 0% without current value). */
const growth = (current: number, previous: number) => {
  if (previous === 0) return current > 0 ? 100 : 0
  return ((current - previous) / previous) * 100
}

/**
 * GET /api/dashboard/stats
 * Final revenue today, this week (from Monday), this month and year to date,
 * plus the number of Final reports year to date.
 * The growth fields keep their original meaning (today vs yesterday, week to date vs the
 * previous week, month to date vs the previous month) but only count Final reports.
 */
dashboardRouter.get('/stats', async (req, res, next) => {
  try {
    const now = businessNow()
    const year = now.getFullYear()
    const monthNumber = now.getMonth() + 1
    const today = ymd(now)
    const yesterday = ymd(addDays(now, -1))
    const weekStart = ymd(addDays(now, now.getDay() === 0 ? -6 : 1 - now.getDay()))
    const lastWeekStart = ymd(addDays(new Date(`${weekStart}T12:00:00`), -7))
    const monthStart = `${year}-${pad(monthNumber)}-01`
    const lastMonthStart = ymd(new Date(year, now.getMonth() - 1, 1))
    const yearStart = `${year}-01-01`
    const earliest = [yesterday, lastWeekStart, lastMonthStart, yearStart].sort()[0]
    const from = (day: string) => sql`${tanggal} >= ${day}::timestamp`
    const between = (first: string, last: string) =>
      sql`(${tanggal} >= ${first}::timestamp AND ${tanggal} < ${last}::timestamp)`
    const total = (condition: ReturnType<typeof sql>) =>
      sql<string>`COALESCE(SUM(${nominal}) FILTER (WHERE ${condition}), 0)::numeric`

    const [row] = await db
      .select({
        daily: total(from(today)),
        yesterday: total(between(yesterday, today)),
        weekly: total(from(weekStart)),
        lastWeek: total(between(lastWeekStart, weekStart)),
        monthly: total(from(monthStart)),
        lastMonth: total(between(lastMonthStart, monthStart)),
        total: total(from(yearStart)),
        reports: sql<number>`(COUNT(*) FILTER (WHERE ${from(yearStart)}))::int`,
      })
      .from(laporanRetribusi)
      .where(and(...finalScope(req, now), from(earliest)))

    const daily = sumMoney([row?.daily || 0])
    const weekly = sumMoney([row?.weekly || 0])
    const monthly = sumMoney([row?.monthly || 0])

    res.json({
      success: true,
      data: {
        dailyRevenue: daily,
        dailyGrowth: growth(daily, sumMoney([row?.yesterday || 0])),
        weeklyRevenue: weekly,
        weeklyGrowth: growth(weekly, sumMoney([row?.lastWeek || 0])),
        monthlyRevenue: monthly,
        monthlyGrowth: growth(monthly, sumMoney([row?.lastMonth || 0])),
        totalRevenue: sumMoney([row?.total || 0]),
        totalReports: row?.reports || 0,
        period: {
          year,
          month: monthNumber,
          today,
          weekStart,
          yearStart,
        },
      },
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/recent-reports
 * Latest Final reports by deposit date
 */
dashboardRouter.get('/recent-reports', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100)
    const now = businessNow()

    const recentReports = await db
      .select({
        id: laporanRetribusi.id,
        nomorLaporan: laporanRetribusi.nomorLaporan,
        tanggalSetor: laporanRetribusi.tanggalSetor,
        nominal: laporanRetribusi.nominal,
        status: laporanRetribusi.status,
        jenisRetribusi: {
          id: jenisRetribusi.id,
          nama: jenisRetribusi.nama,
        },
        opd: {
          id: opd.id,
          nama: opd.nama,
        },
      })
      .from(laporanRetribusi)
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .where(and(...finalScope(req, now)))
      .orderBy(sql`${tanggal} DESC`, sql`${laporanRetribusi.id} DESC`)
      .limit(limit)

    res.json({
      success: true,
      data: recentReports,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/revenue-trend
 * Monthly Final revenue, from the first day of the month `months` months ago through today
 */
dashboardRouter.get('/revenue-trend', async (req, res, next) => {
  try {
    const months = Math.min(Math.max(Number(req.query.months) || 6, 1), 60)
    const now = businessNow()
    const start = new Date(now.getFullYear(), now.getMonth() - months, 1)

    const trend = await db
      .select({
        month: sql<number>`EXTRACT(MONTH FROM ${tanggal})::int`,
        year: sql<number>`EXTRACT(YEAR FROM ${tanggal})::int`,
        total: sum,
        count: sql<number>`count(*)::int`,
      })
      .from(laporanRetribusi)
      .where(and(...finalScope(req, now), sql`${tanggal} >= ${ymd(start)}::timestamp`))
      .groupBy(sql`EXTRACT(YEAR FROM ${tanggal})`, sql`EXTRACT(MONTH FROM ${tanggal})`)
      .orderBy(sql`EXTRACT(YEAR FROM ${tanggal})`, sql`EXTRACT(MONTH FROM ${tanggal})`)

    res.json({
      success: true,
      data: trend.map((item) => ({
        ...item,
        total: sumMoney([item.total]),
      })),
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/revenue-trend-daily
 * Daily Final revenue for the last `days` days, today included
 */
dashboardRouter.get('/revenue-trend-daily', async (req, res, next) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 366)
    const now = businessNow()
    const startDate = addDays(now, -(days - 1))

    const trend = await db
      .select({
        date: sql<string>`TO_CHAR(${tanggal}, 'YYYY-MM-DD')`,
        total: sum,
        count: sql<number>`count(*)::int`,
      })
      .from(laporanRetribusi)
      .where(and(...finalScope(req, now), sql`${tanggal} >= ${ymd(startDate)}::timestamp`))
      .groupBy(sql`TO_CHAR(${tanggal}, 'YYYY-MM-DD')`)
      .orderBy(sql`TO_CHAR(${tanggal}, 'YYYY-MM-DD')`)

    // Fill in missing days with 0
    const map = new Map(trend.map((item) => [item.date, item]))
    const result = []
    for (let i = 0; i < days; i++) {
      const dateStr = ymd(addDays(startDate, i))
      const item = map.get(dateStr)
      result.push(
        item
          ? { ...item, total: sumMoney([item.total || 0]) }
          : { date: dateStr, total: 0, count: 0 }
      )
    }

    res.json({
      success: true,
      data: result,
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/opd-revenue
 * Final revenue by OPD (Top 10, all years up to today)
 */
dashboardRouter.get('/opd-revenue', async (req, res, next) => {
  try {
    const opdRevenue = await db
      .select({
        opdNama: opd.nama,
        opdKode: opd.kode,
        total: sum,
      })
      .from(laporanRetribusi)
      .leftJoin(opd, eq(laporanRetribusi.opdId, opd.id))
      .where(and(...finalScope(req, businessNow())))
      .groupBy(opd.id, opd.nama, opd.kode)
      .orderBy(sql`COALESCE(SUM(${nominal}), 0)::numeric DESC`)
      .limit(10)

    res.json({
      success: true,
      data: opdRevenue.map((item) => ({
        ...item,
        total: sumMoney([item.total]),
      })),
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/category-revenue
 * Final revenue by category (all years up to today)
 */
dashboardRouter.get('/category-revenue', async (req, res, next) => {
  try {
    const categoryRevenue = await db
      .select({
        kategori: category,
        total: sum,
      })
      .from(laporanRetribusi)
      .where(and(...finalScope(req, businessNow())))
      .groupBy(category)
      .orderBy(sql`COALESCE(SUM(${nominal}), 0)::numeric DESC`)

    res.json({
      success: true,
      data: categoryRevenue.map((item) => ({
        ...item,
        total: sumMoney([item.total]),
      })),
    })
  } catch (error) {
    next(error)
  }
})

/**
 * GET /api/dashboard/top-retribusi
 * Top 5 retribusi types by Final revenue (all years up to today)
 */
dashboardRouter.get('/top-retribusi', async (req, res, next) => {
  try {
    const topRetribusi = await db
      .select({
        nama: sql<string>`COALESCE(NULLIF(BTRIM(${jenisRetribusi.nama}), ''), 'Tanpa jenis retribusi')`,
        total: sum,
      })
      .from(laporanRetribusi)
      .leftJoin(jenisRetribusi, eq(laporanRetribusi.jenisRetribusiId, jenisRetribusi.id))
      .where(and(...finalScope(req, businessNow())))
      .groupBy(jenisRetribusi.id, jenisRetribusi.nama)
      .orderBy(sql`COALESCE(SUM(${nominal}), 0)::numeric DESC`)
      .limit(5)

    res.json({
      success: true,
      data: topRetribusi.map((item) => ({
        ...item,
        total: sumMoney([item.total]),
      })),
    })
  } catch (error) {
    next(error)
  }
})
