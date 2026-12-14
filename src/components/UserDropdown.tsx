import { businessZone } from '../lib/business-time'
/**
 * User Dropdown Component
 *
 * Dropdown menu in header showing avatar, username, profile link, and logout
 */

import { BarChart3, LogOut, Settings, User, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { logout } from '../lib/api/client'
import type { User as UserType } from '../lib/auth/storage'
import { getAvatarById } from '../lib/avatars'

interface UserDropdownProps {
  user: UserType
}

export default function UserDropdown({ user }: UserDropdownProps) {
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const avatar = getAvatarById(user.avatar || 'avatar-1')

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleLogout = async () => {
    try {
      const confirmed = await logout()
      if (!confirmed) {
        // Login is bundled eagerly. Do not request a fresh HTML page while offline.
        navigate('/login?local=1', { replace: true })
        return
      }
      const now = new Date()
      const time = now.toLocaleTimeString('id-ID', {
        timeZone: businessZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      toast.success(`User ${user.username} berhasil keluar pada jam ${time}`)
      window.location.replace('/login')
    } catch (_error) {
      toast.error('Sesi masih terbuka. Coba keluar lagi.')
    }
  }

  return (
    <div
      className="relative"
      ref={dropdownRef}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setIsOpen(false)
          dropdownRef.current?.querySelector('button')?.focus()
        }
      }}
    >
      {/* Avatar Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="sd-btn quiet sd-user"
      >
        <span className="sr-only">Menu akun</span>
        <img
          src={avatar.imageUrl}
          alt=""
          className="h-8 w-8 rounded-full border-2 border-white shadow-sm object-cover"
        />
        <div className="hidden md:block text-left">
          <p className="text-sm font-medium text-gray-900">{user.username}</p>
          <p className="text-xs text-slate-600 capitalize">{user.role}</p>
        </div>
        <svg
          className={`w-4 h-4 text-slate-600 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown Menu */}
      <div
        className="sd-menu sd-account py-2"
        ref={(el) => {
          if (el) el.inert = !isOpen
        }}
        data-open={isOpen}
      >
        {/* User Info */}
        <div className="px-4 py-3 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">{user.fullName}</p>
          <p className="text-xs text-slate-600">{user.email}</p>
        </div>

        {/* Menu Items */}
        <div className="py-1">
          <Link
            to="/dashboard/profile"
            onClick={() => setIsOpen(false)}
            className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-gray-50 transition-colors"
          >
            <User className="h-4 w-4" />
            Lihat profil
          </Link>

          {user.role === 'admin' && (
            <div className="lg:hidden">
              <Link
                className="flex items-center gap-3 px-4"
                to="/dashboard/reports"
                onClick={() => setIsOpen(false)}
              >
                <BarChart3 size={16} />
                Rekap laporan
              </Link>
              <Link
                className="flex items-center gap-3 px-4"
                to="/dashboard/users"
                onClick={() => setIsOpen(false)}
              >
                <Users size={16} />
                Manajemen pengguna
              </Link>
            </div>
          )}
          {user.role === 'admin' && (
            <Link
              to="/dashboard/settings"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-gray-50 transition-colors"
            >
              <Settings className="h-4 w-4" />
              Pengaturan
            </Link>
          )}

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  )
}
