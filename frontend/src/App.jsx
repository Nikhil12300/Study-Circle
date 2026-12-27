import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { Avatar, Icon, Loading } from './ui.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Branches from './pages/Branches.jsx'
import Students from './pages/Students.jsx'
import Faculty from './pages/Faculty.jsx'
import Batches from './pages/Batches.jsx'
import BatchDetail from './pages/BatchDetail.jsx'
import Fees from './pages/Fees.jsx'
import Exams from './pages/Exams.jsx'
import Timetable from './pages/Timetable.jsx'
import Syllabus from './pages/Syllabus.jsx'
import Reports from './pages/Reports.jsx'
import Assignments from './pages/Assignments.jsx'
import Doubts from './pages/Doubts.jsx'
import OMR from './pages/OMR.jsx'
import Feedback from './pages/Feedback.jsx'
import PTM from './pages/PTM.jsx'
import Papers from './pages/Papers.jsx'
import Inquiries from './pages/Inquiries.jsx'
import StudyMaterials from './pages/StudyMaterials.jsx'
import { StudentAttendance, StudentFees, StudentHome } from './pages/StudentPortal.jsx'

const ROLE_LABELS = {
  super_admin: 'Central Admin',
  branch_admin: 'Branch Admin',
  faculty: 'Faculty',
  student: 'Student',
  parent: 'Parent',
}

const ADMIN_NAV = [
  ['/', 'Dashboard', 'home'],
  ['/inquiries', 'Inquiries CRM', 'user'],
  ['/materials', 'Study Vault & Notes', 'book'],
  ['/students', 'Students SIS', 'users'],
  ['/faculty', 'Faculty & Staff', 'user'],
  ['/batches', 'Batches & Roll Call', 'book'],
  ['/timetable', 'Timetable & Rooms', 'calendar'],
  ['/assignments', 'Homework & DPPs', 'book'],
  ['/doubts', 'Doubt Desk & Q&A', 'comment'],
  ['/omr', 'OMR Bubble Sheets', 'printer'],
  ['/papers', 'Question Papers', 'book'],
  ['/feedback', 'Faculty Reviews', 'award'],
  ['/ptm', 'PTM Meetings', 'calendar'],
  ['/syllabus', 'CBSE Syllabus & Pace', 'award'],
  ['/exams', 'Exams & Marks', 'award'],
  ['/fees', 'Fees & Invoicing', 'rupee'],
  ['/reports', 'Analytics & Reports', 'chart'],
]

const NAV = {
  super_admin: [
    ['/', 'Dashboard', 'home'],
    ['/branches', 'Multi-Branch Network', 'building'],
    ['/inquiries', 'Inquiries CRM', 'user'],
    ['/materials', 'Study Vault & Notes', 'book'],
    ['/students', 'Students SIS', 'users'],
    ['/faculty', 'Faculty & Staff', 'user'],
    ['/batches', 'Batches & Roll Call', 'book'],
    ['/timetable', 'Timetable & Rooms', 'calendar'],
    ['/assignments', 'Homework & DPPs', 'book'],
    ['/doubts', 'Doubt Desk & Q&A', 'comment'],
    ['/omr', 'OMR Bubble Sheets', 'printer'],
    ['/papers', 'Question Papers', 'book'],
    ['/feedback', 'Faculty Reviews', 'award'],
    ['/ptm', 'PTM Meetings', 'calendar'],
    ['/syllabus', 'CBSE Syllabus & Pace', 'award'],
    ['/exams', 'Exams & Marks', 'award'],
    ['/fees', 'Fees & Invoicing', 'rupee'],
    ['/reports', 'Analytics & Reports', 'chart'],
  ],
  branch_admin: ADMIN_NAV,
  faculty: [
    ['/', 'My Batches & Roll Call', 'book'],
    ['/materials', 'Study Materials Vault', 'book'],
    ['/timetable', 'Class Timetable', 'calendar'],
    ['/assignments', 'Homework & DPPs', 'book'],
    ['/doubts', 'Doubt Desk & Q&A', 'comment'],
    ['/omr', 'OMR Bubble Sheets', 'printer'],
    ['/papers', 'Question Papers', 'book'],
    ['/feedback', 'Student Reviews', 'award'],
    ['/ptm', 'PTM Consultations', 'calendar'],
    ['/syllabus', 'CBSE Syllabus', 'award'],
    ['/students', 'Students Roster', 'users'],
    ['/exams', 'Exams & Grading', 'award'],
  ],
  student: [
    ['/', 'Overview', 'home'],
    ['/materials', 'NCERT Vault & Notes', 'book'],
    ['/assignments', 'Homework & DPPs', 'book'],
    ['/doubts', 'Doubt Desk', 'comment'],
    ['/omr', 'OMR Practice Sheets', 'printer'],
    ['/feedback', 'Rate Faculty', 'award'],
    ['/ptm', 'PTM Booking', 'calendar'],
    ['/timetable', 'Schedule', 'calendar'],
    ['/syllabus', 'Syllabus', 'book'],
    ['/exams', 'Exams', 'award'],
    ['/attendance', 'Attendance', 'check'],
    ['/fees', 'Fees', 'rupee'],
  ],
  parent: [
    ['/', 'Parent Portal', 'home'],
    ['/attendance', 'Attendance Compliance', 'check'],
    ['/fees', 'Fee Receipts & Dues', 'rupee'],
    ['/exams', 'Report Card & Marks', 'award'],
    ['/ptm', 'PTM Consultations', 'calendar'],
    ['/timetable', 'Class Timetable', 'calendar'],
    ['/syllabus', 'CBSE Syllabus Pacing', 'book'],
    ['/materials', 'NCERT Vault & Notes', 'book'],
    ['/feedback', 'Rate Faculty', 'award'],
  ],
}

function NextOSLogo() {
  return (
    <svg width="30" height="30" viewBox="0 0 512 512" fill="none" aria-hidden="true">
      <rect width="512" height="512" rx="120" fill="#1e293b" />
      <circle cx="256" cy="256" r="160" stroke="#3b82f6" strokeWidth="32" strokeDasharray="30 15" />
      <path d="M160 260l70 70 140-160" fill="none" stroke="#10b981" strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Shell({ children }) {
  const { user, logout, isSuper, branches, branchFilter, setBranchFilter } = useAuth()
  const roleName = ROLE_LABELS[user?.role] || user?.role

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <NextOSLogo />
          <span>Study Circle</span>
          <span className="brand-badge">ERP</span>
        </Link>

        <div className="topbar-center">
          {isSuper ? (
            <div className="branch-select-pill">
              <Icon name="building" size={16} />
              <select
                aria-label="Branch Filter"
                value={branchFilter ?? ''}
                onChange={(e) => setBranchFilter(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">All Branches ({branches.length})</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="who-badge">
              <Icon name="building" size={15} />
              <span>{user?.branch_name || 'Main Campus'}</span>
            </div>
          )}
        </div>

        <div className="user-profile-menu">
          <div className="who-badge" title={user?.email}>
            <Avatar name={user?.full_name} size={26} />
            <span>{user?.full_name?.split(' ')[0]}</span>
            <span style={{ opacity: 0.65, fontSize: '0.78rem' }}>• {roleName}</span>
          </div>

          <button className="topbar-btn" onClick={logout} title="Sign out" aria-label="Sign out">
            <Icon name="logout" size={18} />
          </button>
        </div>
      </header>

      <nav className="nav" aria-label="Main Navigation">
        <div className="nav-header">Navigation</div>
        {(NAV[user.role] || []).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon name={icon} size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <main className="main">{children}</main>
    </div>
  )
}

export default function App() {
  const { user, booting, isAdmin, isSuper } = useAuth()
  if (booting) return <div className="main"><Loading label="Loading Coaching ERP Portal" /></div>
  if (!user) return <Login />

  return (
    <Shell>
      <Routes>
        {isAdmin && (
          <>
            <Route path="/" element={<Dashboard />} />
            {isSuper && <Route path="/branches" element={<Branches />} />}
            <Route path="/inquiries" element={<Inquiries />} />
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
            <Route path="/exams" element={<Exams />} />
          </>
        )}
        {(user.role === 'student' || user.role === 'parent') && (
          <>
            <Route path="/" element={<StudentHome />} />
            <Route path="/exams" element={<Exams />} />
            <Route path="/attendance" element={<StudentAttendance />} />
            <Route path="/fees" element={<StudentFees />} />
          </>
        )}
        <Route path="/timetable" element={<Timetable />} />
        <Route path="/materials" element={<StudyMaterials />} />
        <Route path="/syllabus" element={<Syllabus />} />
        <Route path="/assignments" element={<Assignments />} />
        <Route path="/doubts" element={<Doubts />} />
        <Route path="/omr" element={<OMR />} />
        <Route path="/feedback" element={<Feedback />} />
        <Route path="/ptm" element={<PTM />} />
        <Route path="/papers" element={<Papers />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
