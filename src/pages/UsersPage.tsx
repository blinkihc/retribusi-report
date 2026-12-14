import { businessZone } from '../lib/business-time'
/**
 * Users Management Page
 *
 * CRUD operations for user management
 * Admin only access
 *
 * Last Updated: 2025-11-15
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Plus, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button, Field, Layer, Notice } from '../components/sisretda'
import { Heading, Readout } from '../components/sisretda/Workspace'
import { getOPDList } from '../lib/api/opd'
import {
  type CreateUserData,
  createUser,
  deleteUser,
  getUsers,
  type UpdateUserData,
  type User,
  updateUser,
} from '../lib/api/users'

export default function UsersPage() {
  const queryClient = useQueryClient()
  const [showModal, setShowModal] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [formData, setFormData] = useState<CreateUserData>({
    username: '',
    email: '',
    password: '',
    fullName: '',
    role: 'operator',
    opdId: null,
  })
  const [usernameError, setUsernameError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // Alert dialog state
  const [alertDialog, setAlertDialog] = useState<{
    open: boolean
    title: string
    description: string
    type: 'success' | 'error'
  }>({
    open: false,
    title: '',
    description: '',
    type: 'success',
  })

  // Generate Password
  const generatePassword = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'
    let pass = ''
    for (let i = 0; i < 12; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setFormData({ ...formData, password: pass })
    setShowPassword(true) // Show password when generated
  }

  // Password Strength
  const getPasswordStrength = (password: string) => {
    if (!password) return 0
    let score = 0
    if (password.length >= 8) score++
    if (/[A-Z]/.test(password)) score++
    if (/[a-z]/.test(password)) score++
    if (/[0-9]/.test(password)) score++
    if (/[^A-Za-z0-9]/.test(password)) score++
    return score
  }

  const getStrengthColor = (score: number) => {
    if (score <= 2) return 'bg-red-500'
    if (score <= 3) return 'bg-yellow-500'
    if (score <= 4) return 'bg-blue-500'
    return 'bg-green-500'
  }

  // Fetch users
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
  })

  const users = usersQuery.data
  // Fetch OPD list for dropdown
  const { data: opdList } = useQuery({
    queryKey: ['opd-list'],
    queryFn: () => getOPDList({ isActive: 'true', limit: 100 }),
  })

  // Create user mutation
  const createMutation = useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setShowModal(false)
      resetForm()
      setAlertDialog({
        open: true,
        title: 'Berhasil!',
        description: 'Pengguna berhasil dibuat!',
        type: 'success',
      })
    },
    onError: (error: any) => {
      setAlertDialog({
        open: true,
        title: 'Gagal!',
        description: error.response?.data?.message || 'Gagal membuat user',
        type: 'error',
      })
    },
  })

  // Update user mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateUserData }) => {
      return updateUser(id, data).then((saved) => {
        if (saved.email !== data.email) throw Error('Email belum diperbarui')
        return saved
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setShowModal(false)
      setEditingUser(null)
      resetForm()
      setAlertDialog({
        open: true,
        title: 'Berhasil!',
        description: 'Pengguna berhasil diperbarui!',
        type: 'success',
      })
    },
    onError: (error: any) => {
      setAlertDialog({
        open: true,
        title: 'Gagal!',
        description: error.response?.data?.message || 'Gagal memperbarui pengguna',
        type: 'error',
      })
    },
  })

  // Delete user mutation
  const deleteMutation = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setAlertDialog({
        open: true,
        title: 'Berhasil!',
        description: 'Pengguna berhasil dihapus!',
        type: 'success',
      })
    },
    onError: (error: any) => {
      setAlertDialog({
        open: true,
        title: 'Gagal!',
        description: error.response?.data?.message || 'Gagal menghapus user',
        type: 'error',
      })
    },
  })

  const resetForm = () => {
    setFormData({
      username: '',
      email: '',
      password: '',
      fullName: '',
      role: 'operator',
      opdId: null,
    })
    setUsernameError('')
    setEmailError('')
  }

  // Validate username
  const validateUsername = (username: string) => {
    if (username.length > 0 && username.length < 4) {
      setUsernameError('Nama pengguna minimal 4 karakter')
      return false
    }

    // Check for duplicate username
    const isDuplicate = users?.some(
      (user) => user.username === username && user.id !== editingUser?.id
    )
    if (isDuplicate) {
      setUsernameError('Nama pengguna sudah digunakan')
      return false
    }

    setUsernameError('')
    return true
  }

  // Validate email
  const validateEmail = (email: string) => {
    if (email.length === 0) {
      setEmailError('')
      return true
    }

    // Basic email regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      setEmailError('Format email tidak valid')
      return false
    }

    // Check for duplicate email
    const isDuplicate = users?.some((user) => user.email === email && user.id !== editingUser?.id)
    if (isDuplicate) {
      setEmailError('Email sudah digunakan')
      return false
    }

    setEmailError('')
    return true
  }

  const handleOpenModal = (user?: User) => {
    resetForm()
    setShowPassword(false)
    if (user) {
      setEditingUser(user)
      setFormData({
        username: user.username,
        email: user.email,
        password: '', // Don't populate password
        fullName: user.fullName,
        role: user.role,
        opdId: user.opdId,
      })
    } else {
      setEditingUser(null)
      resetForm()
    }
    setShowModal(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    // Validate before submit
    const isUsernameValid = validateUsername(formData.username)
    const isEmailValid = validateEmail(formData.email)

    if (!isUsernameValid || !isEmailValid) {
      return
    }

    if (editingUser) {
      // Update user
      const updateData: UpdateUserData = {
        email: formData.email,
        username: formData.username,
        fullName: formData.fullName,
        role: formData.role,
        opdId: formData.opdId,
      }
      // Only include password if it's not empty
      if (formData.password) {
        updateData.password = formData.password
      }
      updateMutation.mutate({ id: editingUser.id, data: updateData })
    } else {
      // Create user
      createMutation.mutate(formData)
    }
  }

  const [search, setSearch] = useState('')
  const term = search.trim().toLocaleLowerCase('id-ID')
  const visibleUsers = users?.filter((u) => {
    if (!term) return true
    const unit = opdList?.data.find((o) => o.id === u.opdId)
    return [u.fullName, u.username, unit?.nama, unit?.kode].some((value) =>
      value?.toLocaleLowerCase('id-ID').includes(term)
    )
  })
  const [remove, setRemove] = useState<User>()
  const busy = createMutation.isPending || updateMutation.isPending
  return (
    <div className="work-stack">
      <Heading title="Manajemen pengguna" note="Akun, peran dan penugasan OPD.">
        <Button tone="primary" onClick={() => handleOpenModal()}>
          <Plus />
          Tambah pengguna
        </Button>
      </Heading>
      <div className="sd-group">
        <Field label="Cari pengguna">
          <input
            type="search"
            placeholder="Nama, akun atau OPD"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        {search && (
          <Button tone="quiet" onClick={() => setSearch('')}>
            Hapus filter
          </Button>
        )}
      </div>
      <Readout
        query={usersQuery}
        empty={
          !visibleUsers?.length && (term ? 'Tidak ada pengguna yang cocok.' : 'Belum ada pengguna.')
        }
      >
        <div className="work-scroll directory">
          <table>
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Peran</th>
                <th>OPD</th>
                <th>Status</th>
                <th>Terakhir masuk</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers?.map((u) => (
                <tr key={u.id}>
                  <td data-label="Pengguna">
                    <b>{u.fullName}</b>
                    <small>{u.username}</small>
                  </td>
                  <td data-label="Peran">{u.role === 'admin' ? 'Admin' : 'Operator'}</td>
                  <td data-label="OPD">
                    {u.opdId
                      ? opdList?.data.find((o) => o.id === u.opdId)?.nama || `OPD ${u.opdId}`
                      : 'Semua'}
                  </td>
                  <td data-label="Status">
                    <span className={`work-status ${u.isActive ? 'verified' : ''}`}>
                      {u.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td data-label="Terakhir masuk">
                    {u.lastLogin
                      ? new Date(u.lastLogin).toLocaleString('id-ID', { timeZone: businessZone })
                      : 'Belum pernah'}
                  </td>
                  <td>
                    <div className="sd-group">
                      <Button
                        tone="quiet"
                        aria-label={`Edit ${u.username}`}
                        onClick={() => handleOpenModal(u)}
                      >
                        Edit
                      </Button>
                      <Button
                        tone="danger"
                        aria-label={`Hapus ${u.username}`}
                        onClick={() => setRemove(u)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Readout>
      <Layer
        title="Hapus pengguna?"
        open={!!remove}
        locked={deleteMutation.isPending}
        onDismiss={() => setRemove(undefined)}
      >
        <p>
          {remove?.fullName} · {remove?.username}
        </p>
        <div className="sd-group">
          <Button disabled={deleteMutation.isPending} onClick={() => setRemove(undefined)}>
            Batal
          </Button>
          <Button
            tone="destructive"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (remove)
                deleteMutation.mutate(remove.id, { onSettled: () => setRemove(undefined) })
            }}
          >
            Hapus
          </Button>
        </div>
      </Layer>
      <Layer
        title={editingUser ? 'Edit pengguna' : 'Tambah pengguna'}
        open={showModal}
        locked={busy}
        onDismiss={() => {
          setShowModal(false)
          resetForm()
        }}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="user-username" className="block text-sm font-medium text-gray-700">
              Nama pengguna
            </label>
            <input
              id="user-username"
              type="text"
              required
              minLength={4}
              value={formData.username}
              onChange={(e) => {
                setFormData({ ...formData, username: e.target.value })
                validateUsername(e.target.value)
              }}
              className={`mt-1 block w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-1 ${
                usernameError
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : 'border-gray-300 focus:border-primary-500 focus:ring-primary-500'
              }`}
            />
            {usernameError && <p className="mt-1 text-sm text-red-600">{usernameError}</p>}
          </div>
          <div>
            <label htmlFor="user-email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="user-email"
              type="email"
              required
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value })
                validateEmail(e.target.value)
              }}
              className={`mt-1 block w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-1 ${
                emailError
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500'
                  : 'border-gray-300 focus:border-primary-500 focus:ring-primary-500'
              }`}
            />
            {emailError && <p className="mt-1 text-sm text-red-600">{emailError}</p>}
          </div>
          <div>
            <label htmlFor="user-password" className="block text-sm font-medium text-gray-700">
              Kata sandi {editingUser && '(kosongkan jika tidak ingin mengubah)'}
            </label>
            <div className="mt-1 relative flex rounded-md shadow-sm">
              <input
                id="user-password"
                type={showPassword ? 'text' : 'password'}
                required={!editingUser}
                minLength={6}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="block w-full rounded-l-md border border-gray-300 px-3 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="relative -ml-px inline-flex items-center border border-gray-300 bg-gray-50 px-3 py-2 text-gray-600 hover:bg-gray-100 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={generatePassword}
                className="relative -ml-px inline-flex items-center rounded-r-md border border-gray-300 bg-gray-50 px-3 py-2 text-gray-600 hover:bg-gray-100 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                title="Buat kata sandi"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            {/* Strength Indicator */}
            {formData.password && (
              <div className="mt-2">
                <div className="flex gap-1 h-1">
                  {[1, 2, 3, 4, 5].map((level) => (
                    <div
                      key={level}
                      className={`flex-1 rounded-full transition-colors ${
                        getPasswordStrength(formData.password) >= level
                          ? getStrengthColor(getPasswordStrength(formData.password))
                          : 'bg-gray-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-gray-600 mt-1">
                  Kekuatan:{' '}
                  {
                    ['Sangat Lemah', 'Lemah', 'Sedang', 'Kuat', 'Sangat Kuat', 'Sangat Kuat'][
                      getPasswordStrength(formData.password)
                    ]
                  }
                </p>
              </div>
            )}
            <p className="mt-1 text-xs text-gray-600">Minimal 6 karakter</p>
          </div>
          <div>
            <label htmlFor="user-fullName" className="block text-sm font-medium text-gray-700">
              Nama Lengkap
            </label>
            <input
              id="user-fullName"
              type="text"
              required
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>
          <div>
            <label htmlFor="user-role" className="block text-sm font-medium text-gray-700">
              Peran
            </label>
            <select
              id="user-role"
              value={formData.role}
              onChange={(e) =>
                setFormData({ ...formData, role: e.target.value as 'admin' | 'operator' })
              }
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              <option value="operator">Operator</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {formData.role === 'operator' && (
            <div>
              <label htmlFor="user-opd" className="block text-sm font-medium text-gray-700">
                OPD <span className="text-red-700">*</span>
              </label>
              <select
                id="user-opd"
                required
                value={formData.opdId || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    opdId: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              >
                <option value="">-- Pilih OPD --</option>
                {opdList?.data.map((opd) => (
                  <option key={opd.id} value={opd.id}>
                    {opd.kode} - {opd.nama}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-600">Pilih OPD untuk operator.</p>
            </div>
          )}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setEditingUser(null)
                resetForm()
              }}
              className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="sd-btn primary"
            >
              {createMutation.isPending || updateMutation.isPending
                ? 'Menyimpan...'
                : editingUser
                  ? 'Perbarui'
                  : 'Simpan'}
            </button>
          </div>
        </form>
      </Layer>
      <Layer
        open={alertDialog.open}
        title={alertDialog.title}
        onDismiss={() => setAlertDialog({ ...alertDialog, open: false })}
      >
        <Notice error={alertDialog.type === 'error'}>{alertDialog.description}</Notice>
        <Button onClick={() => setAlertDialog({ ...alertDialog, open: false })}>Tutup pesan</Button>
      </Layer>
    </div>
  )
}
