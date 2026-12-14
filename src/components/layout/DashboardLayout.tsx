import { businessZone } from '../../lib/business-time'
/**
 * Dashboard Layout
 *
 * Main layout untuk dashboard pages dengan sidebar dan header
 */

import { useQuery } from '@tanstack/react-query'
import { useInputMode } from '../sisretda'
import './dashboard-shell.css'
import '../sisretda/workspace.css'
import {
  BarChart3,
  FileText,
  HelpCircle,
  Home,
  PlusCircle,
  Settings,
  Target,
  User,
  Users,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { getSettingByKey } from '../../lib/api/settings'
import NotificationBell from '../NotificationBell'
import UserDropdown from '../UserDropdown'
import { Footer } from './Footer'

export default function DashboardLayout() {
  // Get user role from localStorage with state to ensure reactivity
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('auth_user')
    return stored ? JSON.parse(stored) : null
  })
  const isAdmin = user?.role === 'admin'
  const location = useLocation()
  const keys = useInputMode()
  const previousPath = useRef(location.pathname)
  useLayoutEffect(() => {
    const from = previousPath.current
    previousPath.current = location.pathname
    // A new destination should not inherit the report's scroll position.
    // The register handles restoring its own position after editing.
    if (
      from !== location.pathname &&
      !location.pathname.startsWith('/dashboard/laporan-retribusi')
    ) {
      document.getElementById('main-content')?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [location.pathname])

  // Fetch logo_kabupaten from API
  const { data: logoKabupaten } = useQuery({
    queryKey: ['setting', 'logo_kabupaten'],
    queryFn: () => getSettingByKey('logo_kabupaten'),
  })

  // The Setting API returns { success, data: Setting } so we extract .data.value
  const logoUrl = logoKabupaten?.data?.value || '/logo.png'

  // Re-check user on mount and when localStorage changes
  useEffect(() => {
    const stored = localStorage.getItem('auth_user')
    if (stored) {
      const parsedUser = JSON.parse(stored)
      setUser(parsedUser)
    }

    // Listen for storage changes (from other tabs or manual updates)
    const handleStorageChange = (e: StorageEvent) => {
      // Discard this tab's in-memory queries if the session changes in another tab.
      if (!e.key || e.key === 'auth_token' || (e.key === 'auth_user' && !e.newValue)) {
        window.location.replace(localStorage.getItem('auth_token') ? '/dashboard' : '/login')
        return
      }
      if (e.key === 'auth_user' && e.newValue) {
        setUser(JSON.parse(e.newValue))
      }
    }

    // Listen for custom event (for same-tab updates)
    const handleUserUpdate = () => {
      const stored = localStorage.getItem('auth_user')
      if (stored) {
        setUser(JSON.parse(stored))
      }
    }

    const checkRestoredPage = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', checkRestoredPage)
    window.addEventListener('storage', handleStorageChange)
    window.addEventListener('userUpdated', handleUserUpdate)

    return () => {
      window.removeEventListener('pageshow', checkRestoredPage)
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('userUpdated', handleUserUpdate)
    }
  }, [])

  // Show login success toast on first load
  useEffect(() => {
    const justLoggedIn = sessionStorage.getItem('just_logged_in')
    if (justLoggedIn === 'true' && user?.username) {
      const now = new Date().toLocaleTimeString('id-ID', {
        timeZone: businessZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })

      toast.success(`User ${user.username} berhasil masuk pada jam ${now}`)
      sessionStorage.removeItem('just_logged_in')
    }
  }, [user?.username])

  // Navigation items
  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Beranda' },
    { path: '/dashboard/laporan-retribusi', icon: FileText, label: 'Laporan' },
    { path: '/dashboard/laporan-retribusi/create', icon: PlusCircle, label: 'Buat' },
    { path: '/dashboard/target-realisasi', icon: Target, label: 'Realisasi' },
    { path: '/dashboard/profile', icon: User, label: 'Profil' },
  ]

  const reports = '/dashboard/laporan-retribusi'
  const activeMobile = navItems.findIndex(
    (item) =>
      item.path === location.pathname ||
      (item.path === reports && location.pathname.startsWith(`${reports}/edit/`))
  )
  const theme = `srui ${keys}`

  return (
    <div className="sd-shell">
      <a className="sd-skip" href="#main-content">
        Lewati ke konten
      </a>
      <header className={`${theme} sd-head`}>
        <Link to="/dashboard" className="sd-brand">
          <img
            src={logoUrl}
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
            onLoad={(e) => {
              e.currentTarget.hidden = false
            }}
            alt=""
            width={28}
            height={28}
          />
          Sisretda
        </Link>
        <div className="sd-tools">
          <Link
            className="sd-btn quiet"
            to="/dashboard/help"
            aria-label="Pusat bantuan"
            title="Pusat bantuan"
          >
            <HelpCircle />
          </Link>
          <NotificationBell />
          {user && <UserDropdown user={user} />}
        </div>
      </header>
      <div className="sd-body">
        <aside className={`${theme} sd-rail`}>
          <nav aria-label="Menu utama">
            {[
              { path: '/dashboard', icon: Home, label: 'Dasbor' },
              { path: reports, icon: FileText, label: 'Laporan retribusi' },
              { path: '/dashboard/target-realisasi', icon: Target, label: 'Target & realisasi' },
              ...(isAdmin
                ? [
                    { path: '/dashboard/reports', icon: BarChart3, label: 'Rekap laporan' },
                    { path: '/dashboard/users', icon: Users, label: 'Manajemen pengguna' },
                    { path: '/dashboard/settings', icon: Settings, label: 'Pengaturan' },
                  ]
                : []),
              { path: '/dashboard/profile', icon: User, label: 'Profil saya' },
              { path: '/dashboard/help', icon: HelpCircle, label: 'Pusat bantuan' },
            ].map(({ path, icon: Icon, label }) => (
              <Link
                key={path}
                to={path}
                aria-current={
                  location.pathname === path
                    ? 'page'
                    : (path === reports || path === '/dashboard/settings') &&
                        location.pathname.startsWith(`${path}/`)
                      ? 'location'
                      : undefined
                }
              >
                <Icon />
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main id="main-content" className="sd-main" tabIndex={-1}>
          <div
            className={
              location.pathname.startsWith(reports) ? 'sd-content' : `sd-content work srui ${keys}`
            }
          >
            <Outlet />
          </div>
          <Footer className="srui sd-copyright" />
        </main>
      </div>
      <nav aria-label="Menu utama" className={`${theme} sd-dock`}>
        {navItems.map(({ path, icon: Icon, label }, i) => (
          <Link
            key={path}
            to={path}
            aria-current={
              i === activeMobile ? (path === location.pathname ? 'page' : 'location') : undefined
            }
          >
            <Icon />
            {label}
          </Link>
        ))}
        {activeMobile >= 0 && (
          <span aria-hidden="true" style={{ transform: `translateX(${100 * activeMobile}%)` }} />
        )}
      </nav>
    </div>
  )
}
