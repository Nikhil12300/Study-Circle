import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken } from './api.js'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(Boolean(getToken()))
  const [branches, setBranches] = useState([])
  const [branchFilter, setBranchFilter] = useState(undefined) // super admin only; undefined = all branches

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
    setBranches([])
    setBranchFilter(undefined)
  }, [])

  const load = useCallback(async () => {
    const me = await api.get('/auth/me')
    setUser(me)
    if (me.role === 'super_admin') setBranches(await api.get('/branches'))
    return me
  }, [])

  useEffect(() => {
    if (!getToken()) return
    load().catch(logout).finally(() => setBooting(false))
  }, [load, logout])

  useEffect(() => {
    window.addEventListener('sc:unauthorized', logout)
    return () => window.removeEventListener('sc:unauthorized', logout)
  }, [logout])

  const login = useCallback(async (email, password) => {
    const { access_token } = await api.post('/auth/login', { email, password })
    setToken(access_token)
    return load()
  }, [load])

  const value = useMemo(() => ({
    user, booting, login, logout, branches, branchFilter, setBranchFilter,
    isAdmin: user?.role === 'super_admin' || user?.role === 'branch_admin',
    isSuper: user?.role === 'super_admin',
    // The branch every list call should be scoped to. Other roles are scoped by the server regardless.
    scope: user?.role === 'super_admin' ? branchFilter : undefined,
    reloadBranches: async () => setBranches(await api.get('/branches')),
  }), [user, booting, login, logout, branches, branchFilter])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
