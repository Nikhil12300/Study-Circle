import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { Icon, Loading } from './ui.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Branches from './pages/Branches.jsx'
import Students from './pages/Students.jsx'
import Faculty from './pages/Faculty.jsx'
import Batches from './pages/Batches.jsx'
import BatchDetail from './pages/BatchDetail.jsx'
import Fees from './pages/Fees.jsx'
import Reports from './pages/Reports.jsx'
import { StudentAttendance, StudentFees, StudentHome } from './pages/StudentPortal.jsx'

const ADMIN_NAV = [
  ['/', 'Overview', 'home'], ['/students', 'Students', 'users'], ['/faculty', 'Faculty', 'user'],
  ['/batches', 'Batches', 'book'], ['/fees', 'Fees', 'rupee'], ['/reports', 'Reports', 'chart'],
]
const NAV = {
  super_admin: [ADMIN_NAV[0], ['/branches', 'Branches', 'building'], ...ADMIN_NAV.slice(1)],
  branch_admin: ADMIN_NAV,
  faculty: [['/', 'My batches', 'book'], ['/students', 'Students', 'users']],
  student: [['/', 'Home', 'home'], ['/attendance', 'Attendance', 'check'], ['/fees', 'Fees', 'rupee']],
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="104" fill="#f6f7fb" />
      <circle cx="256" cy="256" r="150" fill="none" stroke="#1b2a5c" strokeWidth="34" />
      <path d="M158 262l66 66 132-150" fill="none" stroke="#e0a800" strokeWidth="46" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Shell({ children }) {
  const { user, logout, isSuper, branches, branchFilter, setBranchFilter } = useAuth()
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand"><Logo /> Study Circle</Link>
        {isSuper ? (
          <select aria-label="Branch" value={branchFilter ?? ''} onChange={(e) => setBranchFilter(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        ) : (
          <span className="who">{user.branch_name}</span>
        )}
        <button className="link" onClick={logout} aria-label="Sign out"><Icon name="logout" size={20} /></button>
      </header>
      <nav className="nav" aria-label="Main">
        {NAV[user.role].map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon name={icon} /> <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="main">{children}</main>
    </div>
  )
}

export default function App() {
  const { user, booting, isAdmin, isSuper } = useAuth()
  if (booting) return <div className="main"><Loading label="Signing you in" /></div>
  if (!user) return <Login />

  return (
    <Shell>
      <Routes>
        {isAdmin && (
          <>
            <Route path="/" element={<Dashboard />} />
            {isSuper && <Route path="/branches" element={<Branches />} />}
            <Route path="/faculty" element={<Faculty />} />
            <Route path="/fees" element={<Fees />} />
            <Route path="/reports" element={<Reports />} />
          </>
        )}
        {(isAdmin || user.role === 'faculty') && (
          <>
            {user.role === 'faculty' && <Route path="/" element={<Batches />} />}
            <Route path="/students" element={<Students />} />
            <Route path="/batches" element={<Batches />} />
            <Route path="/batches/:id" element={<BatchDetail />} />
          </>
        )}
        {user.role === 'student' && (
          <>
            <Route path="/" element={<StudentHome />} />
            <Route path="/attendance" element={<StudentAttendance />} />
            <Route path="/fees" element={<StudentFees />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
