import { getStoredToken, getStoredUser, type User } from './storage'

type Owner = Pick<User, 'id' | 'opdId' | 'role'>

export function draftFor(owner: Owner, token: string) {
  const key = ['laporan-retribusi-draft', owner.id, owner.role, owner.opdId ?? 'none'].join(':')
  const current = () => {
    const user = getStoredUser()
    return (
      !!token &&
      getStoredToken() === token &&
      user?.id === owner.id &&
      user.role === owner.role &&
      user.opdId === owner.opdId
    )
  }
  return {
    read: () => (current() ? sessionStorage.getItem(key) : null),
    write: (data: string) => {
      if (!current()) return false
      sessionStorage.setItem(key, data)
      return true
    },
    clear: () => {
      if (current()) sessionStorage.removeItem(key)
    },
  }
}
