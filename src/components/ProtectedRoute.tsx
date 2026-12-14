/**
 * Protected Route Component
 * Redirects non-admin users away from admin-only pages
 */

import { Navigate } from 'react-router-dom'
import { getStoredUser } from '../lib/auth/storage'

interface ProtectedRouteProps {
  children: React.ReactNode
  requireAdmin?: boolean
}

export default function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  if (!getStoredUser() || !localStorage.getItem('auth_token'))
    return <Navigate replace to="/login" />
  if (requireAdmin && getStoredUser()?.role !== 'admin') return <Navigate replace to="/dashboard" />
  return <>{children}</>
}
