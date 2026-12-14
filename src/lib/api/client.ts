/**
 * API Client
 *
 * Axios instance with authentication and error handling
 */

import axios from 'axios'

// Di development: VITE_API_URL bisa diset ke http://localhost:5000
// Di production: empty string → request jadi relative path (/api/...) karena Express serve frontend + API di port yang sama
const API_BASE_URL = import.meta.env.VITE_API_URL || ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor - add auth token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token')
    if (config.headers.Authorization && config.headers.Authorization !== `Bearer ${token}`) {
      return Promise.reject(new Error('Sesi berubah.'))
    }
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response interceptor - handle errors
apiClient.interceptors.response.use(
  (response) => {
    const sent = response.config.headers.Authorization
    if (sent && sent !== `Bearer ${localStorage.getItem('auth_token')}`)
      return Promise.reject(new Error('Sesi berubah. Muat ulang halaman.'))
    return response
  },
  (error) => {
    if (
      error.response?.status === 401 &&
      error.response?.data?.code !== 'CURRENT_PASSWORD_INVALID' &&
      error.config?.headers?.Authorization === `Bearer ${localStorage.getItem('auth_token')}`
    ) {
      // Token expired or invalid
      clearSession()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

// API helper functions
export const api = {
  // Auth
  login: async (username: string, password: string, rememberMe = false) => {
    const response = await apiClient.post('/api/auth/login', { username, password, rememberMe })
    return response.data
  },

  logout: async () => {
    const response = await apiClient.post('/api/auth/logout', undefined, { timeout: 5000 })
    return response.data
  },

  getMe: async () => {
    const response = await apiClient.get('/api/auth/me')
    return response.data
  },

  // Dashboard
  getDashboardStats: async () => {
    const response = await apiClient.get('/api/dashboard/stats')
    return response.data
  },

  getRecentReports: async (limit = 10) => {
    const response = await apiClient.get(`/api/dashboard/recent-reports?limit=${limit}`)
    return response.data
  },

  getRevenueTrend: async (months = 6) => {
    const response = await apiClient.get(`/api/dashboard/revenue-trend?months=${months}`)
    return response.data
  },

  getRevenueTrendDaily: async (days = 30) => {
    const response = await apiClient.get(`/api/dashboard/revenue-trend-daily?days=${days}`)
    return response.data
  },

  getOPDRevenue: async () => {
    const response = await apiClient.get('/api/dashboard/opd-revenue')
    return response.data
  },

  getCategoryRevenue: async () => {
    const response = await apiClient.get('/api/dashboard/category-revenue')
    return response.data
  },

  getTopRetribusi: async () => {
    const response = await apiClient.get('/api/dashboard/top-retribusi')
    return response.data
  },

  // Reports
  getReports: async () => {
    const response = await apiClient.get('/api/reports')
    return response.data
  },

  createReport: async (data: any) => {
    const response = await apiClient.post('/api/reports', data)
    return response.data
  },

  // Users
  getUsers: async () => {
    const response = await apiClient.get('/api/users')
    return response.data
  },
}

// Helper function for logout
function clearSession() {
  localStorage.removeItem('auth_token')
  localStorage.removeItem('auth_user')
  localStorage.removeItem('remember_me')
  localStorage.removeItem('user')
}

export const logout = async () => {
  const token = localStorage.getItem('auth_token')
  try {
    if (!navigator.onLine) return false
    await api.logout()
    return true
  } catch {
    return false
  } finally {
    // An unreachable server must not leave a shared workstation unlocked.
    if (token === localStorage.getItem('auth_token')) clearSession()
  }
}
